CREATE TYPE "public"."classified_ad_status" AS ENUM('pending', 'published', 'rejected');--> statement-breakpoint
CREATE TABLE "classified_ad" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"organization_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"contact_phone" text,
	"contact_email" text,
	"status" "classified_ad_status" DEFAULT 'pending' NOT NULL,
	"rejection_reason" text,
	"rejected_at" timestamp with time zone,
	"resubmitted_at" timestamp with time zone,
	"edited_by_board" boolean DEFAULT false NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classified_ad_contact_required_check" CHECK ("classified_ad"."contact_phone" IS NOT NULL OR "classified_ad"."contact_email" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "classified_ad" ADD CONSTRAINT "classified_ad_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classified_ad" ADD CONSTRAINT "classified_ad_member_id_member_profile_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classified_ad" ADD CONSTRAINT "classified_ad_category_id_association_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."association_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "classified_ad_organization_status_published_idx" ON "classified_ad" USING btree ("organization_id","status","published_at" DESC NULLS LAST);