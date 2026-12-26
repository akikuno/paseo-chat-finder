import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
registerHooks({
  resolve: (s, c, next) => next(/^\.\/(search|history)$/.test(s) ? `${s}.ts` : s, c),
});
const { loadMessages, clearHistory } = await import("../server/history.ts");
const { findInAllChats, clearSweep } = await import("../server/all-chats.ts");

/** A fake daemon timeline that pages like the real one. */
function fake() {
  const state = { rows: [], retired: [], calls: [], max: 0 };
  const push = (type, text) => state.rows.push({ seqStart: ++state.max, timestamp: "t", item: { type, text } });
  const refetch = async ({ direction, cursor, limit }) => {
    state.calls.push(direction);
    let rows = state.rows, hasOlder = false, hasNewer = false;
    if (direction === "after") {
      rows = rows.filter((r) => r.seqStart > cursor.seq); hasNewer = rows.length > limit; rows = rows.slice(0, limit);
    } else {
      if (direction === "before") rows = rows.filter((r) => r.seqStart < cursor.seq);
      hasOlder = rows.length > limit; rows = rows.slice(-limit);
    }
    const at = (r) => (r ? { epoch: "e", seq: r.seqStart } : null);
    return { epoch: "e", error: null, reset: false, staleCursor: false, gap: false, window: { maxSeq: state.max },
      entries: rows, hasOlder, hasNewer, startCursor: at(rows[0]), endCursor: at(rows.at(-1)), retirements: state.retired };
  };
  return { state, push, paseo: { agents: { ref: () => ({ timeline: { refetch } }) } } };
}
const later = (t) => t.mock.timers.tick(20_000);

test("reads all pages, then only what is new", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] }); clearHistory();
  const f = fake();
  for (let i = 1; i <= 2500; i++) f.push(i % 5 ? "tool_call" : "assistant_message", `m${i}`);
  assert.equal((await loadMessages(f.paseo, "a")).length, 500);
  assert.deepEqual(f.state.calls, ["tail", "before", "before"]);
  f.state.rows.at(-1).item.text = "m2500 grown"; f.push("user_message", "new");
  f.state.calls.length = 0; later(t);
  const next = await loadMessages(f.paseo, "a");
  assert.deepEqual(f.state.calls, ["after"]);
  assert.equal(next.length, 501);
  assert.deepEqual(next.slice(-2).map((m) => m.text), ["m2500 grown", "new"]);
});
test("a rewind drops the removed messages", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] }); clearHistory();
  const f = fake();
  for (let i = 1; i <= 10; i++) f.push("user_message", `m${i}`);
  await loadMessages(f.paseo, "b");
  f.state.rows.splice(2); f.state.retired = [{ seq: ++f.state.max, retireFromSeq: 3 }];
  later(t);
  assert.equal((await loadMessages(f.paseo, "b")).length, 2);
});
test("simultaneous requests share one read", async () => {
  clearHistory(); const f = fake(); f.push("user_message", "x");
  await Promise.all([loadMessages(f.paseo, "c"), loadMessages(f.paseo, "c")]);
  assert.equal(f.state.calls.length, 1);
});

test("all chats: skips subagents, reports a chat that fails, shares one sweep", async (t) => {
  t.mock.method(console, "error", () => {});
  clearHistory(); clearSweep();
  const a = fake(), b = fake(); a.push("user_message", "hello a"); b.push("user_message", "hello b");
  const bad = { agents: { ref: () => ({ timeline: { refetch: async () => { throw new Error("x"); } } }) } };
  const by = { a: a.paseo, b: b.paseo, bad };
  let lists = 0;
  const entry = (id, labels = {}) => ({ agent: { id, title: null, labels }, project: { projectName: "P", workspaceName: id } });
  const paseo = { agents: {
    ref: (id) => by[id].agents.ref(id),
    list: async ({ page }) => { lists++; return page.cursor
      ? { entries: [entry("b"), entry("bad")], pageInfo: { hasMore: false, nextCursor: null } }
      : { entries: [entry("a"), entry("kid", { "paseo.parent-agent-id": "a" })], pageInfo: { hasMore: true, nextCursor: "2" } }; },
  } };
  const options = { query: "hello", mineOnly: true, limit: 9 };
  const [one, two] = await Promise.all([findInAllChats(paseo, options), findInAllChats(paseo, options)]);
  assert.deepEqual(one.items.map((i) => i.chat).sort(), ["P · a", "P · b"]);
  assert.deepEqual(one.progress, { read: 2, failed: 1, chats: 3, done: true });
  assert.equal(two.total, 2);
  assert.equal(lists, 2);
});

test("a rewind is noticed even when the daemon does not report it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] }); clearHistory();
  const f = fake();
  for (let i = 1; i <= 10; i++) f.push("user_message", `m${i}`);
  await loadMessages(f.paseo, "d");
  f.state.rows.splice(2); f.state.max++; f.push("user_message", "after rewind");
  later(t);
  assert.deepEqual((await loadMessages(f.paseo, "d")).map((m) => m.text), ["m1", "m2", "after rewind"]);
});
test("a chat with few messages is also read incrementally", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] }); clearHistory();
  const f = fake(); f.push("user_message", "go"); f.push("assistant_message", "ok"); f.push("tool_call", "x");
  await loadMessages(f.paseo, "e"); f.push("assistant_message", "done"); f.state.calls.length = 0; later(t);
  assert.equal((await loadMessages(f.paseo, "e")).length, 3);
  assert.deepEqual(f.state.calls, ["after"]);
});
test("a history replaced during a read is read again", async () => {
  clearHistory();
  const f = fake(); for (let i = 0; i < 1500; i++) f.push("user_message", `m${i}`);
  const { timeline } = f.paseo.agents.ref(); let swapped = false;
  const refetch = async (o) => { const p = await timeline.refetch(o); if (o.direction === "before" && !swapped) { swapped = true; return { ...p, epoch: "new" }; } return p; };
  const list = await loadMessages({ agents: { ref: () => ({ timeline: { refetch } }) } }, "f");
  assert.equal(list.length, 1500);
});
