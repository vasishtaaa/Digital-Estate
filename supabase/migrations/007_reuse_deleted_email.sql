BEGIN;

-- Only the service role can call this function. The definer reads auth.users
-- without granting the application direct access to the Auth schema.
CREATE OR REPLACE FUNCTION public.provision_registration(p_user uuid,p_email text,p_name text,p_estate text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE new_estate uuid;
BEGIN
  PERFORM 1 FROM auth.users
    WHERE id=p_user AND deleted_at IS NULL AND lower(email)=lower(p_email)
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration identity mismatch' USING ERRCODE='22023';
  END IF;

  -- Keep all prior records on the old UUID. A non-email placeholder cannot
  -- receive mail or collide with a valid signup. Never retire a live identity.
  UPDATE public.profiles AS p
    SET email='deleted:' || p.id::text, email_verified=false, account_status='locked'
    WHERE p.email=lower(p_email) AND p.id<>p_user
      AND p.platform_role='user' AND NOT p.is_demo_account
      AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=p.id AND u.deleted_at IS NULL);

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

COMMIT;
