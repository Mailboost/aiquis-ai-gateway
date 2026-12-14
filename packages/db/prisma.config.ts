import { defineConfig } from "prisma/config";
const url = process.env.DATABASE_URL;
if (url && new URL(url).searchParams.get("schema") !== "ai_gateway")
  throw Error("DATABASE_URL requires ?schema=ai_gateway");
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});
