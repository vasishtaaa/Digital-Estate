-- ==============================================================================
-- DigitalEstate PostgreSQL Migration 003
-- Transactional Multi-Person Verification Engine RPC
-- Prevents race conditions, duplicate votes, self-approval, and premature grants
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.cast_verification_vote(
  p_request_id UUID,
  p_verifier_user_id UUID,
  p_decision TEXT,
  p_comment TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_req RECORD;
  v_verifier RECORD;
  v_approve_count INTEGER;
  v_reject_count INTEGER;
  v_new_status TEXT;
  v_waiting_ends TIMESTAMPTZ;
BEGIN
  IF p_decision NOT IN ('approve', 'reject', 'request_more_evidence') THEN
    RAISE EXCEPTION 'Invalid verification decision';
  END IF;

  -- Lock the request row to serialize concurrent verification votes
  SELECT * INTO v_req
  FROM public.access_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found';
  END IF;

  IF v_req.status IN ('cancelled', 'rejected', 'expired', 'revoked', 'access_granted') THEN
    RAISE EXCEPTION 'Access request is already in terminal or released state: %', v_req.status;
  END IF;

  -- Prevent self-approval by a beneficiary who is also registered as a verifier
  IF v_req.requester_user_id = p_verifier_user_id THEN
    RAISE EXCEPTION 'Self-verification is strictly forbidden';
  END IF;

  SELECT * INTO v_verifier
  FROM public.trusted_verifiers
  WHERE estate_id = v_req.estate_id
    AND user_id = p_verifier_user_id
    AND status = 'accepted';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User is not an accepted trusted verifier for this estate';
  END IF;

  -- Unique constraint (access_request_id, verifier_id) prevents duplicate votes
  INSERT INTO public.verification_votes (
    access_request_id, estate_id, verifier_id, verifier_user_id, decision, comment
  ) VALUES (
    p_request_id, v_req.estate_id, v_verifier.id, p_verifier_user_id, p_decision, p_comment
  );

  SELECT
    COUNT(*) FILTER (WHERE decision = 'approve'),
    COUNT(*) FILTER (WHERE decision = 'reject')
  INTO v_approve_count, v_reject_count
  FROM public.verification_votes
  WHERE access_request_id = p_request_id;

  IF p_decision = 'reject' THEN
    v_new_status := 'rejected';
    UPDATE public.access_requests
    SET status = v_new_status
    WHERE id = p_request_id;
  ELSIF p_decision = 'request_more_evidence' THEN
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
SECURITY DEFINER
AS $$
DECLARE
  v_req RECORD;
  v_beneficiary RECORD;
  v_granted_count INTEGER := 0;
  v_asset_row RECORD;
BEGIN
  SELECT * INTO v_req
  FROM public.access_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found';
  END IF;

  IF v_req.status <> 'approved' THEN
    RAISE EXCEPTION 'Request must be in approved state before release (current: %)', v_req.status;
  END IF;

  IF v_req.cancelled_by_owner_at IS NOT NULL THEN
    RAISE EXCEPTION 'Request was cancelled by estate owner';
  END IF;

  IF v_req.waiting_period_ends_at IS NOT NULL AND v_req.waiting_period_ends_at > NOW() THEN
    RAISE EXCEPTION 'Waiting period has not expired yet';
  END IF;

  SELECT * INTO v_beneficiary
  FROM public.beneficiaries
  WHERE id = v_req.beneficiary_id AND status = 'accepted';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Beneficiary is no longer active';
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

    v_granted_count := v_granted_count + 1;
  END LOOP;

  IF v_granted_count = 0 THEN
    RAISE EXCEPTION 'No authorized assets remain assigned to this beneficiary';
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
    AND status = 'sealed';

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'status', 'access_granted',
    'granted_asset_count', v_granted_count
  );
END;
$$;
