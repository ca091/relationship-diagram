CREATE TYPE "public"."unit_type" AS ENUM('episode', 'chapter');--> statement-breakpoint
CREATE TABLE "work_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_snapshots_work_version_unique" UNIQUE("work_id","version"),
	CONSTRAINT "work_snapshots_version_positive" CHECK ("work_snapshots"."version" > 0),
	CONSTRAINT "work_snapshots_schema_version" CHECK ("work_snapshots"."schema_version" = 1),
	CONSTRAINT "work_snapshots_hash_length" CHECK (char_length("work_snapshots"."content_hash") = 64)
);
--> statement-breakpoint
CREATE TABLE "works" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(255) NOT NULL,
	"title" text NOT NULL,
	"unit_type" "unit_type" NOT NULL,
	"total_units" integer NOT NULL,
	"current_snapshot_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "works_slug_unique" UNIQUE("slug"),
	CONSTRAINT "works_total_units_positive" CHECK ("works"."total_units" > 0)
);
--> statement-breakpoint
ALTER TABLE "work_snapshots" ADD CONSTRAINT "work_snapshots_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "works" ADD CONSTRAINT "works_current_snapshot_id_work_snapshots_id_fk" FOREIGN KEY ("current_snapshot_id") REFERENCES "public"."work_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_snapshots_work_created_idx" ON "work_snapshots" USING btree ("work_id","created_at");