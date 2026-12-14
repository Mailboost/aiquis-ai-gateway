import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { local, production } from "../config.js";
import { Problem } from "../domain/policy.js";

const issuer = new URL(process.env.OAUTH_ISSUER ?? "");
const audience = process.env.OAUTH_AUDIENCE?.trim();
if (
  !audience ||
  issuer.username ||
  issuer.password ||
  issuer.search ||
  issuer.hash ||
  (issuer.protocol !== "https:" &&
    !(issuer.protocol === "http:" && !production && local(issuer)))
)
  throw Error("Configure OAUTH_ISSUER and OAUTH_AUDIENCE");
const expectedIssuer = issuer.href.replace(/\/$/, "");
// AIQUIS IdP publishes keys under each environment's issuer path.
const keys = createRemoteJWKSet(new URL(expectedIssuer + "/jwks"));

export async function verifyERP(token: string) {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    typ: "at+jwt",
    issuer: expectedIssuer,
    audience,
    requiredClaims: ["exp", "iat", "sub", "client_id", "jti"],
    maxTokenAge: 300,
  }).catch((error: unknown) => {
    if (
      error instanceof errors.JWKSTimeout ||
      !(error instanceof errors.JOSEError)
    )
      throw new Problem(503, "issuer_unavailable");
    throw new Problem(401, "unauthorized");
  });
  if (
    payload.cnf !== undefined ||
    typeof payload.client_id !== "string" ||
    payload.sub !== payload.client_id ||
    payload.aud !== audience
  )
    throw new Problem(401, "unauthorized");
  if (payload.scope !== "ai.invoke") throw new Problem(403, "scope_forbidden");
  return payload.client_id;
}
