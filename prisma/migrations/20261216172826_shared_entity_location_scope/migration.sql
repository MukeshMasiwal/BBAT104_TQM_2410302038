-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "locationId" TEXT;

-- AlterTable
ALTER TABLE "Defect" ADD COLUMN     "assetId" TEXT,
ADD COLUMN     "locationId" TEXT;

-- CreateIndex
CREATE INDEX "Complaint_locationId_createdAt_idx" ON "Complaint"("locationId", "createdAt");

-- CreateIndex
CREATE INDEX "Defect_locationId_createdAt_idx" ON "Defect"("locationId", "createdAt");

-- CreateIndex
CREATE INDEX "Defect_assetId_idx" ON "Defect"("assetId");

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ParkingLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ParkingLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
