import { z } from "zod";
import { tokens, type Adapter } from "../types.js";
const result = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                }),
              )
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().optional(),
      candidatesTokenCount: z.number().optional(),
      thoughtsTokenCount: z.number().optional(),
    })
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});
export const google: Adapter = {
  credential: "GEMINI_API_KEY",
  build: (model, key, { messages, stream }, limit) => {
    const system = messages.find((m) => m.role === "system");
    return {
      url:
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        (stream ? ":streamGenerateContent?alt=sse" : ":generateContent"),
      headers: { "x-goog-api-key": key },
      body: {
        systemInstruction: system
          ? { parts: [{ text: system.content }] }
          : undefined,
        contents: messages
          .filter((m) => m.role !== "system")
          .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
        generationConfig: { maxOutputTokens: limit },
      },
    };
  },
  parse(payload) {
    const r = result.parse(payload);
    const c = r.candidates?.[0],
      u = r.usageMetadata;
    const reason = c?.finishReason ?? r.promptFeedback?.blockReason;
    return {
      text: c?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join(""),
      finish:
        reason === "STOP"
          ? "stop"
          : reason === "MAX_TOKENS"
            ? "length"
            : reason
              ? "content_filter"
              : undefined,
      usage: u
        ? {
            input: tokens(u.promptTokenCount),
            output:
              u.candidatesTokenCount === undefined
                ? undefined
                : tokens(u.candidatesTokenCount + (u.thoughtsTokenCount ?? 0)),
          }
        : undefined,
    };
  },
};
