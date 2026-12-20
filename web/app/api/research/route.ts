import { spawn } from "node:child_process";
import path from "node:path";
import { createSession, ownerToken, ownerCookie, sameOrigin } from "../../../lib/research-session";


export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Cross-site research is not allowed." }, { status: 403 });
  const owner = ownerToken(request);
  let payload;
  try { payload = await request.json(); } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (typeof payload.question !== "string" || !payload.question.trim() || payload.question.length > 4000) {
    return Response.json({ error: "Enter a research question of up to 4,000 characters." }, { status: 400 });
  }
  const repoRoot = path.resolve(process.cwd(), "..");
  const child = spawn(path.join(repoRoot, ".venv", "bin", "python"), ["-u", path.join(repoRoot, "scripts", "search_api.py")], { cwd: repoRoot, env: process.env });
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let finished = false;
      let buffer = "";
      let terminal = false;
      const send = (event: object) => { if (!finished) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); };
      const abort = () => { child.kill("SIGKILL"); finish(); };
      const finish = (error?: string) => {
        if (finished) return;
        if (error) send({ error });
        finished = true;
        clearTimeout(timer);
        request.signal.removeEventListener("abort", abort);
        controller.close();
      };
      const timer = setTimeout(() => { child.kill("SIGKILL"); finish("Research timed out; some provider costs may be unreported."); }, 150_000);
      cleanup = () => {
        finished = true;
        clearTimeout(timer);
        request.signal.removeEventListener("abort", abort);
        child.kill("SIGKILL");
      };
      request.signal.addEventListener("abort", abort, { once: true });
      if (request.signal.aborted) { abort(); return; }
      child.stdout.on("data", (chunk) => {
        buffer += chunk.toString();
        let newline;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            if (event.type === "result" && event.result) {
              const session = createSession(event.result, owner);
              event.result.workspace_id = session.id;
              event.result.sources = session.workspace.sources;
              event.result.finding_reviews = session.workspace.finding_reviews;
            }
            if (event.type === "result" || event.error) terminal = true;
            send(event);
          } catch { child.kill("SIGKILL"); finish("Invalid research response."); }
        }
      });
      // Drain stderr, but never return process diagnostics or credentials to clients.
      child.stderr.on("data", () => {});
      child.on("error", () => finish("The research service could not start."));
      child.on("close", () => finish(terminal ? undefined : "Research ended before a complete result was returned."));
      child.stdin.on("error", () => finish("The research service could not accept the request."));
      child.stdin.end(JSON.stringify(payload));
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no", "Set-Cookie": ownerCookie(owner, request) } });
}
