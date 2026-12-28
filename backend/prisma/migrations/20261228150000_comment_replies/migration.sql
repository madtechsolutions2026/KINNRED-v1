-- D-094: replies to circle post comments (one level deep)
ALTER TABLE "circle_post_comments" ADD COLUMN "parent_id" TEXT;

CREATE INDEX "circle_post_comments_parent_id_idx" ON "circle_post_comments"("parent_id");

ALTER TABLE "circle_post_comments" ADD CONSTRAINT "circle_post_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "circle_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
