import { db, serial } from "../infrastructure/db.js";
import {
  plan,
  Problem,
  monthStart,
  cost,
  type Chat,
  type Model,
  type Policy,
  type Usage,
} from "../domain/policy.js";
import { models } from "../config.js";

export type Ticket = { id: string; actor: string; policy: Policy; chat: Chat };
export async function reserve({ id, actor, policy, chat }: Ticket) {
  const { org, project, purpose } = policy;
  return serial(async (tx) => {
    const now = new Date();
    const scope = { org, project, purpose };
    const settings = await tx.route.findUniqueOrThrow({
      where: { org_project_purpose: scope },
      include: { owner: { include: { organization: true } } },
    });
    const { model, alternative, output, amount } = plan(
      policy,
      models,
      chat,
      settings,
    );
    const count = await tx.request.count({
      where: {
        ...scope,
        status: { not: "BLOCKED" },
        createdAt: { gte: new Date(now.getTime() - 60000) },
      },
    });
    if (count >= settings.perMinute) throw new Problem(429, "rate_limited");
    for (const [filter, budget] of [
      [{ org }, settings.owner.organization.budget],
      [{ org, project }, settings.owner.budget],
    ] as const) {
      const { _sum } = await tx.request.aggregate({
        where: { ...filter, createdAt: { gte: monthStart(now) } },
        _sum: { reserved: true, cost: true },
      });
      if (
        amount
          .plus(_sum.reserved ?? 0)
          .plus(_sum.cost ?? 0)
          .gt(budget)
      )
        throw new Problem(429, "budget_exceeded");
    }
    await tx.request.create({
      data: {
        id,
        ...scope,
        actor,
        model: model.id,
        provider: model.provider,
        status: "PENDING",
        reserved: amount,
        createdAt: now,
      },
    });
    return { model, alternative, output };
  });
}

export function finish(
  id: string,
  model: Model,
  usage: Usage,
  started: number,
  error?: string,
  uncertain = false,
) {
  const known = usage.input !== undefined && usage.output !== undefined;
  return db.request.update({
    where: { id },
    data: {
      provider: model.provider,
      model: model.id,
      status: error ? "FAILED" : "SUCCEEDED",
      error,
      durationMs: Date.now() - started,
      inputTokens: usage.input,
      outputTokens: usage.output,
      cost: known ? cost(model, usage.input!, usage.output!) : null,
      reserved: !known && uncertain ? undefined : 0,
    },
  });
}

export async function blocked(
  { id, actor, policy, chat }: Ticket,
  error: string,
  started: number,
) {
  const { org, project, purpose } = policy;
  await db.request.create({
    data: {
      id,
      org,
      project,
      purpose,
      actor,
      model: chat.model ?? "default",
      provider: "-",
      status: "BLOCKED",
      error,
      durationMs: Date.now() - started,
    },
  });
}
