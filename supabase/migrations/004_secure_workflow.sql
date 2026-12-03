BEGIN;
REVOKE EXECUTE ON FUNCTION public.cast_verification_vote(uuid, uuid, text, text),
  public.finalize_waiting_period_release(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_verification_vote(uuid, uuid, text, text),
  public.finalize_waiting_period_release(uuid, integer) TO service_role;
-- Votes and workflow state are written through the authenticated backend.
REVOKE INSERT, UPDATE, DELETE ON public.verification_votes, public.access_requests
  FROM PUBLIC, anon, authenticated;
COMMIT;
