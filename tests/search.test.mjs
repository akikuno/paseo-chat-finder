import assert from "node:assert/strict";
import test from "node:test";
import { highlight } from "../client/highlight.ts";
import { find as findIn, readAround, toMessage } from "../server/search.ts";

const make = (rows) =>
  rows.map(([role, text], i) => toMessage({ seq: i + 1, role, text, time: "2026-12-26T00:00:00Z" }));
const chat = make([
  ["user", "色の設定方法を\n教えて"],
  ["assistant", "設定方法はＡＰＩで決めます。"],
  ["user", "定期確認"],
  ["user", "定期確認"],
  ["assistant", `${"あ".repeat(300)}apiの値`],
]);
const find = (messages, options) => findIn([{ agentId: "a", name: null, messages }], options);
const all = { query: "", mineOnly: false, limit: 50 };

test("browsing lists prompts newest first and folds repeats", () => {
  const result = find(chat, { ...all, mineOnly: true });
  assert.deepEqual(result.items.map((i) => [i.seq, i.repeats]), [[4, 2], [1, 1]]);
});
test("matches full-width, case and line breaks", () => {
  assert.deepEqual(find(chat, { ...all, query: "API" }).items.map((i) => i.seq), [5, 2]);
  assert.equal(find(chat, { ...all, query: "設定方法を 教えて" }).total, 1);
});
test("every term must match; search keeps repeated messages", () => {
  assert.equal(find(chat, { ...all, query: "設定方法 色" }).total, 1);
  assert.equal(find(chat, { ...all, query: "定期確認" }).total, 2);
});
test("snippet contains a match deep in the text, and it highlights", () => {
  const [hit] = find(chat, { ...all, query: "api" }).items;
  assert.ok(hit.snippet.startsWith("…"));
  assert.deepEqual(highlight(hit.snippet, "ＡＰＩ").filter((s) => s.hit), [{ text: "api", hit: true }]);
});
test("highlight keeps the text and handles overlapping terms", () => {
  const parts = highlight("abcabc x", "ab abc");
  assert.equal(parts.map((p) => p.text).join(""), "abcabc x");
  assert.equal(parts.filter((p) => p.hit).length, 2);
});
test("limit keeps the total", () => {
  const result = find(chat, { ...all, limit: 1 });
  assert.equal(result.items.length, 1);
  assert.equal(result.total, 4);
});
test("reads around a message and reports a missing one", () => {
  const page = readAround(chat, { seq: 2, before: 0, after: 1 });
  assert.deepEqual(page.messages.map((m) => m.seq), [2, 3]);
  assert.ok(page.hasBefore && page.hasAfter);
  assert.equal(readAround(chat, { seq: 99, before: 1, after: 1 }).found, false);
});
test("several chats merge by time and folding stays within a chat", () => {
  const at = (time, text) => toMessage({ seq: 1, role: "user", text, time });
  const chats = [
    { agentId: "a", name: "A", messages: [at("2026-12-01T00:00:00Z", "same")] },
    { agentId: "b", name: "B", messages: [at("2026-12-03T00:00:00Z", "same")] },
    { agentId: "c", name: "C", messages: [at("2026-12-02T00:00:00Z", "other")] },
  ];
  const result = findIn(chats, all);
  assert.deepEqual(result.items.map((i) => [i.chat, i.repeats]), [["B", 1], ["C", 1], ["A", 1]]);
  assert.deepEqual(findIn(chats, { ...all, query: "same", limit: 1 }).items.map((i) => i.agentId), ["b"]);
});
test("a snippet never cuts an emoji in half", () => {
  for (let pad = 0; pad < 4; pad++) {
    const chat = make([["user", `${"a".repeat(pad)}${"😀".repeat(200)}needle${"😀".repeat(200)}`]]);
    const [hit] = find(chat, { ...all, query: "needle" }).items;
    assert.ok(hit.snippet.isWellFormed() && hit.snippet.includes("needle"));
  }
});
