import { spawn } from "node:child_process";
import path from "node:path";
import { answerFromWorkspace } from "../../../lib/evidence-demo";
import { getSession, MAX_SESSION_TOOLS, MAX_TURNS, mergeSessionSources, ownerToken, resetConversation, sameOrigin, SESSION_BUDGET, sessionSummary, TURN_RESERVATION, type TurnUsage } from "../../../lib/research-session";


export async function GET(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-site access is not allowed." }, { status: 403 });
  const session = getSession(new URL(request.url).searchParams.get("workspaceId") || "", ownerToken(request));
  if (!session) return Response.json({ error: "This research session expired. Run research again to start a new workspace." }, { status: 410 });
  return Response.json({ messages: session.messages, sources: session.workspace.sources, usage: sessionSummary(session) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-site access is not allowed." }, { status: 403 });
  let payload;
  try {
    const text = await request.text();
    if (text.length > 6000) return Response.json({ error: "Message is too large." }, { status: 413 });
    payload = JSON.parse(text);
  } catch { return Response.json({ error: "Invalid Copilot request." }, { status: 400 }); }
  if (!payload || typeof payload.workspaceId !== "string") return Response.json({ error: "A research workspace is required." }, { status: 400 });
  const session = getSession(payload.workspaceId, ownerToken(request));
  if (!session) return Response.json({ error: "This research session expired. Run research again to start a new workspace." }, { status: 410 });
  if (session.busy) return Response.json({ error: "A Copilot turn is already running in this workspace." }, { status: 409 });
  if (payload.action === "reset") {
    resetConversation(session);
    return Response.json({ messages: [], usage: sessionSummary(session) });
  }
  if (typeof payload.message !== "string" || !payload.message.trim() || payload.message.length > 2000) return Response.json({ error: "Enter a question of up to 2,000 characters." }, { status: 400 });
  const mode = payload.mode ?? "evidence";
  if (mode !== "evidence" && mode !== "live") return Response.json({ error: "Choose evidence-only or live mode." }, { status: 400 });
  if (mode === "evidence") {
    if ((session.demoTurns || 0) >= 50) return Response.json({ error: "Evidence-only session limit reached. Existing evidence remains available." }, { status: 429 });
    const answer = answerFromWorkspace(session.workspace, payload.message.trim(), session.messages);
    session.demoTurns = (session.demoTurns || 0)+1;
    session.messages.push({ role: "user", text: payload.message.trim(), mode: "evidence" }, { role: "assistant", statements: answer.statements, usage: answer.usage, mode: "evidence" });
    session.audit.push(answer.usage);
    const events = [
      { type: "activity", stage: "context", message: "Evidence-only demo: looking up saved source passages; no API calls" },
      ...answer.statements.map(statement => ({ type: "statement", statement })),
      { type: "complete", ...answer },
      { type: "session_usage", usage: sessionSummary(session) },
    ];
    return new Response(events.map(event => JSON.stringify(event)).join("\n")+"\n", { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
  }
  if (session.turns >= MAX_TURNS || session.charge + TURN_RESERVATION > SESSION_BUDGET + 1e-9) return Response.json({ error: "Copilot session research limit reached. Existing evidence and conversation remain available." }, { status: 429 });
  session.busy = true;
  session.turns++;
  session.charge += TURN_RESERVATION;
  const history = structuredClone(session.messages.slice(-24));
  session.messages.push({ role: "user", text: payload.message.trim(), mode: "live" });
  const repoRoot = path.resolve(process.cwd(), "..");
  const child = spawn(path.join(repoRoot, ".venv", "bin", "python"), ["-u", path.join(repoRoot, "scripts", "copilot_api.py")], { cwd: repoRoot, env: process.env });
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let finished = false, settled = false, terminal = false;
      let buffer = "";
      let usage: TurnUsage | null = null;
      const settle = (interrupted = false) => {
        if (settled) return;
        settled = true;
        const charge = interrupted ? Math.max(TURN_RESERVATION, usage?.budget_charge_dollars || 0) : usage?.budget_charge_dollars ?? TURN_RESERVATION;
        session.charge = Math.max(0, session.charge-TURN_RESERVATION+charge);
        if (usage) {
          session.toolCalls = Math.min(MAX_SESSION_TOOLS, session.toolCalls + (interrupted ? Math.max(2, usage.tool_calls) : usage.tool_calls));
          session.audit.push({ ...structuredClone(usage), budget_charge_dollars: charge, cost_complete: interrupted ? false : usage.cost_complete, interrupted });
        } else {
          // A killed bridge cannot report in-flight requests: retain the full reservation
          // and conservatively consume the maximum available tool allowance.
          session.toolCalls = Math.min(MAX_SESSION_TOOLS, session.toolCalls+2);
          session.audit.push({ budget_charge_dollars: charge, estimated_cost_dollars: null, cost_complete: false, request_count: 0, model_calls: 0, tool_calls: 0, latency_ms: 0, requests: [], interrupted: true });
        }
        session.busy = false;
      };
      const send = (event: object) => { if (!finished) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); };
      const abort = () => { child.kill("SIGKILL"); finish("Copilot research was interrupted."); };
      const finish = (error?: string) => {
        if (finished) return;
        settle(Boolean(error) && !terminal);
        if (error) send({ error });
        send({ type: "session_usage", usage: sessionSummary(session) });
        finished = true;
        clearTimeout(timer);
        request.signal.removeEventListener("abort", abort);
        controller.close();
      };
      const timer = setTimeout(() => { child.kill("SIGKILL"); finish("Copilot research timed out; in-flight costs may be unreported."); }, 60_000);
      cleanup = () => {
        finished = true; clearTimeout(timer); request.signal.removeEventListener("abort", abort);
        child.kill("SIGKILL"); settle(!terminal);
      };
      request.signal.addEventListener("abort", abort, { once: true });
      if (request.signal.aborted) { abort(); return; }
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        if (finished) return;
        buffer += chunk;
        let newline;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline); buffer = buffer.slice(newline+1);
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            if (event.type === "usage") usage = event.usage;
            if (event.type === "sources") event.sources = mergeSessionSources(session, event.sources || []);
            if (event.type === "complete") {
              usage = event.usage;
              session.messages.push({ role: "assistant", statements: event.statements, usage: event.usage, mode: "live" });
              terminal = true;
            }
            if (event.error) terminal = true;
            send(event);
          } catch { child.kill("SIGKILL"); finish("Invalid Copilot stream response."); }
        }
      });
      child.stderr.on("data", () => {});
      child.on("error", () => finish("The Copilot service could not start."));
      child.on("close", () => finish(terminal ? undefined : "Copilot ended before a complete response was returned."));
      child.stdin.on("error", () => { child.kill("SIGKILL"); finish("The Copilot service could not accept this request."); });
      child.stdin.end(JSON.stringify({ workspace: session.workspace, history, message: payload.message.trim(), toolAllowance: Math.max(0, MAX_SESSION_TOOLS-session.toolCalls) }));
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
