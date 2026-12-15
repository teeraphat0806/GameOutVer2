CREATE TABLE "stats_imports" (
	"day" date NOT NULL,
	"path" text DEFAULT '/' NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"visitors" integer DEFAULT 0 NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stats_imports_day_path_pk" PRIMARY KEY("day","path")
);
