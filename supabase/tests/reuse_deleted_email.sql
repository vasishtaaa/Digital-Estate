-- Run as migration owner. All synthetic records are rolled back.
BEGIN;
DO $test$
DECLARE
  old_id uuid := gen_random_uuid();
  new_id uuid := gen_random_uuid();
  addr text := new_id::text || '@example.invalid';
  vault uuid;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(new_id,addr),(old_id,'other-' || addr);
  INSERT INTO public.profiles(id,email,full_name,email_verified) VALUES(old_id,addr,'Previous',true);
  INSERT INTO public.estates(owner_id,name,is_primary) VALUES(old_id,'Original',true);
  BEGIN
    PERFORM public.provision_registration(new_id,addr,'New','Fresh');
    RAISE EXCEPTION 'Live profile replaced';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  UPDATE auth.users SET deleted_at=now() WHERE id=old_id;
  BEGIN
    PERFORM public.provision_registration(old_id,addr,'Wrong','Wrong');
    RAISE EXCEPTION 'Invalid identity accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  vault := public.provision_registration(new_id,upper(addr),'New','Fresh');
  IF NOT EXISTS (SELECT 1 FROM public.profiles p JOIN public.estates e ON e.owner_id=p.id
    WHERE p.id=old_id AND p.account_status='locked' AND NOT p.email_verified
      AND p.email='deleted:' || old_id::text AND e.name='Original')
    OR NOT EXISTS (SELECT 1 FROM public.profiles p JOIN public.estates e ON e.owner_id=p.id
      JOIN public.checkin_settings c ON c.estate_id=e.id
      WHERE p.id=new_id AND p.email=addr AND NOT p.email_verified
        AND p.platform_role='user' AND e.id=vault AND c.owner_id=new_id)
    THEN RAISE EXCEPTION 'Vault isolation failed';
  END IF;
END $test$;
ROLLBACK;
