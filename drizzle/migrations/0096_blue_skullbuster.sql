CREATE TYPE "public"."data_export_status" AS ENUM('requested', 'running', 'ready', 'failed', 'expired');--> statement-breakpoint
CREATE TABLE "data_export" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"generation_id" uuid NOT NULL,
	"status" "data_export_status" NOT NULL,
	"requested_by_user_id" uuid,
	"requested_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"byte_size" bigint,
	CONSTRAINT "data_export_generation_id_unique" UNIQUE("generation_id")
);
--> statement-breakpoint
ALTER TABLE "data_export" ADD CONSTRAINT "data_export_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_export" ADD CONSTRAINT "data_export_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;