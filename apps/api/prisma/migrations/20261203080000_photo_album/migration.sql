ALTER TABLE "Attachment" ADD COLUMN "groupId" TEXT;
CREATE INDEX "Attachment_groupId_idx" ON "Attachment"("groupId");
