import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "@prisma/client";
import { policies } from "../config.js";
const url = new URL(process.env.DATABASE_URL!);
if (url.searchParams.get("schema") !== "ai_gateway")
  throw Error("DATABASE_URL requires ?schema=ai_gateway");
export const db = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString: url.href },
    { schema: "ai_gateway" },
  ),
});

// Defaults only apply to new scopes. Never reset an operator's edits on restart.
export async function bootstrap() {
  for (const p of policies) {
    const { org, project, purpose, perMinute, maxInputBytes, maxOutputTokens } =
      p;
    await db.organization.upsert({
      where: { id: org },
      create: { id: org, budget: p.orgBudget },
      update: {},
    });
    await db.project.upsert({
      where: { org_id: { org, id: project } },
      create: { org, id: project, budget: p.projectBudget },
      update: {},
    });
    await db.route.upsert({
      where: { org_project_purpose: { org, project, purpose } },
      create: {
        org,
        project,
        purpose,
        perMinute,
        maxInputBytes,
        maxOutputTokens,
        model: p.models[0],
      },
      update: {},
    });
  }
  await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}

// PostgreSQL rejects write skew under serializable isolation. Retry the DB work
// only; external requests must never run in this transaction.
export async function serial<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  for (let i = 0; ; i++) {
    try {
      return await db.$transaction(fn, { isolationLevel: "Serializable" });
    } catch (e) {
      if (
        !(e instanceof Prisma.PrismaClientKnownRequestError) ||
        e.code !== "P2034" ||
        i >= 5
      )
        throw e;
      await new Promise((resolve) =>
        setTimeout(resolve, 10 * 2 ** i + Math.random() * 15),
      );
    }
  }
}
