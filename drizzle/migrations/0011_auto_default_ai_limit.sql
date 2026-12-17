CREATE OR REPLACE FUNCTION public.ensure_default_ai_limit(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.user_ai_limits (user_id, daily_limit)
  VALUES (p_user_id, 3)
  ON CONFLICT (user_id) DO NOTHING;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.ensure_default_ai_limit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_default_ai_limit(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, nickname, status)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nickname', ''),
    CASE WHEN NEW.email = 'icelm@sina.com' THEN 'approved' ELSE 'pending' END
  );
  IF NEW.email = 'icelm@sina.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
  END IF;
  -- 注册即自动配置每日 3 次 AI 算力；失败时不阻断注册，由 system_config 的全局默认兜底
  BEGIN
    PERFORM public.ensure_default_ai_limit(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'ensure_default_ai_limit failed for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin role required';
  END IF;
  UPDATE public.profiles SET status = 'approved' WHERE user_id = p_user_id;
  IF FOUND THEN
    PERFORM public.ensure_default_ai_limit(p_user_id);
  END IF;
END;
$function$;

DROP FUNCTION public.admin_get_users_with_limits();
CREATE FUNCTION public.admin_get_users_with_limits()
RETURNS TABLE(user_id uuid, email text, nickname text, status text, daily_limit integer, is_auto boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin role required';
  END IF;

  RETURN QUERY
    SELECT p.user_id, u.email::text, p.nickname, p.status, al.daily_limit,
           (al.user_id IS NULL OR al.updated_by IS NULL) AS is_auto
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.user_id
    LEFT JOIN public.user_ai_limits al ON al.user_id = p.user_id
    WHERE p.status = 'approved'
    ORDER BY p.created_at DESC;
END;
$function$;
GRANT EXECUTE ON FUNCTION public.admin_get_users_with_limits() TO anon, authenticated, service_role;

-- 存量补齐：还没有个人额度的注册用户补上每日 3 次
SELECT public.ensure_default_ai_limit(p.user_id)
FROM public.profiles p
WHERE NOT EXISTS (SELECT 1 FROM public.user_ai_limits l WHERE l.user_id = p.user_id);