-- D-090: shareable circle invite links.

-- AlterTable
ALTER TABLE "circles" ADD COLUMN "invite_code" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "circles_invite_code_key" ON "circles"("invite_code");
