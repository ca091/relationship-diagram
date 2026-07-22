ALTER TABLE "work_revisions" ADD COLUMN "slug" varchar(255);--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "original_title" text;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "year" integer;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "unit_type" "unit_type";--> statement-breakpoint
ALTER TABLE "work_revisions" ADD COLUMN "total_units" integer;--> statement-breakpoint
UPDATE "work_revisions"
SET
	"slug" = "works"."slug",
	"title" = "works"."title",
	"original_title" = "works"."original_title",
	"description" = "works"."description",
	"year" = "works"."year",
	"cover_url" = "works"."cover_url",
	"unit_type" = "works"."unit_type",
	"total_units" = "works"."total_units"
FROM "works"
WHERE "work_revisions"."work_id" = "works"."id";--> statement-breakpoint
ALTER TABLE "work_revisions" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ALTER COLUMN "unit_type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ALTER COLUMN "total_units" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "work_revisions" ADD CONSTRAINT "work_revisions_total_units_positive" CHECK ("work_revisions"."total_units" > 0);--> statement-breakpoint
ALTER TABLE "work_revisions" ADD CONSTRAINT "work_revisions_year_range" CHECK ("work_revisions"."year" is null or "work_revisions"."year" between 1 and 9999);
