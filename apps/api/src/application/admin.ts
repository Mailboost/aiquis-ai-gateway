import { z } from "zod";
import { models, policies } from "../config.js";
import {
  key,
  monthStart,
  Problem,
  scope,
  select,
  setting,
} from "../domain/policy.js";
import { db } from "../infrastructure/db.js";
import type { Prisma } from "@prisma/client";
import { Status } from "@prisma/client";
export async function summary() {
  const from = monthStart();
  const [rows, settings] = await Promise.all([
    db.request.groupBy({
      by: ["org", "project", "provider", "model", "status"],
      where: { createdAt: { gte: from } },
      _count: true,
      _sum: {
        inputTokens: true,
        outputTokens: true,
        cost: true,
        reserved: true,
      },
    }),
    db.route.findMany({
      include: { owner: { include: { organization: true } } },
      orderBy: [{ org: "asc" }, { project: "asc" }, { purpose: "asc" }],
    }),
  ]);
  const routes = settings.flatMap(({ owner, ...r }) => {
    const policy = policies.find((p) => key(p) === key(r));
    if (!policy) return [];
    return [
      {
        ...r,
        orgBudget: Number(owner.organization.budget),
        projectBudget: Number(owner.budget),
        models: policy.models,
      },
    ];
  });
  return {
    from,
    routes,
    rows: rows.map(({ _count, _sum, ...r }) => ({
      ...r,
      count: _count,
      input: _sum.inputTokens ?? 0,
      output: _sum.outputTokens ?? 0,
      cost: Number(_sum.cost),
      reserved: Number(_sum.reserved),
    })),
  };
}
export async function updateSettings(body: unknown) {
  const parsed = setting.extend(scope.shape).safeParse(body);
  if (!parsed.success) throw new Problem(400, "invalid_settings");
  const { org, project, purpose, orgBudget, projectBudget, ...data } =
    parsed.data;
  const policy = policies.find((p) => key(p) === key(parsed.data));
  if (!policy) throw new Problem(403, "scope_forbidden");
  select(policy, models, data.model);
  await db.$transaction([
    db.organization.update({ where: { id: org }, data: { budget: orgBudget } }),
    db.project.update({
      where: { org_id: { org, id: project } },
      data: { budget: projectBudget },
    }),
    db.route.update({
      where: { org_project_purpose: { org, project, purpose } },
      data,
    }),
  ]);
  return { ok: true };
}
export async function requests(filters: Record<string, string>) {
  const params = z
    .object({
      org: scope.shape.org.optional(),
      project: scope.shape.project.optional(),
      q: z.string().trim().max(128).optional(),
      status: z.enum(Status).optional(),
      cursor: z.uuid().optional(),
    })
    .safeParse(filters);
  if (!params.success) throw new Problem(400, "invalid_filter");
  const { q, status, cursor, org, project } = params.data;
  const where: Prisma.RequestWhereInput = { status, org, project };
  if (q) {
    const search = {
      contains: q.replace(/[\\%_]/g, "\\$&"),
      mode: "insensitive" as const,
    };
    where.OR = [
      { id: search },
      { actor: search },
      { org: search },
      { project: search },
      { model: search },
      { purpose: search },
      { error: search },
    ];
  }
  const rows = await db.request.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  return {
    rows: rows.slice(0, 50),
    next: rows.length > 50 ? rows[49].id : null,
  };
}
