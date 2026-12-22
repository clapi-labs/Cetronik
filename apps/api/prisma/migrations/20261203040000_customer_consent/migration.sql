ALTER TABLE "Customer" ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "consentVersion" TEXT,
ADD COLUMN "consentChannel" TEXT,
ADD COLUMN "anonymizedAt" TIMESTAMP(3);
