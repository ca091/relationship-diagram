CREATE TYPE "public"."content_origin" AS ENUM('manual', 'ai');--> statement-breakpoint
CREATE TYPE "public"."evidence_target_kind" AS ENUM('character', 'relationship');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('confirmed', 'needs_review', 'rejected');--> statement-breakpoint
CREATE TABLE "evidence_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"target_kind" "evidence_target_kind" NOT NULL,
	"target_key" varchar(255) NOT NULL,
	"source_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_links_target_source_unique" UNIQUE("revision_id","target_kind","target_key","source_id")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"stable_key" varchar(255) NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"domain" varchar(255) NOT NULL,
	"retrieved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"excerpt" text,
	CONSTRAINT "sources_revision_id_stable_key_unique" UNIQUE("revision_id","stable_key"),
	CONSTRAINT "sources_excerpt_length" CHECK ("sources"."excerpt" is null or char_length("sources"."excerpt") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "origin" "content_origin" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "review_status" "review_status" DEFAULT 'confirmed' NOT NULL;--> statement-breakpoint
ALTER TABLE "factions" ADD COLUMN "origin" "content_origin" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "factions" ADD COLUMN "review_status" "review_status" DEFAULT 'confirmed' NOT NULL;--> statement-breakpoint
ALTER TABLE "relationships" ADD COLUMN "origin" "content_origin" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "relationships" ADD COLUMN "review_status" "review_status" DEFAULT 'confirmed' NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "content_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "works" ADD COLUMN "original_title" text;--> statement-breakpoint
ALTER TABLE "works" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "works" ADD COLUMN "year" integer;--> statement-breakpoint
ALTER TABLE "works" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "evidence_links" ADD CONSTRAINT "evidence_links_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_links" ADD CONSTRAINT "evidence_links_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_links_revision_target_idx" ON "evidence_links" USING btree ("revision_id","target_kind","target_key");--> statement-breakpoint
CREATE INDEX "sources_revision_id_idx" ON "sources" USING btree ("revision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_revisions_one_active_per_work" ON "work_revisions" USING btree ("work_id") WHERE "work_revisions"."status" in ('draft', 'review');--> statement-breakpoint
ALTER TABLE "work_revisions" ADD CONSTRAINT "work_revisions_content_version_positive" CHECK ("work_revisions"."content_version" > 0);--> statement-breakpoint
ALTER TABLE "works" ADD CONSTRAINT "works_year_range" CHECK ("works"."year" is null or "works"."year" between 1 and 9999);