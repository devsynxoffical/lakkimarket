-- One row per account per listing, so views_count counts unique viewers.
CREATE TABLE IF NOT EXISTS "listing_views" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_views_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "listing_views_user_id_idx" ON "listing_views"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "listing_views_listing_id_user_id_key" ON "listing_views"("listing_id", "user_id");

ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
