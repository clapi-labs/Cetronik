ALTER TABLE "Message" ADD COLUMN "sentAsTemplate" TEXT;
ALTER TABLE "Tenant" ADD COLUMN "templateCost" INTEGER;
ALTER TABLE "Tenant" ADD COLUMN "serverMonthlyCost" INTEGER;
