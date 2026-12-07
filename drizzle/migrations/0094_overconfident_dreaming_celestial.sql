CREATE TYPE "public"."voirie_item_kind" AS ENUM('path', 'gate');--> statement-breakpoint
CREATE TABLE "voirie_item" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" "voirie_item_kind" NOT NULL,
	"name" text NOT NULL,
	"status_id" uuid NOT NULL,
	"message" text,
	"rank" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voirie_plan" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"image_key" text NOT NULL,
	"byte_size" integer NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voirie_item" ADD CONSTRAINT "voirie_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voirie_item" ADD CONSTRAINT "voirie_item_status_id_association_category_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."association_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voirie_plan" ADD CONSTRAINT "voirie_plan_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "voirie_item_organization_kind_rank_idx" ON "voirie_item" USING btree ("organization_id","kind","rank");