import { randomUUID, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { hash, tokens } from "../config.js";
import { chat, Problem } from "../domain/policy.js";
import { generate } from "../application/generate.js";

export const completions = new Hono().post("/chat/completions", async (c) => {
  const id = randomUUID();
  c.header("x-request-id", id);
  const bearer = c.req.header("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer) throw new Problem(401, "unauthorized");
  const digest = Buffer.from(hash(bearer));
  const matches = tokens.filter((t) =>
    timingSafeEqual(digest, Buffer.from(t.digest)),
  );
  if (!matches.length) throw new Problem(401, "unauthorized");
  const policy = matches.find(
    ({ policy: p }) =>
      p.org === c.req.header("x-organization-id") &&
      p.project === c.req.header("x-project-id") &&
      p.purpose === c.req.header("x-purpose"),
  )?.policy;
  if (!policy) throw new Problem(403, "scope_forbidden");
  const actor = c.req.header("x-actor-id");
  if (!actor || !/^[a-zA-Z0-9_.@:-]{1,128}$/.test(actor))
    throw new Problem(400, "invalid_actor");
  const parsed = chat.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw new Problem(400, "invalid_request");
  const cancel = new AbortController();
  const { model, consume } = await generate(
    { id, policy, actor, chat: parsed.data },
    AbortSignal.any([cancel.signal, c.req.raw.signal]),
  );
  const base = {
    id: "chatcmpl-" + id,
    created: Math.floor(Date.now() / 1000),
    model,
  };
  if (!parsed.data.stream) {
    let content = "";
    const { reason, usage } = await consume(async (delta) => {
      content += delta;
    });
    return c.json({
      ...base,
      object: "chat.completion",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: reason,
        },
      ],
      usage,
    });
  }
  c.header("X-Accel-Buffering", "no");
  return streamSSE(c, async (stream) => {
    stream.onAbort(() => cancel.abort());
    const emit = (data: object) =>
      stream.writeSSE({ data: JSON.stringify(data) });
    const chunk = { ...base, object: "chat.completion.chunk" };
    const include = parsed.data.stream_options?.include_usage;
    const write = (delta: object, finish_reason: string | null = null) =>
      emit({
        ...chunk,
        choices: [{ index: 0, delta, finish_reason }],
        usage: include ? null : undefined,
      });
    try {
      await write({ role: "assistant" });
      const { reason, usage } = await consume((text) =>
        write({ content: text }),
      );
      await write({}, reason);
      if (include && usage) await emit({ ...chunk, choices: [], usage });
      await stream.writeSSE({ data: "[DONE]" });
    } catch (e) {
      if (!stream.aborted)
        await emit({
          error: {
            code: e instanceof Problem ? e.code : "internal_error",
            message: "Stream interrupted",
            request_id: id,
          },
        });
    }
  });
});
