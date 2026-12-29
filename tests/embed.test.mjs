import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import * as reactQuery from "@tanstack/react-query";

const key = Symbol.for("paseo-chat-finder.embed");
function setup() {
  let agents = [], own = null;
  const shared = {};
  const react = {
    createContext: () => ({ Provider: "rpc" }), useContext: () => own,
    useMemo: f => f(), useEffect: f => f(), useSyncExternalStore: (_, read) => read(),
  };
  const mocks = {
    "react": react, "react/jsx-runtime": jsx, "@tanstack/react-query": reactQuery,
    "@getpaseo/plugin/client": { useAgents: q => agents.filter(q.where), useRpc: () => () => "normal" },
    "./finder-panel": { FinderPanel: "panel" },
  };
  function load(name) {
    const { outputText } = ts.transpileModule(readFileSync(new URL("../client/" + name, import.meta.url), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
    const exports = {};
    new Function("exports", "require", "globalThis", outputText)(exports, id => mocks[id], shared);
    return exports;
  }
  const rpc = mocks["./rpc"] = load("rpc.ts");
  const { offerFinder } = load("embed.tsx");
  function install(id, list = async () => ({ self: { serverId: id } })) {
    const calls = [];
    const cleanup = offerFinder({
      paseo: { hosts: { list }, agents: { ref: name => ({ refresh: async () => name === "present" ? {agent:{id:name}} : null }) } },
      rpc: async (contract, input) => { calls.push(input); return id; },
    });
    return { cleanup, calls, entry: [...shared[key]].at(-1) };
  }
  function render(entry, hostId, inventory = []) {
    agents = inventory;
    let tree = entry.Finder({ agentId: "same", hostId, openChat() {} });
    while (tree && tree.type !== reactQuery.QueryClientProvider) tree = tree.type(tree.props);
    return tree;
  }
  return { install, render, entries: () => [...shared[key]],
    call: provider => { own = provider?.props.children.props.value; return rpc.useRpc({})({query:"term"}); } };
}

test("same agent ID on different hosts: only the card host receives searches, with separate caches", async () => {
  const {install,render,entries,call} = setup();
  const a=install("a"), b=install("b");
  assert.deepEqual(await Promise.all(entries().map(e=>e.has("same","b"))),[false,true]);
  assert.equal(render(a.entry,"b"),null);
  const left=render(a.entry,"a"),right=render(b.entry,"b");
  assert.notEqual(left.props.client,right.props.client);
  assert.equal(await call(right),"b");
  assert.deepEqual(a.calls,[]);
  assert.equal(b.calls.length,1);
  assert.equal(call(null),"normal");
  a.cleanup();a.cleanup();
  assert.deepEqual(entries(),[b.entry]);
  assert.equal(await a.entry.has("same","a"),false);
  assert.equal(render(a.entry,"a"),null);
  await assert.rejects(call(left),/stopped/);
  b.cleanup();
  assert.equal(entries().length,0);
});

test("ID-only callers never show another host or ambiguous chat even with a single registration",async()=>{
  const {install,render}=setup();
  const {entry,cleanup}=install("a");
  const a={id:"same",hostId:"a"},b={id:"same",hostId:"b"};
  assert.equal(await entry.has("present"),true);
  assert.equal(await entry.has("missing"),false);
  await entry.has("same","a");
  assert.equal(render(entry,undefined,[b]),null);
  assert.equal(render(entry,undefined,[a,b]),null);
  assert.ok(render(entry,undefined,[a]));
  cleanup();
});

test("cleanup while the host check is pending cannot revive an old finder",async()=>{
  const {install,entries}=setup();
  let finish;
  const {entry,cleanup}=install("a",()=>new Promise(resolve=>{finish=resolve}));
  const match=entry.has("same","a");
  cleanup();
  finish({self:{serverId:"a"}});
  assert.equal(await match,false);
  assert.equal(entries().length,0);
});
