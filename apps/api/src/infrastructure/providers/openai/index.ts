import { z } from "zod";
import { tokens, type Adapter } from "../types.js";
const content = z.object({ content: z.string().nullish() });
const result = z.object({
  choices: z.array(
    z.object({
      message: content.optional(),
      delta: content.optional(),
      finish_reason: z.string().nullish(),
    }),
  ),
  usage: z
    .object({ prompt_tokens: z.number(), completion_tokens: z.number() })
    .nullish(),
});
export const openai: Adapter = {
  credential: "OPENAI_API_KEY",
  build: (model, key, { messages, stream }, limit) => ({
    url: "https://api.openai.com/v1/chat/completions",
    headers: { Authorization: "Bearer " + key },
    body: {
      model,
      messages,
      stream,
      max_completion_tokens: limit,
      stream_options: stream ? { include_usage: true } : undefined,
    },
  }),
  parse(payload) {
    const { choices, usage } = result.parse(payload);
    const choice = choices[0];
    const reason = choice?.finish_reason;
    return {
      text: choice?.message?.content ?? choice?.delta?.content ?? undefined,
      finish:
        reason === "length"
          ? "length"
          : reason === "content_filter"
            ? "content_filter"
            : reason
              ? "stop"
              : undefined,
      usage: usage
        ? {
            input: tokens(usage.prompt_tokens),
            output: tokens(usage.completion_tokens),
          }
        : undefined,
    };
  },
};
