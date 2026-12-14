-- CreateEnum
CREATE TYPE "Status" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'BLOCKED');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "budget" DECIMAL(18,8) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "org" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "budget" DECIMAL(18,8) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("org","id")
);

-- CreateTable
CREATE TABLE "Route" (
    "org" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "perMinute" INTEGER NOT NULL,
    "maxInputBytes" INTEGER NOT NULL,
    "maxOutputTokens" INTEGER NOT NULL,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("org","project","purpose")
);

-- CreateTable
CREATE TABLE "Request" (
    "id" TEXT NOT NULL,
    "org" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" "Status" NOT NULL,
    "error" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "cost" DECIMAL(18,8),
    "reserved" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "hash" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("hash")
);

-- CreateIndex
CREATE INDEX "Request_org_createdAt_idx" ON "Request"("org", "createdAt");

-- CreateIndex
CREATE INDEX "Request_org_project_purpose_createdAt_idx" ON "Request"("org", "project", "purpose", "createdAt");

-- CreateIndex
CREATE INDEX "Request_createdAt_id_idx" ON "Request"("createdAt", "id");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_org_fkey" FOREIGN KEY ("org") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_org_project_fkey" FOREIGN KEY ("org", "project") REFERENCES "Project"("org", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
