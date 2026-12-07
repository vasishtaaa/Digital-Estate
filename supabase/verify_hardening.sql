-- Run as the migration owner on staging. Every row must pass.
WITH protected_rpc(signature) AS (VALUES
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
SELECT 'owner constraint validated: ' || expected, EXISTS (
  SELECT 1 FROM pg_constraint WHERE conname=expected AND connamespace='public'::regnamespace AND convalidated
) FROM (VALUES ('assets_estate_owner_fk'),('beneficiaries_estate_owner_fk'),('trusted_verifiers_estate_owner_fk')) t(expected);
