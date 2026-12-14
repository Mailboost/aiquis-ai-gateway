import { catalog, routes, key, select } from "./domain/policy.js";
import { createHash } from "node:crypto";
import { z } from "zod";

export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const production = process.env.NODE_ENV === "production";
if (production && process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0")
  throw Error("TLS verification must be enabled");
export const local = (url: URL) =>
  ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
export const origin = new URL(
  process.env.APP_ORIGIN || "http://127.0.0.1:5174",
);
if ((production || !local(origin)) && origin.protocol !== "https:")
  throw Error("APP_ORIGIN requires HTTPS");
if (production && process.env.LOCAL_ADMIN_TOKEN)
  throw Error("LOCAL_ADMIN_TOKEN is for local development only");
export const localAdmin =
  !production && local(origin) ? process.env.LOCAL_ADMIN_TOKEN : undefined;
if (localAdmin && localAdmin.length < 32)
  throw Error("LOCAL_ADMIN_TOKEN must be at least 32 characters");
export const port = z.coerce
  .number()
  .int()
  .positive()
  .max(65535)
  .parse(process.env.PORT || 3200);
export const models = catalog.parse(JSON.parse(process.env.MODELS || "[]"));
export const policies = routes.parse(JSON.parse(process.env.ROUTES || "[]"));
export const secret = z.string().min(32).parse(process.env.SESSION_SECRET);
if (
  new Set(models.map((m) => m.id)).size !== models.length ||
  new Set(policies.map(key)).size !== policies.length
)
  throw Error("Duplicate model or route");
for (const p of policies) {
  const token = process.env[p.tokenEnv];
  if (!token || token.length < 32)
    throw Error("Missing or short ERP token: " + p.tokenEnv);
  for (const name of p.models) select(p, models, name);
  if (p.fallback) select(p, models, p.fallback);
  for (const q of policies.filter((q) => q.org === p.org)) {
    if (
      p.orgBudget !== q.orgBudget ||
      (p.project === q.project && p.projectBudget !== q.projectBudget)
    )
      throw Error("Inconsistent budget defaults: " + key(p));
  }
}
export const tokens = policies.map((p) => ({
  digest: hash(process.env[p.tokenEnv]!),
  policy: p,
}));
