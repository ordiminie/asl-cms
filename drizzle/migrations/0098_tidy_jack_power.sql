CREATE TYPE "public"."member_data_copy_channel" AS ENUM('online', 'mail', 'in_person');--> statement-breakpoint
CREATE TYPE "public"."member_data_copy_delivery_mode" AS ENUM('download', 'mail', 'in_person');--> statement-breakpoint
CREATE TYPE "public"."member_data_copy_status" AS ENUM('requested', 'running', 'ready', 'failed', 'expired');--> statement-breakpoint
CREATE TABLE "member_data_copy" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"channel" "member_data_copy_channel" NOT NULL,
	"subject_member_profile_id" uuid,
	"member_profile_ids" uuid[] NOT NULL,
	"requester_user_id" uuid,
	"received_on" date NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"status" "member_data_copy_status" NOT NULL,
	"heartbeat_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"byte_size" bigint,
	"delivered_on" date,
	"delivery_mode" "member_data_copy_delivery_mode",
	"delivered_recorded_at" timestamp with time zone,
	"delivered_by_user_id" uuid,
	CONSTRAINT "member_data_copy_delivery_pair_check" CHECK (("member_data_copy"."delivery_mode" is null) = ("member_data_copy"."delivered_on" is null)),
	CONSTRAINT "member_data_copy_delivery_after_receipt_check" CHECK ("member_data_copy"."delivered_on" >= "member_data_copy"."received_on"),
	CONSTRAINT "member_data_copy_online_delivery_check" CHECK ("member_data_copy"."delivery_mode" is null or ("member_data_copy"."channel" = 'online') = ("member_data_copy"."delivery_mode" = 'download')),
	CONSTRAINT "member_data_copy_subject_check" CHECK ("member_data_copy"."channel" <> 'online' or "member_data_copy"."subject_member_profile_id" is null)
);
--> statement-breakpoint
ALTER TABLE "member_data_copy" ADD CONSTRAINT "member_data_copy_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_data_copy" ADD CONSTRAINT "member_data_copy_subject_member_profile_id_member_profile_id_fk" FOREIGN KEY ("subject_member_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_data_copy" ADD CONSTRAINT "member_data_copy_requester_user_id_user_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_data_copy" ADD CONSTRAINT "member_data_copy_delivered_by_user_id_user_id_fk" FOREIGN KEY ("delivered_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_data_copy_organization_requester_idx" ON "member_data_copy" USING btree ("organization_id","requester_user_id");--> statement-breakpoint
CREATE INDEX "member_data_copy_member_profile_ids_idx" ON "member_data_copy" USING gin ("member_profile_ids");