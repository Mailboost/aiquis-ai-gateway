import { z } from "zod";
import { Prisma } from "@prisma/client";
export class Problem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 409 | 413 | 429 | 502 | 503 | 504,
    readonly code: string,
  ) {
    super(code);
  }
}

const id = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.:@-]{0,127}$/);
const price = z.number().positive().max(10000);
const budget = z
  .number()
  .nonnegative()
  .max(100000000)
  .refine((n) => new Prisma.Decimal(n).decimalPlaces() <= 8);
const caps = {
  perMinute: z.int().min(1).max(100000),
  maxInputBytes: z.int().min(1).max(500000),
  maxOutputTokens: z.int().min(1).max(128000),
  orgBudget: budget,
  projectBudget: budget,
};
export const setting = z.strictObject({ ...caps, model: id });
export const scope = z.object({ org: id, project: id, purpose: id });
export type Scope = z.infer<typeof scope>;
const model = z.strictObject({
  id,
  provider: z.enum(["openai", "anthropic", "google"]),
  input: price,
  output: price,
});
export type Model = z.infer<typeof model>;
export const catalog = z.array(model).nonempty();
export const routes = z
  .array(
    scope
      .extend({
        ...caps,
        tokenEnv: z.string().regex(/^ERP_[A-Z0-9_]+_TOKEN$/),
        models: z.array(id).nonempty(),
        // Only a pre-generation rejection (429) may be retried.
        retryOnRateLimit: z.boolean().default(false),
        fallback: id.optional(),
      })
      .strict(),
  )
  .nonempty();
export type Policy = z.infer<typeof routes>[number];
export const chat = z
  .strictObject({
    model: id.optional(),
    stream: z.boolean().default(false),
    stream_options: z.strictObject({ include_usage: z.boolean() }).optional(),
    max_tokens: z.int().positive().optional(),
    max_completion_tokens: z.int().positive().optional(),
    messages: z
      .array(
        z.strictObject({
          role: z.enum(["system", "user", "assistant"]),
          content: z.string().min(1),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine(
    (v) =>
      !(v.max_tokens && v.max_completion_tokens) &&
      v.messages.some((m) => m.role === "user") &&
      v.messages.every((m, i) => i === 0 || m.role !== "system"),
  );
export type Chat = z.infer<typeof chat>;
export type Usage = { input?: number; output?: number };
export const cost = (m: Model, input: number, output: number) =>
  new Prisma.Decimal(m.input)
    .mul(input)
    .plus(new Prisma.Decimal(m.output).mul(output))
    .div(1e6)
    .toDecimalPlaces(8, Prisma.Decimal.ROUND_UP);
export const monthStart = (date = new Date()) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
export const key = (s: Scope) => [s.org, s.project, s.purpose].join("/");
export function select(policy: Policy, models: Model[], name: string) {
  const selected = models.find((m) => m.id === name);
  if (!selected || !policy.models.includes(name))
    throw new Problem(403, "model_forbidden");
  return selected;
}

export function plan(
  policy: Policy,
  models: Model[],
  chat: Chat,
  settings: { model: string; maxInputBytes: number; maxOutputTokens: number },
) {
  const model = select(policy, models, chat.model ?? settings.model);
  const alternative = policy.fallback
    ? select(policy, models, policy.fallback)
    : undefined;
  const input = chat.messages.reduce(
    (n, m) => n + Buffer.byteLength(m.content),
    0,
  );
  const output =
    chat.max_tokens ?? chat.max_completion_tokens ?? settings.maxOutputTokens;
  if (input > settings.maxInputBytes) throw new Problem(413, "input_too_long");
  if (output > settings.maxOutputTokens)
    throw new Problem(400, "output_too_long");
  // Estimate conservatively in UTF-8 bytes plus message framing. Actual usage
  // varies by provider and is reconciled when its response finishes.
  const estimate = (m: Model) =>
    cost(m, input + 32 * chat.messages.length + 64, output);
  const amount =
    alternative && estimate(alternative).gt(estimate(model))
      ? estimate(alternative)
      : estimate(model);
  return { amount, model, alternative, output };
}
