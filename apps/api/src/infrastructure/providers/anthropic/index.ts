import { z } from "zod";
import { tokens, type Adapter } from "../types.js";
const usage = z.object({
  input_tokens: z.number().optional(),
  output_tokens: z.number().optional(),
});
const result = z.object({
  type: z.string(),
  content: z
    .array(z.object({ type: z.string(), text: z.string().optional() }))
    .optional(),
  message: z.object({ usage }).optional(),
  delta: z
    .object({
      type: z.string().optional(),
      text: z.string().optional(),
      stop_reason: z.string().nullish(),
    })
    .optional(),
  usage: usage.optional(),
  stop_reason: z.string().nullish(),
});
export const anthropic: Adapter = {
  credential: "ANTHROPIC_API_KEY",
  build: (model, key, { messages, stream }, limit) => ({
    url: "https://api.anthropic.com/v1/messages",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: {
      model,
      stream,
      max_tokens: limit,
      system: messages.find((m) => m.role === "system")?.content,
      messages: messages.filter((m) => m.role !== "system"),
    },
  }),
  parse(payload) {
    const r = result.parse(payload);
    if (r.type === "error") throw Error("Upstream error");
    const u = r.usage ?? r.message?.usage;
    const reason = r.stop_reason ?? r.delta?.stop_reason;
    return {
      text:
        r.delta?.type === "text_delta"
          ? r.delta.text
          : r.content
              ?.filter((b) => b.type === "text")
              .map((b) => b.text)
              .join(""),
      usage: u
        ? { input: tokens(u.input_tokens), output: tokens(u.output_tokens) }
        : undefined,
      finish:
        reason === "max_tokens"
          ? "length"
          : reason === "refusal"
            ? "content_filter"
            : reason
              ? "stop"
              : undefined,
      done: r.type === "message_stop",
    };
  },
};
