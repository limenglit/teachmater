CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit int;
  v_today date := (now() AT TIME ZONE 'utc')::date;
  v_cn_today date := (now() AT TIME ZONE 'Asia/Shanghai')::date;
  v_count int;
  v_used int;
BEGIN
  IF public.has_role(p_user_id, 'admin') THEN RETURN true; END IF;

  SELECT daily_limit INTO v_limit FROM public.user_ai_limits WHERE user_id = p_user_id;
  IF v_limit IS NULL THEN
    SELECT COALESCE((config->'registered'->>'ai_daily_limit')::int, -1)
      INTO v_limit FROM public.system_config LIMIT 1;
  END IF;
  IF v_limit IS NULL THEN v_limit := -1; END IF;
  IF v_limit < 0 THEN RETURN true; END IF;

  -- 1) daily free allowance
  INSERT INTO public.ai_usage_log (user_id, used_on, count)
    VALUES (p_user_id, v_today, 1)
    ON CONFLICT (user_id, used_on)
      DO UPDATE SET count = ai_usage_log.count + 1, updated_at = now()
    RETURNING count INTO v_count;
  IF v_count <= v_limit THEN RETURN true; END IF;

  UPDATE public.ai_usage_log SET count = count - 1, updated_at = now()
    WHERE user_id = p_user_id AND used_on = v_today;

  -- 2) total-count credits (purchased or admin-granted); NULL expiry = never expires
  UPDATE public.user_ai_credits
     SET credits_balance = credits_balance - 1, updated_at = now()
   WHERE user_id = p_user_id
     AND credits_balance > 0
     AND (expires_at IS NULL OR expires_at >= v_cn_today);
  GET DIAGNOSTICS v_used = ROW_COUNT;
  RETURN v_used > 0;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_ai_credits()
 RETURNS TABLE(balance integer, expires_at date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
  RETURN QUERY
    SELECT
      CASE WHEN c.expires_at IS NOT NULL AND c.expires_at < v_today THEN 0
           ELSE c.credits_balance END AS balance,
      c.expires_at
    FROM public.user_ai_credits c
    WHERE c.user_id = auth.uid();
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_ai_credits(p_user_ids uuid[], p_credits integer, p_expires_at date DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin role required';
  END IF;
  IF p_credits IS NULL OR p_credits < 0 THEN
    RAISE EXCEPTION 'Credits must be >= 0';
  END IF;
  INSERT INTO public.user_ai_credits (user_id, credits_balance, expires_at, updated_at)
  SELECT unnest(p_user_ids), p_credits, p_expires_at, now()
  ON CONFLICT (user_id) DO UPDATE SET
    credits_balance = EXCLUDED.credits_balance,
    expires_at = EXCLUDED.expires_at,
    updated_at = now();
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_user_ai_credits()
 RETURNS TABLE(user_id uuid, balance integer, expires_at date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin role required';
  END IF;
  RETURN QUERY SELECT c.user_id, c.credits_balance, c.expires_at FROM public.user_ai_credits c;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_set_ai_credits(uuid[], integer, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_ai_credits(uuid[], integer, date) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.admin_get_user_ai_credits() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_user_ai_credits() TO authenticated, service_role;