-- Isolation multi-tenant de la voirie (ADR 002, ADR 082, s34).
-- Fichier prepare par `drizzle-kit generate --custom`, patron de
-- `0093_classified_ad_rls.sql` : RLS activee ET forcee, policy
-- `tenant_isolation` qui ne laisse passer que les lignes du tenant pose par
-- `withTenant()`, ou toutes sous `app.bypass_rls = 'on'` (seed, SuperAdmin).
--
-- Les deux policies portent **directement** sur `organization_id` : chaque
-- element et le plan portent leur propre colonne de tenant, aucune jointure.
--
-- Sans tenant pose, `current_setting(..., true)` vaut NULL : aucune ligne ne
-- sort. Un oubli de scope ne fuite pas, il ne retourne rien. La policy FOR ALL
-- sans WITH CHECK reutilise son USING : une ecriture hors tenant est refusee.

ALTER TABLE "voirie_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "voirie_item" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "voirie_item"
  USING (
    "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    OR current_setting('app.bypass_rls', true) = 'on'
  );--> statement-breakpoint
ALTER TABLE "voirie_plan" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "voirie_plan" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "voirie_plan"
  USING (
    "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    OR current_setting('app.bypass_rls', true) = 'on'
  );
