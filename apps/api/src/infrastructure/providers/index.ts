import { Problem, type Model, type Chat } from "../../domain/policy.js";
import { openai } from "./openai/index.js";
import { anthropic } from "./anthropic/index.js";
import { google } from "./google/index.js";
import type { Update } from "./types.js";

const adapters = { openai, anthropic, google };

export async function send(
  model: Model,
  chat: Chat,
  maxOutput: number,
  signal: AbortSignal,
) {
  const adapter = adapters[model.provider];
  const key = process.env[adapter.credential];
  if (!key) throw new Problem(503, "provider_not_configured");
  const { url, body, headers } = adapter.build(model.id, key, chat, maxOutput);
  return fetch(url, {
    method: "POST",
    signal,
    redirect: "error",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function* events(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop()!;
      if (buffer.length > 4_000_000) throw new Problem(502, "invalid_response");
      if (done) blocks.push(buffer);
      for (const block of blocks) {
        const data = block
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (data) yield data;
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export async function* read(
  model: Model,
  response: Response,
  stream: boolean,
): AsyncGenerator<Update> {
  const adapter = adapters[model.provider];
  if (!stream) {
    const update = adapter.parse(await response.json(), false);
    if (!update.finish) throw new Problem(502, "invalid_response");
    yield update;
    return;
  }
  if (!response.body) throw new Problem(502, "invalid_response");
  let finished = false,
    done = false;
  for await (const data of events(response.body)) {
    if (data === "[DONE]" && model.provider === "openai") {
      done = true;
      break;
    }
    const update = adapter.parse(JSON.parse(data), true);
    yield update;
    if (update.finish) finished = true;
    if (update.done) {
      done = true;
      break;
    }
  }
  if (!finished || (!done && model.provider !== "google"))
    throw new Problem(502, "stream_incomplete");
}
