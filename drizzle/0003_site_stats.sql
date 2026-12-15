CREATE TABLE "daily_visitors" (
	"day" date NOT NULL,
	"visitor_id" text NOT NULL,
	"first_path" text DEFAULT '/' NOT NULL,
	"pages" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "daily_visitors_day_visitor_id_pk" PRIMARY KEY("day","visitor_id")
);
--> statement-breakpoint
CREATE TABLE "page_views" (
	"day" date NOT NULL,
	"path" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "page_views_day_path_pk" PRIMARY KEY("day","path")
);
--> statement-breakpoint
CREATE INDEX "idx_page_views_day" ON "page_views" USING btree ("day");