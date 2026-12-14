import { Hono } from "hono";
import { current } from "./auth.js";
import { Problem } from "../domain/policy.js";
import { summary, requests, updateSettings } from "../application/admin.js";
export const admin = new Hono();
admin.use("*", async (c, next) => {
  if (!(await current(c))) throw new Problem(401, "unauthorized");
  await next();
});
admin.get("/summary", async (c) => c.json(await summary()));
admin.put("/settings", async (c) =>
  c.json(await updateSettings(await c.req.json().catch(() => null))),
);
admin.get("/requests", async (c) => c.json(await requests(c.req.query())));
