BEGIN;
ALTER TABLE public.checkin_settings ADD COLUMN last_reminder_at timestamptz;
CREATE FUNCTION public.claim_checkin(p_id uuid, p_status text, p_version timestamptz,
  p_due timestamptz, p_count integer, p_next text, p_grace timestamptz, p_last timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target uuid;
BEGIN
  IF NOT ((p_status = 'active' AND p_next IN ('active','overdue')) OR
          (p_status = 'overdue' AND p_next IN ('overdue','verification_triggered'))) THEN
    RETURN false;
  END IF;
  UPDATE public.checkin_settings c SET status=p_next, grace_expires_at=p_grace,
    reminder_sent_count=p_count + CASE WHEN p_status=p_next THEN 1 ELSE 0 END,
    last_reminder_at=p_last
    WHERE id=p_id AND status=p_status AND updated_at=p_version AND next_checkin_due_at=p_due
      AND reminder_sent_count=p_count
    RETURNING estate_id INTO target;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.estates e JOIN public.checkin_settings c
    ON e.id=c.estate_id AND e.owner_id=c.owner_id
    WHERE e.id=target AND e.status IN ('active','checkin_overdue') FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid estate state'; END IF;
  IF p_next<>p_status THEN
    UPDATE public.estates SET status=CASE WHEN p_next='overdue' THEN 'checkin_overdue'
      ELSE 'verification_required' END WHERE id=target;
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_checkin FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_checkin TO service_role;
COMMIT;
