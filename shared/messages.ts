import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const role = z.enum(["user", "assistant"]);

export const findRpc = defineRpc({
  name: "messages.find",
  input: z.object({
    /** Omit to search every chat. */
    agentId: z.string().optional(),
    query: z.string(),
    mineOnly: z.boolean(),
    limit: z.number().int().min(1).max(500),
  }),
  output: z.object({
    total: z.number(),
    /** Null when one chat is searched. `done` is false while chats are still being read. */
    progress: z
      .object({ read: z.number(), failed: z.number(), chats: z.number(), done: z.boolean() })
      .nullable(),
    items: z.array(
      z.object({
        agentId: z.string(),
        /** Names the chat. Null when one chat is searched. */
        chat: z.string().nullable(),
        seq: z.number(),
        role,
        time: z.string(),
        snippet: z.string(),
        /** How many times the same text was sent. Above 1 only when browsing prompts. */
        repeats: z.number(),
      }),
    ),
  }),
});

export const readRpc = defineRpc({
  name: "messages.read",
  input: z.object({
    agentId: z.string(),
    seq: z.number(),
    before: z.number().int().min(0).max(200),
    after: z.number().int().min(0).max(200),
  }),
  output: z.object({
    found: z.boolean(),
    hasBefore: z.boolean(),
    hasAfter: z.boolean(),
    messages: z.array(z.object({ seq: z.number(), role, time: z.string(), text: z.string() })),
  }),
});
