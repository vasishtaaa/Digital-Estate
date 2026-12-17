-- Run as the migration owner on staging. Every row must pass.
WITH protected_rpc(signature) AS (VALUES
  ('public.provision_registration(uuid,text,text,text)'),
  ('public.save_checkin_configuration(jsonb)'),
  ('public.reserve_storage(uuid,bigint)'),
  ('public.release_storage(uuid,bigint)'),
  ('public.claim_failed_notifications(timestamptz,timestamptz)'),
  ('public.submit_access_request(jsonb,uuid[])'),
  ('public.check_rate_limit(text,integer,integer)'),
  ('public.cancel_access_request(uuid,uuid,text)'),
  ('public.cast_verification_vote(uuid,uuid,text,text)'),
  ('public.finalize_waiting_period_release(uuid,integer)'),
  ('public.claim_checkin(uuid,text,timestamptz,timestamptz,integer,text,timestamptz,timestamptz)'),
  ('public.respond_pending_invitation(uuid,text,uuid)')
), clients(role_name) AS (VALUES ('anon'::name), ('authenticated'::name))
SELECT signature || ' restricted for ' || role_name AS "check",
  COALESCE(NOT has_function_privilege(role_name,to_regprocedure(signature),'EXECUTE')
    AND has_function_privilege('service_role',to_regprocedure(signature),'EXECUTE'),false) AS pass
FROM protected_rpc CROSS JOIN clients
UNION ALL
SELECT role_name || ' cannot insert into ' || relation,
  NOT has_any_column_privilege(role_name,relation,'INSERT')
FROM clients CROSS JOIN (VALUES ('public.trusted_verifiers'),('public.beneficiaries'),('public.assets')) t(relation)
UNION ALL
SELECT role_name || ' cannot update profiles', NOT has_any_column_privilege(role_name,'public.profiles','UPDATE')
FROM clients
UNION ALL
SELECT role_name || ' cannot read ' || relation,
  NOT has_any_column_privilege(role_name,relation,'SELECT')
FROM clients CROSS JOIN (VALUES ('public.assets'),('public.legacy_messages'),
  ('public.estate_feature_records'),
  ('public.beneficiary_estate_summary'),('public.beneficiary_asset_summary'),
  ('public.beneficiary_file_summary'),('public.beneficiary_message_summary')) t(relation)
UNION ALL
SELECT role_name || ' cannot modify ' || relation,
  NOT has_any_column_privilege(role_name,relation,'INSERT')
    AND NOT has_any_column_privilege(role_name,relation,'UPDATE')
    AND NOT has_table_privilege(role_name,relation,'DELETE')
FROM clients CROSS JOIN (VALUES ('public.estate_feature_records')) t(relation)
UNION ALL
SELECT signature || ' uses a restricted search path and role grants', COALESCE((
  SELECT 'search_path=""' = ANY(p.proconfig)
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND has_function_privilege('service_role',p.oid,'EXECUTE')
  FROM pg_proc p WHERE p.oid=to_regprocedure(signature)
),false)
FROM (VALUES ('public.is_platform_admin()'),('public.is_estate_owner(uuid)'),
  ('public.is_accepted_beneficiary(uuid)'),('public.is_accepted_verifier(uuid)')) helpers(signature)
UNION ALL
SELECT signature || ' pins search_path and restricts client execution', COALESCE((
  SELECT 'search_path=""' = ANY(p.proconfig)
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
  FROM pg_proc p WHERE p.oid=to_regprocedure(signature)
),false)
FROM (VALUES ('public.set_updated_at()'),('public.prevent_audit_log_mutation()')) triggers(signature)
UNION ALL
SELECT 'owner constraint validated: ' || expected, EXISTS (
  SELECT 1 FROM pg_constraint WHERE conname=expected AND connamespace='public'::regnamespace AND convalidated
) FROM (VALUES ('assets_estate_owner_fk'),('beneficiaries_estate_owner_fk'),('trusted_verifiers_estate_owner_fk'),('estate_feature_records_estate_owner_fk'),('estate_feature_records_type_check')) t(expected);
