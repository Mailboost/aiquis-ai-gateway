import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { origin, port, production } from "./config.js";
import { db, bootstrap } from "./infrastructure/db.js";
import { Problem } from "./domain/policy.js";
import { admin } from "./presentation/admin.js";
import { auth } from "./presentation/auth.js";
import { completions } from "./presentation/chat.js";

const app = new Hono();
app.use("*", secureHeaders({ crossOriginResourcePolicy: "same-origin" }));
app.use(
  "*",
  bodyLimit({
    maxSize: 1024 * 1024,
    onError: (c) => c.json({ error: { code: "request_too_large" } }, 413),
  }),
);
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (c.req.method !== "GET" && c.req.header("origin") !== origin.origin)
    throw new Problem(403, "invalid_origin");
  await next();
});
app.onError((e, c) => {
  const err =
    e instanceof Problem ? e : new Problem(503, "service_unavailable");
  return c.json(
    {
      error: {
        code: err.code,
        message: err.code,
        request_id: c.res.headers.get("x-request-id") ?? undefined,
      },
    },
    err.status,
  );
});
app.get("/healthz", (c) => c.json({ ok: true }));
app.route("/v1", completions);
app.route("/api/auth", auth);
app.route("/api/admin", admin);
app.get("/*", serveStatic({ root: "./apps/web/dist" }));

await bootstrap();
const server = serve(
  {
    fetch: app.fetch,
    port,
    hostname: production ? "0.0.0.0" : process.env.HOST || "127.0.0.1",
  },
  () => console.log("AIQUIS AI Gateway listening on " + port),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => server.close(() => void db.$disconnect()));
