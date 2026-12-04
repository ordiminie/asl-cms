CREATE TABLE "action_permission_override" (
	"organization_id" uuid NOT NULL,
	"action_id" text NOT NULL,
	"role" "organization_role" NOT NULL,
	"allowed" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "action_permission_override_organization_id_action_id_role_pk" PRIMARY KEY("organization_id","action_id","role"),
	CONSTRAINT "action_permission_override_role_not_owner_check" CHECK ("action_permission_override"."role" <> 'owner')
);
--> statement-breakpoint
ALTER TABLE "action_permission_override" ADD CONSTRAINT "action_permission_override_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_permission_override" ADD CONSTRAINT "action_permission_override_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;