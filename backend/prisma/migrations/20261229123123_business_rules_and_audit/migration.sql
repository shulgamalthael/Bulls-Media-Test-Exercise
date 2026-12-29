/*
  Warnings:

  - Added the required column `canManageBilling` to the `Customer` table without a default value. This is not possible if the table is not empty.
  - Added the required column `asOf` to the `Workspace` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCEEDED', 'REJECTED', 'FAILED');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "canManageBilling" BOOLEAN NOT NULL;

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "asOf" TIMESTAMP(3) NOT NULL;

-- CreateTable
CREATE TABLE "AuditRecord" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "customerId" TEXT,
    "action" TEXT NOT NULL,
    "riskLevel" "RiskLevel" NOT NULL,
    "outcome" "AuditOutcome" NOT NULL,
    "input" JSONB NOT NULL,
    "output" JSONB,
    "error" TEXT,
    "durationMs" INTEGER NOT NULL,

    CONSTRAINT "AuditRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditRecord_requestId_createdAt_idx" ON "AuditRecord"("requestId", "createdAt");
