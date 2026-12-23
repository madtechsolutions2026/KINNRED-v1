-- D-087: Instagram-style circle posts — photos, likes and comments.

-- AlterEnum
ALTER TYPE "media_kind" ADD VALUE 'CIRCLE_POST';

-- CreateTable
CREATE TABLE "circle_post_images" (
    "id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "circle_post_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_post_likes" (
    "post_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_post_likes_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "circle_post_comments" (
    "id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_post_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "circle_post_images_asset_id_key" ON "circle_post_images"("asset_id");

-- CreateIndex
CREATE INDEX "circle_post_images_post_id_position_idx" ON "circle_post_images"("post_id", "position");

-- CreateIndex
CREATE INDEX "circle_post_likes_user_id_idx" ON "circle_post_likes"("user_id");

-- CreateIndex
CREATE INDEX "circle_post_comments_post_id_created_at_idx" ON "circle_post_comments"("post_id", "created_at");

-- CreateIndex
CREATE INDEX "circle_post_comments_author_id_idx" ON "circle_post_comments"("author_id");

-- AddForeignKey
ALTER TABLE "circle_post_images" ADD CONSTRAINT "circle_post_images_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "circle_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_post_images" ADD CONSTRAINT "circle_post_images_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_post_likes" ADD CONSTRAINT "circle_post_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "circle_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_post_likes" ADD CONSTRAINT "circle_post_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_post_comments" ADD CONSTRAINT "circle_post_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "circle_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_post_comments" ADD CONSTRAINT "circle_post_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
