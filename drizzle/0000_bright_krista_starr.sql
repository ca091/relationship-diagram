CREATE TYPE "public"."layout_mode" AS ENUM('faction', 'free');--> statement-breakpoint
CREATE TYPE "public"."relationship_type" AS ENUM('family', 'romance', 'friend', 'enemy', 'mentor', 'loyalty', 'control', 'other');--> statement-breakpoint
CREATE TYPE "public"."revision_status" AS ENUM('draft', 'review', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."unit_type" AS ENUM('episode', 'chapter');--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"stable_key" varchar(255) NOT NULL,
	"name" text NOT NULL,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text NOT NULL,
	"avatar_url" text,
	"faction_key" varchar(255),
	"importance" integer NOT NULL,
	"introduced_at" integer NOT NULL,
	"revealed_at" integer NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "characters_revision_id_stable_key_unique" UNIQUE("revision_id","stable_key"),
	CONSTRAINT "characters_importance_range" CHECK ("characters"."importance" between 1 and 3),
	CONSTRAINT "characters_introduced_at_positive" CHECK ("characters"."introduced_at" > 0),
	CONSTRAINT "characters_revealed_at_positive" CHECK ("characters"."revealed_at" > 0)
);
--> statement-breakpoint
CREATE TABLE "factions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"stable_key" varchar(255) NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"sort_order" integer NOT NULL,
	CONSTRAINT "factions_revision_id_stable_key_unique" UNIQUE("revision_id","stable_key")
);
--> statement-breakpoint
CREATE TABLE "graph_layouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"mode" "layout_mode" NOT NULL,
	"positions" jsonb NOT NULL,
	CONSTRAINT "graph_layouts_revision_id_mode_unique" UNIQUE("revision_id","mode")
);
--> statement-breakpoint
CREATE TABLE "relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"stable_key" varchar(255) NOT NULL,
	"source_key" varchar(255) NOT NULL,
	"target_key" varchar(255) NOT NULL,
	"type" "relationship_type" NOT NULL,
	"label" text NOT NULL,
	"directed" boolean NOT NULL,
	"strength" integer NOT NULL,
	"active_from" integer NOT NULL,
	"active_to" integer,
	"revealed_at" integer NOT NULL,
	"summary" text,
	"sort_order" integer NOT NULL,
	CONSTRAINT "relationships_revision_id_stable_key_unique" UNIQUE("revision_id","stable_key"),
	CONSTRAINT "relationships_strength_range" CHECK ("relationships"."strength" between 1 and 3),
	CONSTRAINT "relationships_active_from_positive" CHECK ("relationships"."active_from" > 0),
	CONSTRAINT "relationships_active_to_positive" CHECK ("relationships"."active_to" is null or "relationships"."active_to" > 0),
	CONSTRAINT "relationships_active_range" CHECK ("relationships"."active_to" is null or "relationships"."active_to" >= "relationships"."active_from"),
	CONSTRAINT "relationships_revealed_at_positive" CHECK ("relationships"."revealed_at" > 0)
);
--> statement-breakpoint
CREATE TABLE "work_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" "revision_status" NOT NULL,
	"base_revision_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "work_revisions_work_id_version_unique" UNIQUE("work_id","version"),
	CONSTRAINT "work_revisions_version_positive" CHECK ("work_revisions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "works" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(255) NOT NULL,
	"title" text NOT NULL,
	"unit_type" "unit_type" NOT NULL,
	"total_units" integer NOT NULL,
	"current_published_revision_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "works_slug_unique" UNIQUE("slug"),
	CONSTRAINT "works_total_units_positive" CHECK ("works"."total_units" > 0)
);
--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "factions" ADD CONSTRAINT "factions_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph_layouts" ADD CONSTRAINT "graph_layouts_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_revision_id_work_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD CONSTRAINT "work_revisions_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD CONSTRAINT "work_revisions_base_revision_id_work_revisions_id_fk" FOREIGN KEY ("base_revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "works" ADD CONSTRAINT "works_current_published_revision_id_work_revisions_id_fk" FOREIGN KEY ("current_published_revision_id") REFERENCES "public"."work_revisions"("id") ON DELETE set null ON UPDATE no action;