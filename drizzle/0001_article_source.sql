ALTER TABLE "articles" ADD COLUMN "source_type" text;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "source_url" text;--> statement-breakpoint
CREATE UNIQUE INDEX "articles_source_unique" ON "articles" USING btree ("source_type","source_id");