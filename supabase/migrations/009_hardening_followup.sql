-- ==============================================================================
-- DigitalEstate PostgreSQL Migration 009
-- Validate historical composite estate-owner foreign keys from 006,
-- pin trigger function search_path, and constrain estate_feature_records.
-- Non-destructive additive hardening migration.
-- ==============================================================================

ALTER TABLE public.assets VALIDATE CONSTRAINT assets_estate_owner_fk;
ALTER TABLE public.beneficiaries VALIDATE CONSTRAINT beneficiaries_estate_owner_fk;
ALTER TABLE public.trusted_verifiers VALIDATE CONSTRAINT trusted_verifiers_estate_owner_fk;

ALTER FUNCTION public.set_updated_at() SET search_path = '';
ALTER FUNCTION public.prevent_audit_log_mutation() SET search_path = '';
REVOKE ALL ON FUNCTION public.set_updated_at(), public.prevent_audit_log_mutation()
  FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'estate_feature_records_type_check'
      AND connamespace = 'public'::regnamespace
  ) THEN
    ALTER TABLE public.estate_feature_records
      ADD CONSTRAINT estate_feature_records_type_check
      CHECK (record_type IN ('nominee', 'subscription', 'claim_progress', 'delegation', 'annual_review'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'estate_feature_records_estate_owner_fk'
      AND connamespace = 'public'::regnamespace
  ) THEN
    ALTER TABLE public.estate_feature_records
      ADD CONSTRAINT estate_feature_records_estate_owner_fk
      FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id);
  END IF;
END $$;
