import { Problem, type Usage } from "../domain/policy.js";
import { send, read } from "../infrastructure/providers/index.js";
import { reserve, blocked, finish, type Ticket } from "./usage.js";
import type { Update } from "../infrastructure/providers/types.js";

export async function generate(ticket: Ticket, abort: AbortSignal) {
  const started = Date.now();
  const { id, policy, chat } = ticket;
  const reservation = await reserve(ticket).catch(async (e) => {
    if (e instanceof Problem) await blocked(ticket, e.code, started);
    throw e;
  });
  let model = reservation.model;
  const signal = AbortSignal.any([abort, AbortSignal.timeout(90000)]);
  const usage: Usage = {};
  const failure = (e: unknown) =>
    e instanceof Problem
      ? e
      : signal.aborted
        ? new Problem(504, abort.aborted ? "client_closed" : "timeout")
        : new Problem(502, "upstream_error");
  let uncertain = false;
  try {
    const candidates = [model];
    if (policy.retryOnRateLimit) candidates.push(model);
    if (reservation.alternative && reservation.alternative.id !== model.id)
      candidates.push(reservation.alternative);
    // A 429 before generation is the only retryable response. Never replay
    // ambiguous timeouts, network failures or partially delivered text.
    for (const [i, candidate] of candidates.entries()) {
      model = candidate;
      uncertain = true;
      const response = await send(model, chat, reservation.output, signal);
      if (!response.ok) {
        await response.body?.cancel();
        uncertain = response.status >= 500;
        if (response.status === 429 && i + 1 < candidates.length) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        throw response.status === 429
          ? new Problem(429, "provider_rate_limited")
          : new Problem(502, "upstream_error");
      }
      const selected = model;
      const consume = async (write: (text: string) => Promise<void>) => {
        let reason: Update["finish"];
        try {
          for await (const update of read(selected, response, chat.stream)) {
            if (update.usage?.input !== undefined)
              usage.input = update.usage.input;
            if (update.usage?.output !== undefined)
              usage.output = update.usage.output;
            if (update.finish) reason = update.finish;
            if (update.text) await write(update.text);
          }
        } catch (e) {
          const err = failure(e);
          await finish(id, selected, usage, started, err.code, true);
          throw err;
        }
        await finish(id, selected, usage, started, undefined, true);
        return {
          reason,
          usage:
            usage.input !== undefined && usage.output !== undefined
              ? {
                  prompt_tokens: usage.input,
                  completion_tokens: usage.output,
                  total_tokens: usage.input + usage.output,
                }
              : undefined,
        };
      };
      return { model: selected.id, consume };
    }
    throw new Problem(502, "upstream_error");
  } catch (e) {
    const err = failure(e);
    await finish(
      id,
      model,
      usage,
      started,
      err.code,
      uncertain && err.status !== 503,
    );
    throw err;
  }
}
