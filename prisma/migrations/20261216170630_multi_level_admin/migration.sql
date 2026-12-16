-- CreateEnum
CREATE TYPE "AccessScope" AS ENUM ('GLOBAL', 'AREA', 'LOCATION');

-- AlterEnum
ALTER TYPE "RoleCode" ADD VALUE 'AREA_SUPER_ADMIN';

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "locationId" TEXT;

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "locationId" TEXT;

-- CreateTable
CREATE TABLE "AdminScopeAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" "AccessScope" NOT NULL DEFAULT 'LOCATION',
    "locationId" TEXT,
    "zoneId" TEXT,
    "assignedBy" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminScopeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminScopeAssignment_userId_isActive_idx" ON "AdminScopeAssignment"("userId", "isActive");

-- CreateIndex
CREATE INDEX "AdminScopeAssignment_locationId_idx" ON "AdminScopeAssignment"("locationId");

-- CreateIndex
CREATE INDEX "AdminScopeAssignment_zoneId_idx" ON "AdminScopeAssignment"("zoneId");

-- CreateIndex
CREATE INDEX "AuditLog_locationId_createdAt_idx" ON "AuditLog"("locationId", "createdAt");

-- CreateIndex
CREATE INDEX "Staff_locationId_idx" ON "Staff"("locationId");

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ParkingLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminScopeAssignment" ADD CONSTRAINT "AdminScopeAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminScopeAssignment" ADD CONSTRAINT "AdminScopeAssignment_assignedBy_fkey" FOREIGN KEY ("assignedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminScopeAssignment" ADD CONSTRAINT "AdminScopeAssignment_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ParkingLocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminScopeAssignment" ADD CONSTRAINT "AdminScopeAssignment_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "ParkingZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;
