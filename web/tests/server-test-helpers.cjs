const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map();
function compile(file, overrides = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const localRequire = name => {
    if (overrides[name]) return overrides[name];
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(file), `${name}.ts`);
      if (!cache.has(target)) cache.set(target, compile(target));
      return cache.get(target);
    }
    return require(name);
  };
  vm.runInNewContext(code, { exports, require: localRequire, process, Request, Response, ReadableStream, TextEncoder, structuredClone, performance, setTimeout, clearTimeout, URL });
  return exports;
}
const sessionFile = path.resolve(__dirname, '../lib/research-session.ts');
const sessions = compile(sessionFile);
cache.set(sessionFile, sessions);
function route(relative, onInput) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter(); child.stdout.setEncoding = () => {};
  child.stderr = new EventEmitter(); child.stdin = new EventEmitter();
  child.stdin.end = data => { child.input = JSON.parse(data); onInput?.(child); };
  child.kills = 0;
  child.kill = () => { child.kills++; };
  return { ...compile(path.resolve(__dirname, relative), { 'node:child_process': { spawn: () => child } }), child };
}
module.exports = { route, sessions, compile };
