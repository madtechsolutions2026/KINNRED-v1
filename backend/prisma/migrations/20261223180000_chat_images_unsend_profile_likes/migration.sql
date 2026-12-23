-- D-091: chat photos, unsend, and profile likes.

-- AlterEnum
ALTER TYPE "media_kind" ADD VALUE 'CHAT_IMAGE';

-- AlterTable
ALTER TABLE "messages" ADD COLUMN "image_asset_id" TEXT,
ADD COLUMN "deleted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN "likes_seen_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "profile_likes" (
    "liker_id" TEXT NOT NULL,
    "liked_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_likes_pkey" PRIMARY KEY ("liker_id","liked_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "messages_image_asset_id_key" ON "messages"("image_asset_id");

-- CreateIndex
CREATE INDEX "profile_likes_liked_id_created_at_idx" ON "profile_likes"("liked_id", "created_at");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_image_asset_id_fkey" FOREIGN KEY ("image_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_likes" ADD CONSTRAINT "profile_likes_liker_id_fkey" FOREIGN KEY ("liker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_likes" ADD CONSTRAINT "profile_likes_liked_id_fkey" FOREIGN KEY ("liked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
