CREATE TABLE "water_reading" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"organization_id" uuid NOT NULL,
	"parcel_id" uuid NOT NULL,
	"meter_number" text NOT NULL,
	"read_on" date NOT NULL,
	"index_value" integer NOT NULL,
	"is_estimated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "water_reading_organization_meter_read_on_unique" UNIQUE("organization_id","meter_number","read_on"),
	CONSTRAINT "water_reading_index_value_check" CHECK ("water_reading"."index_value" >= 0)
);
--> statement-breakpoint
ALTER TABLE "water_reading" ADD CONSTRAINT "water_reading_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_reading" ADD CONSTRAINT "water_reading_parcel_id_parcel_id_fk" FOREIGN KEY ("parcel_id") REFERENCES "public"."parcel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "water_reading_parcel_read_on_idx" ON "water_reading" USING btree ("parcel_id","read_on");