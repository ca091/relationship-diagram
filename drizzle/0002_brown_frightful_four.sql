CREATE TABLE "rate_limit_buckets" (
	"bucket_key" varchar(255) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"request_count" integer NOT NULL,
	CONSTRAINT "rate_limit_buckets_key_window_unique" UNIQUE("bucket_key","window_start"),
	CONSTRAINT "rate_limit_buckets_request_count_positive" CHECK ("rate_limit_buckets"."request_count" > 0)
);
--> statement-breakpoint
CREATE INDEX "rate_limit_buckets_window_start_idx" ON "rate_limit_buckets" USING btree ("window_start");