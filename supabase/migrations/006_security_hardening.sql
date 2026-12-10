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
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid estate state' USING ERRCODE='PT400'; END IF;
  IF p_next<>p_status THEN
    UPDATE public.estates SET status=CASE WHEN p_next='overdue' THEN 'checkin_overdue'
      ELSE 'verification_required' END WHERE id=target;
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_checkin FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_checkin TO service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLES FROM anon, authenticated;
GRANT SELECT, INSERT ON public.demo_estates, public.demo_records TO authenticated;
GRANT UPDATE (last_checkin) ON public.demo_estates TO authenticated;
REVOKE SELECT ON public.invitations, public.emergency_cards, public.verification_evidence,
  public.asset_files, public.legacy_messages FROM authenticated;

DROP POLICY "Owners manage their estates" ON public.estates;
-- Existing estate metadata SELECT policy includes the owner.
DROP POLICY "Authenticated users submit misuse reports" ON public.misuse_reports;
DROP POLICY "Accepted beneficiaries submit requests" ON public.access_requests;
DROP POLICY "Verifiers cast non-self vote" ON public.verification_votes;
DROP POLICY "Users read and update own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY "Owners full asset access" ON public.assets;
CREATE POLICY "Owners read assets" ON public.assets FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners full asset_files access" ON public.asset_files;
CREATE POLICY "Owners read asset_files" ON public.asset_files FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage beneficiaries" ON public.beneficiaries;
CREATE POLICY "Owners read beneficiaries" ON public.beneficiaries FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage verifiers" ON public.trusted_verifiers;
CREATE POLICY "Owners read trusted_verifiers" ON public.trusted_verifiers FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage asset permissions" ON public.asset_permissions;
CREATE POLICY "Owners read asset_permissions" ON public.asset_permissions FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage checkin settings" ON public.checkin_settings;
CREATE POLICY "Owners read checkin_settings" ON public.checkin_settings FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage legacy messages" ON public.legacy_messages;
CREATE POLICY "Owners read legacy_messages" ON public.legacy_messages FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage emergency cards" ON public.emergency_cards;
CREATE POLICY "Owners read emergency_cards" ON public.emergency_cards FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
ALTER TABLE public.estates ADD CONSTRAINT estates_id_owner_uniq UNIQUE (id, owner_id);
ALTER TABLE public.assets ADD CONSTRAINT assets_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
ALTER TABLE public.beneficiaries ADD CONSTRAINT beneficiaries_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
ALTER TABLE public.trusted_verifiers ADD CONSTRAINT trusted_verifiers_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
DROP POLICY "Users update own profile" ON public.profiles;

CREATE FUNCTION public.respond_pending_invitation(p_id uuid, p_status text, p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE inv public.invitations%ROWTYPE;
BEGIN
  IF p_status NOT IN ('accepted','declined','expired') THEN RETURN NULL; END IF;
  UPDATE public.invitations SET status=p_status, responded_at=now()
    WHERE id=p_id AND status='pending' AND (expires_at>now() OR p_status='expired')
    RETURNING * INTO inv;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_status='expired' THEN RETURN to_jsonb(inv); END IF;
  IF inv.role_type='beneficiary' THEN
    UPDATE public.beneficiaries SET status=p_status,user_id=p_user,
      accepted_at=CASE WHEN p_status='accepted' THEN now() END
      WHERE id=inv.target_record_id AND estate_id=inv.estate_id AND status='invited'
        AND revoked_at IS NULL AND lower(email)=lower(inv.invitee_email);
  ELSE
    UPDATE public.trusted_verifiers SET status=p_status,user_id=p_user,
      accepted_at=CASE WHEN p_status='accepted' THEN now() END
      WHERE id=inv.target_record_id AND estate_id=inv.estate_id AND status='invited'
        AND revoked_at IS NULL AND lower(email)=lower(inv.invitee_email);
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation target unavailable' USING ERRCODE='PT403'; END IF;
  RETURN to_jsonb(inv);
END $$;
REVOKE ALL ON FUNCTION public.respond_pending_invitation FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_pending_invitation TO service_role;
ALTER TABLE public.profiles
  ADD COLUMN mfa_pending_secret_encrypted text,
  ADD COLUMN mfa_last_used_step bigint;

CREATE OR REPLACE FUNCTION public.cast_verification_vote(
  p_request_id UUID,
  p_verifier_user_id UUID,
  p_decision TEXT,
  p_comment TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_req RECORD;
  v_verifier RECORD;
  v_approve_count INTEGER;
  v_reject_count INTEGER;
  v_active INTEGER;
  v_new_status TEXT;
  v_waiting_ends TIMESTAMPTZ;
BEGIN
  IF p_decision NOT IN ('approve', 'reject', 'request_more_evidence') THEN
    RAISE EXCEPTION 'Invalid verification decision' USING ERRCODE='PT400';
  END IF;

  -- Lock the request row to serialize concurrent verification votes
  SELECT * INTO v_req
  FROM public.access_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found' USING ERRCODE='PT404';
  END IF;

  IF v_req.status IN ('approved', 'cancelled', 'rejected', 'expired', 'revoked', 'access_granted') THEN
    RAISE EXCEPTION 'Access request is already in terminal or released state: %', v_req.status USING ERRCODE='PT409';
  END IF;

  -- Prevent self-approval by a beneficiary who is also registered as a verifier
  IF v_req.requester_user_id = p_verifier_user_id THEN
    RAISE EXCEPTION 'Self-verification is strictly forbidden' USING ERRCODE='PT403';
  END IF;

  SELECT * INTO v_verifier
  FROM public.trusted_verifiers
  WHERE estate_id = v_req.estate_id
    AND user_id = p_verifier_user_id
    AND status = 'accepted' FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User is not an accepted trusted verifier for this estate' USING ERRCODE='PT403';
  END IF;

  -- Unique constraint (access_request_id, verifier_id) prevents duplicate votes
  INSERT INTO public.verification_votes (
    access_request_id, estate_id, verifier_id, verifier_user_id, decision, comment
  ) VALUES (
    p_request_id, v_req.estate_id, v_verifier.id, p_verifier_user_id, p_decision, p_comment
  );

  SELECT COUNT(DISTINCT tv.user_id) FILTER (WHERE v.decision='approve'),
         COUNT(DISTINCT tv.user_id) FILTER (WHERE v.decision='reject')
    INTO v_approve_count, v_reject_count
    FROM public.verification_votes v
    JOIN public.trusted_verifiers tv ON tv.id=v.verifier_id AND tv.user_id=v.verifier_user_id
      AND tv.estate_id=v_req.estate_id AND tv.status='accepted'
    WHERE v.access_request_id=p_request_id AND tv.user_id<>v_req.requester_user_id;
  SELECT COUNT(DISTINCT user_id) INTO v_active FROM public.trusted_verifiers
    WHERE estate_id=v_req.estate_id AND status='accepted' AND user_id<>v_req.requester_user_id;

  IF p_decision = 'request_more_evidence' THEN
    v_new_status := 'additional_evidence_required';
    UPDATE public.access_requests
    SET status = v_new_status
    WHERE id = p_request_id;
  ELSIF v_approve_count >= v_req.required_approvals_snapshot THEN
    v_new_status := 'approved';
    v_waiting_ends := NOW() + make_interval(hours => v_req.waiting_period_hours_snapshot);
    UPDATE public.access_requests
    SET status = v_new_status,
        approved_at = NOW(),
        waiting_period_ends_at = v_waiting_ends
    WHERE id = p_request_id;
  ELSIF v_active - v_reject_count < v_req.required_approvals_snapshot THEN
    v_new_status := 'rejected';
    UPDATE public.access_requests SET status=v_new_status WHERE id=p_request_id;
  ELSE
    v_new_status := 'under_review';
    UPDATE public.access_requests
    SET status = v_new_status
    WHERE id = p_request_id;
  END IF;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'status', v_new_status,
    'approve_count', v_approve_count,
    'reject_count', v_reject_count,
    'required_approvals', v_req.required_approvals_snapshot,
    'waiting_period_ends_at', v_waiting_ends
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_waiting_period_release(
  p_request_id UUID,
  p_grant_duration_days INTEGER DEFAULT 30
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_req RECORD;
  v_beneficiary RECORD;
  v_granted_count INTEGER := 0;
  v_inserted INTEGER;
  v_asset_row RECORD;
BEGIN
  SELECT * INTO v_req
  FROM public.access_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found' USING ERRCODE='PT404';
  END IF;

  IF v_req.status <> 'approved' THEN
    RAISE EXCEPTION 'Request must be in approved state before release (current: %)', v_req.status USING ERRCODE='PT409';
  END IF;

  IF v_req.cancelled_by_owner_at IS NOT NULL THEN
    RAISE EXCEPTION 'Request was cancelled by estate owner' USING ERRCODE='PT409';
  END IF;

  IF v_req.waiting_period_ends_at IS NULL OR v_req.waiting_period_ends_at > NOW() THEN
    RAISE EXCEPTION 'Waiting period has not expired yet' USING ERRCODE='PT409';
  END IF;

  PERFORM 1 FROM public.trusted_verifiers WHERE estate_id=v_req.estate_id FOR SHARE;
  IF (SELECT COUNT(DISTINCT tv.user_id) FROM public.verification_votes v
      JOIN public.trusted_verifiers tv ON tv.id=v.verifier_id AND tv.user_id=v.verifier_user_id
      WHERE v.access_request_id=p_request_id AND tv.estate_id=v_req.estate_id AND tv.status='accepted'
        AND tv.user_id<>v_req.requester_user_id AND v.decision='approve') < v_req.required_approvals_snapshot
  THEN RAISE EXCEPTION 'Active quorum required' USING ERRCODE='PT409'; END IF;

  SELECT * INTO v_beneficiary
  FROM public.beneficiaries
  WHERE id = v_req.beneficiary_id AND status = 'accepted' AND estate_id=v_req.estate_id
    AND user_id=v_req.requester_user_id FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Beneficiary is no longer active' USING ERRCODE='PT403';
  END IF;

  FOR v_asset_row IN
    SELECT ra.asset_id, ap.permission_level
    FROM public.request_assets ra
    JOIN public.asset_permissions ap
      ON ap.asset_id = ra.asset_id
     AND ap.beneficiary_id = v_req.beneficiary_id
     AND ap.revoked_at IS NULL
    WHERE ra.access_request_id = p_request_id
  LOOP
    INSERT INTO public.access_grants (
      access_request_id, estate_id, beneficiary_id, asset_id, permission_level,
      status, granted_at, expires_at
    ) VALUES (
      p_request_id, v_req.estate_id, v_req.beneficiary_id, v_asset_row.asset_id,
      v_asset_row.permission_level, 'active', NOW(),
      NOW() + make_interval(days => p_grant_duration_days)
    )
    ON CONFLICT (access_request_id, beneficiary_id, asset_id) DO NOTHING;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    v_granted_count := v_granted_count + v_inserted;
  END LOOP;

  IF v_granted_count = 0 THEN
    RAISE EXCEPTION 'No authorized assets remain assigned to this beneficiary' USING ERRCODE='PT403';
  END IF;

  UPDATE public.access_requests
  SET status = 'access_granted',
      access_granted_at = NOW()
  WHERE id = p_request_id;

  UPDATE public.estates
  SET status = 'access_released'
  WHERE id = v_req.estate_id;

  UPDATE public.legacy_messages
  SET status = 'released'
  WHERE estate_id = v_req.estate_id
    AND beneficiary_id = v_req.beneficiary_id
    AND status = 'sealed'
    AND (release_condition='upon_emergency_grant' OR v_req.reason IN ('deceased','incapacitated'));

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'status', 'access_granted',
    'granted_asset_count', v_granted_count
  );
END;
$$;

CREATE FUNCTION public.cancel_access_request(p_request_id uuid,p_owner_id uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_req public.access_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM public.access_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access request not found' USING ERRCODE='PT404'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.estates WHERE id=v_req.estate_id AND owner_id=p_owner_id)
    THEN RAISE EXCEPTION 'Forbidden: estate owner permissions required' USING ERRCODE='PT403'; END IF;
  IF v_req.status IN ('cancelled','rejected','access_granted','expired','revoked')
    THEN RAISE EXCEPTION 'Cannot cancel request in current state' USING ERRCODE='PT409'; END IF;
  UPDATE public.access_requests SET status='cancelled', cancelled_by_owner_at=now(),
    cancellation_reason=p_reason WHERE id=p_request_id RETURNING * INTO v_req;
  UPDATE public.access_grants SET status='revoked', revoked_at=now(), revoked_by=p_owner_id
    WHERE access_request_id=p_request_id AND status='active';
  RETURN to_jsonb(v_req);
END $$;

REVOKE EXECUTE ON FUNCTION public.cancel_access_request(uuid,uuid,text),
  public.cast_verification_vote(uuid,uuid,text,text), public.finalize_waiting_period_release(uuid,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_access_request(uuid,uuid,text),
  public.cast_verification_vote(uuid,uuid,text,text), public.finalize_waiting_period_release(uuid,integer)
  TO service_role;

CREATE TABLE public.rate_limits (key text PRIMARY KEY, window_start timestamptz NOT NULL, count integer NOT NULL);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.rate_limits TO service_role;
CREATE FUNCTION public.check_rate_limit(p_key text, p_max integer, p_window_seconds integer)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE started timestamptz; hits integer; duration interval := make_interval(secs=>p_window_seconds);
BEGIN
  INSERT INTO public.rate_limits AS r (key,window_start,count) VALUES (p_key,now(),1)
  ON CONFLICT(key) DO UPDATE SET
    window_start=CASE WHEN r.window_start<=now()-duration THEN now() ELSE r.window_start END,
    count=CASE WHEN r.window_start<=now()-duration THEN 1 ELSE r.count+1 END
  RETURNING r.window_start,r.count INTO started,hits;
  allowed := hits<=p_max;
  retry_after_seconds := CASE WHEN allowed THEN 0 ELSE greatest(1,ceil(extract(epoch FROM started+duration-now()))::int) END;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.check_rate_limit FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit TO service_role;

CREATE FUNCTION public.submit_access_request(p_request jsonb, p_assets uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE r public.access_requests%ROWTYPE;
BEGIN
  r := jsonb_populate_record(NULL::public.access_requests,p_request);
  PERFORM 1 FROM public.beneficiaries WHERE id=r.beneficiary_id AND estate_id=r.estate_id
    AND user_id=r.requester_user_id AND status='accepted' FOR UPDATE;
  IF NOT FOUND OR coalesce(cardinality(p_assets),0)=0 THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='PT400'; END IF;
  IF EXISTS (SELECT 1 FROM public.access_requests ar JOIN public.request_assets ra ON ar.id=ra.access_request_id
    WHERE ar.beneficiary_id=r.beneficiary_id AND ar.estate_id=r.estate_id AND ra.asset_id=ANY(p_assets)
      AND ar.status IN ('submitted','awaiting_verification','under_review','additional_evidence_required','approved'))
  THEN RAISE EXCEPTION 'Already open' USING ERRCODE='23505'; END IF;
  INSERT INTO public.access_requests(estate_id,beneficiary_id,requester_user_id,reason,explanation,status,
    required_approvals_snapshot,waiting_period_hours_snapshot,submitted_at)
    VALUES(r.estate_id,r.beneficiary_id,r.requester_user_id,r.reason,r.explanation,'awaiting_verification',
      r.required_approvals_snapshot,r.waiting_period_hours_snapshot,now()) RETURNING * INTO r;
  INSERT INTO public.request_assets(access_request_id,asset_id) SELECT r.id,unnest(p_assets);
  RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.submit_access_request FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_access_request TO service_role;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_type_check,
  DROP CONSTRAINT notifications_delivery_channel_check,
  ADD COLUMN delivery_error text,
  ADD COLUMN retry_count integer NOT NULL DEFAULT 0,
  ADD COLUMN last_retry_at timestamptz,
  ADD CONSTRAINT notifications_delivery_channel_check CHECK (delivery_channel IN ('in_app','email_provider','dev_simulator','email_failed')),
  ADD CONSTRAINT notifications_type_check CHECK (type IN ('upcoming_checkin','missed_checkin','beneficiary_invitation',
    'verifier_invitation','emergency_access_request','verification_approval','verification_rejection','access_granted',
    'permission_changed','suspicious_activity','email_verification','password_reset'));
UPDATE public.notifications SET action_url=NULL,email_preview='[link redacted]'
  WHERE action_url LIKE '%token=%' OR email_preview LIKE '%token=%';
CREATE FUNCTION public.claim_failed_notifications(p_before timestamptz,p_now timestamptz)
RETURNS SETOF public.notifications LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  UPDATE public.notifications SET retry_count=retry_count+1,last_retry_at=p_now
  WHERE id IN (SELECT id FROM public.notifications WHERE delivery_channel='email_failed' AND retry_count<5
    AND (last_retry_at IS NULL OR last_retry_at<p_before)
    AND type IN ('missed_checkin','emergency_access_request','verification_approval','verification_rejection')
    ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED)
  RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_failed_notifications FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_failed_notifications TO service_role;
CREATE TRIGGER trg_audit_logs_immutable_truncate BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_audit_log_mutation();
COMMIT;

-- Private asset metadata is served through authorized server routes.
ALTER TABLE public.assets ADD COLUMN metadata_encrypted boolean NOT NULL DEFAULT false;
REVOKE SELECT ON public.assets FROM authenticated;
DROP POLICY "Beneficiaries read only assigned or granted assets" ON public.assets;
ALTER POLICY "Beneficiaries read released legacy messages" ON public.legacy_messages
  USING (status = 'released' AND EXISTS (SELECT 1 FROM public.beneficiaries b
    WHERE b.id = legacy_messages.beneficiary_id AND b.estate_id = legacy_messages.estate_id
      AND b.user_id = auth.uid() AND b.status = 'accepted'));
ALTER FUNCTION public.is_platform_admin() SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;
ALTER FUNCTION public.is_estate_owner(uuid) SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.is_estate_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_estate_owner(uuid) TO authenticated, service_role;
ALTER FUNCTION public.is_accepted_beneficiary(uuid) SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.is_accepted_beneficiary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_accepted_beneficiary(uuid) TO authenticated, service_role;
ALTER FUNCTION public.is_accepted_verifier(uuid) SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.is_accepted_verifier(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_accepted_verifier(uuid) TO authenticated, service_role;

CREATE FUNCTION public.reserve_storage(estate uuid, bytes bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  UPDATE public.estates SET storage_used_bytes=storage_used_bytes+bytes WHERE id=estate
    AND bytes>0 AND storage_used_bytes+bytes<=storage_quota_bytes;
  RETURN FOUND;
END $$;
CREATE FUNCTION public.release_storage(estate uuid, bytes bigint) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  UPDATE public.estates SET storage_used_bytes=greatest(0,storage_used_bytes-bytes) WHERE id=estate AND bytes>0;
$$;
REVOKE ALL ON FUNCTION public.reserve_storage(uuid,bigint), public.release_storage(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_storage(uuid,bigint), public.release_storage(uuid,bigint) TO service_role;
CREATE FUNCTION public.guard_evidence_insert() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.access_requests WHERE id=NEW.access_request_id AND estate_id=NEW.estate_id
    AND status IN ('submitted','awaiting_verification','under_review','additional_evidence_required','approved') FOR UPDATE;
  IF NOT FOUND OR (SELECT count(*) FROM public.verification_evidence WHERE access_request_id=NEW.access_request_id)>=10 THEN
    RAISE EXCEPTION 'Evidence upload limit reached or request closed' USING ERRCODE='PT409';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER evidence_insert_guard BEFORE INSERT ON public.verification_evidence FOR EACH ROW EXECUTE FUNCTION public.guard_evidence_insert();
CREATE FUNCTION public.release_deleted_storage() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF TG_TABLE_NAME='legacy_messages' THEN PERFORM public.release_storage(OLD.estate_id,OLD.attachment_size_bytes);
  ELSE PERFORM public.release_storage(OLD.estate_id,OLD.file_size_bytes); END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.guard_evidence_insert(), public.release_deleted_storage() FROM PUBLIC, anon, authenticated;
UPDATE public.estates SET storage_used_bytes=(SELECT COALESCE(SUM(file_size_bytes),0) FROM public.asset_files WHERE estate_id=estates.id)+(SELECT COALESCE(SUM(file_size_bytes),0) FROM public.verification_evidence WHERE estate_id=estates.id)+(SELECT COALESCE(SUM(attachment_size_bytes),0) FROM public.legacy_messages WHERE estate_id=estates.id);
CREATE TRIGGER release_asset_files_bytes AFTER DELETE ON public.asset_files FOR EACH ROW EXECUTE FUNCTION public.release_deleted_storage();
CREATE TRIGGER release_verification_evidence_bytes AFTER DELETE ON public.verification_evidence FOR EACH ROW EXECUTE FUNCTION public.release_deleted_storage();
CREATE TRIGGER release_legacy_messages_bytes AFTER DELETE ON public.legacy_messages FOR EACH ROW EXECUTE FUNCTION public.release_deleted_storage();

CREATE FUNCTION public.save_checkin_configuration(config jsonb) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  INSERT INTO public.checkin_settings AS current_settings
    (estate_id, owner_id, interval_days, interval_preset, grace_period_days, required_verifier_approvals,
     waiting_period_hours, next_checkin_due_at, status)
  VALUES ((config->>'estate_id')::uuid,(config->>'owner_id')::uuid,(config->>'interval_days')::integer,
    config->>'interval_preset',(config->>'grace_period_days')::integer,(config->>'required_verifier_approvals')::integer,
    (config->>'waiting_period_hours')::integer,now()+make_interval(days => (config->>'interval_days')::integer),
    coalesce(config->>'status','active'))
  ON CONFLICT (estate_id) DO UPDATE SET
    interval_days=excluded.interval_days,
        interval_preset=excluded.interval_preset,
        grace_period_days=excluded.grace_period_days,
        required_verifier_approvals=excluded.required_verifier_approvals,
        waiting_period_hours=excluded.waiting_period_hours,
    status=CASE WHEN current_settings.status IN ('active','paused') THEN coalesce(config->>'status',current_settings.status)
      ELSE current_settings.status END
  RETURNING to_jsonb(current_settings);
$$;
REVOKE ALL ON FUNCTION public.save_checkin_configuration(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_checkin_configuration(jsonb) TO service_role;

ALTER TABLE public.estates ADD COLUMN is_primary boolean NOT NULL DEFAULT false;
UPDATE public.estates SET is_primary=true WHERE id IN
  (SELECT DISTINCT ON (owner_id) id FROM public.estates ORDER BY owner_id,created_at,id);
CREATE UNIQUE INDEX estates_one_primary ON public.estates(owner_id) WHERE is_primary;

CREATE VIEW public.beneficiary_estate_summary WITH (security_invoker=true) AS
SELECT b.user_id,b.id AS beneficiary_id,b.status AS membership_status,b.relationship,
  e.id AS estate_id,e.name AS estate_name,e.status AS estate_status,p.full_name AS owner_name
FROM public.beneficiaries b JOIN public.estates e ON e.id=b.estate_id JOIN public.profiles p ON p.id=e.owner_id;
REVOKE ALL ON public.beneficiary_estate_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beneficiary_estate_summary TO service_role;
CREATE VIEW public.beneficiary_asset_summary WITH (security_invoker=true) AS
SELECT b.user_id,b.id AS beneficiary_id,ap.id AS permission_id,a.id AS asset_id,a.estate_id,a.name,a.category,
  a.access_conditions,ap.permission_level,a.metadata_encrypted,g.expires_at,
  CASE WHEN g.expires_at IS NOT NULL THEN a.description END AS description,
  CASE WHEN g.expires_at IS NOT NULL THEN a.masked_reference END AS masked_reference,
  CASE WHEN g.expires_at IS NOT NULL THEN a.institution_name END AS institution_name
FROM public.beneficiaries b JOIN public.asset_permissions ap ON ap.beneficiary_id=b.id AND ap.estate_id=b.estate_id
JOIN public.assets a ON a.id=ap.asset_id AND a.estate_id=b.estate_id
LEFT JOIN (SELECT beneficiary_id,asset_id,estate_id,max(expires_at) AS expires_at FROM public.access_grants 
  WHERE status='active' AND revoked_at IS NULL AND expires_at>now() GROUP BY beneficiary_id,asset_id,estate_id) g
  ON g.beneficiary_id=b.id AND g.asset_id=a.id AND g.estate_id=b.estate_id
WHERE b.status='accepted' AND b.revoked_at IS NULL AND ap.revoked_at IS NULL;
REVOKE ALL ON public.beneficiary_asset_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beneficiary_asset_summary TO service_role;
CREATE VIEW public.beneficiary_file_summary WITH (security_invoker=true) AS
SELECT a.user_id,a.beneficiary_id,f.asset_id,f.id,f.sanitized_filename,f.mime_type,f.file_size_bytes,f.preview_safe
FROM public.beneficiary_asset_summary a JOIN public.asset_files f ON f.asset_id=a.asset_id AND f.estate_id=a.estate_id
WHERE a.expires_at IS NOT NULL;
REVOKE ALL ON public.beneficiary_file_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beneficiary_file_summary TO service_role;
CREATE VIEW public.beneficiary_message_summary WITH (security_invoker=true) AS
SELECT b.user_id,b.id AS beneficiary_id,m.id,m.title,m.attachment_filename,m.created_at
FROM public.beneficiaries b JOIN public.legacy_messages m ON m.beneficiary_id=b.id AND m.estate_id=b.estate_id
WHERE b.status='accepted' AND b.revoked_at IS NULL AND m.status='released';
REVOKE ALL ON public.beneficiary_message_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beneficiary_message_summary TO service_role;

CREATE FUNCTION public.provision_registration(p_user uuid,p_email text,p_name text,p_estate text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE new_estate uuid;
BEGIN
  INSERT INTO public.profiles(id,email,full_name,preferred_name,email_verified)
    VALUES(p_user,lower(p_email),p_name,split_part(p_name,' ',1),false);
  INSERT INTO public.estates(owner_id,name,description,is_primary)
    VALUES(p_user,p_estate,'Primary personal and family legacy vault.',true) RETURNING id INTO new_estate;
  INSERT INTO public.checkin_settings(estate_id,owner_id,next_checkin_due_at,last_checkin_at)
    VALUES(new_estate,p_user,now()+interval '30 days',now());
  RETURN new_estate;
END $$;
REVOKE ALL ON FUNCTION public.provision_registration(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_registration(uuid,text,text,text) TO service_role;
