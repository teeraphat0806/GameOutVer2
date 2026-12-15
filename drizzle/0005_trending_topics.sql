CREATE TABLE "trending_topics" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "trending_topics_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"searches" integer DEFAULT 0 NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_trending_topics_position" ON "trending_topics" USING btree ("position");--> statement-breakpoint
-- ข้อมูลเริ่มต้น (เหมือนแถบเดิม) เพื่อให้หน้าแรกแสดงเหมือนเดิมหลัง migrate
INSERT INTO "trending_topics" ("name", "searches", "url", "position") VALUES
	('GTA VI', 125000, '', 0),
	('PS6', 98000, '', 1),
	('Nintendo Switch 2', 87000, '', 2),
	('Elden Ring DLC', 76000, '', 3),
	('Valorant VCT', 65000, '', 4),
	('Monster Hunter Wilds', 54000, '', 5);
