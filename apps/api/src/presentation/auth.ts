import { randomBytes, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import {
  getCookie,
  setCookie,
  deleteCookie,
  setSignedCookie,
  getSignedCookie,
} from "hono/cookie";
import * as oidc from "openid-client";
import { db } from "../infrastructure/db.js";
import {
  origin,
  local,
  production,
  localAdmin,
  secret,
  hash,
} from "../config.js";
import { Problem } from "../domain/policy.js";

const options = {
  secure: origin.protocol === "https:",
  httpOnly: true,
  sameSite: "Lax" as const,
  path: "/api",
};
const callback = origin.origin + "/api/auth/callback";
const allowList = new Set(
  process.env.ADMIN_SUBJECTS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const allowed = (sub: string) =>
  sub === "local-admin" ? !!localAdmin : allowList.has(sub);
let client: oidc.Configuration | undefined;
async function config() {
  if (client) return client;
  const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET } = process.env;
  if (!OIDC_ISSUER || !OIDC_CLIENT_ID || !OIDC_CLIENT_SECRET || !allowList.size)
    throw new Problem(503, "oidc_not_configured");
  const issuer = new URL(OIDC_ISSUER);
  const execute = [oidc.enableNonRepudiationChecks];
  if (!production && local(issuer)) execute.push(oidc.allowInsecureRequests);
  client = await oidc.discovery(
    issuer,
    OIDC_CLIENT_ID,
    OIDC_CLIENT_SECRET,
    oidc.ClientSecretBasic(),
    { execute },
  );
  return client;
}
async function login(c: Context, subject: string) {
  if (!allowed(subject)) throw new Problem(403, "not_admin");
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      hash: hash(token),
      subject,
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  setCookie(c, "gw_session", token, { ...options, maxAge: 3600 });
}
export async function current(c: Context) {
  const token = getCookie(c, "gw_session");
  if (!token) return null;
  const session = await db.session.findUnique({ where: { hash: hash(token) } });
  return session && allowed(session.subject) && session.expiresAt > new Date()
    ? session.subject
    : null;
}

export const auth = new Hono();
auth.get("/session", async (c) =>
  c.json({ subject: await current(c), local: !!localAdmin }),
);
auth.get("/login", async (c) => {
  const conf = await config();
  const verifier = oidc.randomPKCECodeVerifier(),
    nonce = oidc.randomNonce(),
    state = oidc.randomState();
  await setSignedCookie(
    c,
    "gw_oidc",
    JSON.stringify({ verifier, nonce, state, expires: Date.now() + 600000 }),
    secret,
    { ...options, maxAge: 600 },
  );
  return c.redirect(
    oidc.buildAuthorizationUrl(conf, {
      scope: "openid",
      redirect_uri: callback,
      response_type: "code",
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
    }).href,
  );
});
auth.get("/callback", async (c) => {
  const flow = await getSignedCookie(c, secret, "gw_oidc");
  deleteCookie(c, "gw_oidc", options);
  if (!flow) throw new Problem(400, "expired_login");
  const { verifier, nonce, state, expires } = JSON.parse(flow);
  if (expires < Date.now()) throw new Problem(400, "expired_login");
  const url = new URL(callback);
  url.search = new URL(c.req.url).search;
  const grant = await oidc
    .authorizationCodeGrant(await config(), url, {
      pkceCodeVerifier: verifier,
      expectedNonce: nonce,
      expectedState: state,
      idTokenExpected: true,
    })
    .catch(() => {
      throw new Problem(401, "login_failed");
    });
  await login(c, grant.claims()!.sub);
  return c.redirect(origin.origin);
});
auth.post("/local", async (c) => {
  if (!localAdmin) return c.notFound();
  const { token } = await c.req.json().catch(() => ({}));
  if (
    typeof token !== "string" ||
    !timingSafeEqual(Buffer.from(hash(localAdmin)), Buffer.from(hash(token)))
  )
    throw new Problem(401, "invalid_token");
  await login(c, "local-admin");
  return c.json({ ok: true });
});
auth.post("/logout", async (c) => {
  const value = getCookie(c, "gw_session");
  if (value) await db.session.deleteMany({ where: { hash: hash(value) } });
  deleteCookie(c, "gw_session", options);
  return c.json({ ok: true });
});
