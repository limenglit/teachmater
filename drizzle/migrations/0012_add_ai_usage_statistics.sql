CREATE TABLE public.ai_usage_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  used_on date NOT NULL,
  scene text NOT NULL,
  quota_source text NOT NULL CHECK (quota_source IN ('daily', 'credits', 'unlimited')),
  count integer NOT NULL CHECK (count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, used_on, scene, quota_source)
);

CREATE INDEX ai_usage_daily_date_user_scene_idx
  ON public.ai_usage_daily (used_on DESC, user_id, scene);
CREATE INDEX ai_usage_daily_user_date_idx
  ON public.ai_usage_daily (user_id, used_on DESC);

GRANT ALL ON public.ai_usage_daily TO service_role;
ALTER TABLE public.ai_usage_daily ENABLE ROW LEVEL SECURITY;

-- Preserve the existing daily totals without inventing individual call timestamps or scenes.
INSERT INTO public.ai_usage_daily (user_id, used_on, scene, quota_source, count, updated_at)
SELECT user_id, used_on, 'history', 'daily', count, updated_at
FROM public.ai_usage_log
WHERE count > 0
ON CONFLICT (user_id, used_on, scene, quota_source) DO NOTHING;

CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_user_id uuid, p_scene text)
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
  v_scene text := left(COALESCE(NULLIF(btrim(p_scene), ''), 'other'), 64);
BEGIN
  IF public.has_role(p_user_id, 'admin') THEN
    INSERT INTO public.ai_usage_daily (user_id, used_on, scene, quota_source, count)
    VALUES (p_user_id, v_today, v_scene, 'unlimited', 1)
    ON CONFLICT (user_id, used_on, scene, quota_source)
    DO UPDATE SET count = ai_usage_daily.count + 1, updated_at = now();
    RETURN true;
  END IF;

  SELECT daily_limit INTO v_limit FROM public.user_ai_limits WHERE user_id = p_user_id;
  IF v_limit IS NULL THEN
    SELECT COALESCE((config->'registered'->>'ai_daily_limit')::int, -1)
      INTO v_limit FROM public.system_config LIMIT 1;
  END IF;
  IF v_limit IS NULL THEN v_limit := -1; END IF;
  IF v_limit < 0 THEN
    INSERT INTO public.ai_usage_daily (user_id, used_on, scene, quota_source, count)
    VALUES (p_user_id, v_today, v_scene, 'unlimited', 1)
    ON CONFLICT (user_id, used_on, scene, quota_source)
    DO UPDATE SET count = ai_usage_daily.count + 1, updated_at = now();
    RETURN true;
  END IF;

  -- 1) Daily free allowance. Keep the original aggregate for compatibility.
  INSERT INTO public.ai_usage_log (user_id, used_on, count)
    VALUES (p_user_id, v_today, 1)
    ON CONFLICT (user_id, used_on)
      DO UPDATE SET count = ai_usage_log.count + 1, updated_at = now()
    RETURNING count INTO v_count;
  IF v_count <= v_limit THEN
    INSERT INTO public.ai_usage_daily (user_id, used_on, scene, quota_source, count)
    VALUES (p_user_id, v_today, v_scene, 'daily', 1)
    ON CONFLICT (user_id, used_on, scene, quota_source)
    DO UPDATE SET count = ai_usage_daily.count + 1, updated_at = now();
    RETURN true;
  END IF;

  UPDATE public.ai_usage_log SET count = count - 1, updated_at = now()
    WHERE user_id = p_user_id AND used_on = v_today;

  -- 2) Total-count credits; rejected calls are not recorded as consumption.
  UPDATE public.user_ai_credits
     SET credits_balance = credits_balance - 1, updated_at = now()
   WHERE user_id = p_user_id
     AND credits_balance > 0
     AND (expires_at IS NULL OR expires_at >= v_cn_today);
  GET DIAGNOSTICS v_used = ROW_COUNT;
  IF v_used > 0 THEN
    INSERT INTO public.ai_usage_daily (user_id, used_on, scene, quota_source, count)
    VALUES (p_user_id, v_today, v_scene, 'credits', 1)
    ON CONFLICT (user_id, used_on, scene, quota_source)
    DO UPDATE SET count = ai_usage_daily.count + 1, updated_at = now();
    RETURN true;
  END IF;
  RETURN false;
END;
$function$;

-- Existing deployed callers remain valid and appear as unclassified new usage until updated.
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.consume_ai_quota(p_user_id, 'other');
$function$;

REVOKE EXECUTE ON FUNCTION public.consume_ai_quota(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_get_ai_usage_stats(
  p_start_date date,
  p_end_date date,
  p_search text DEFAULT '',
  p_scene text DEFAULT '',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_search text := lower(btrim(COALESCE(p_search, '')));
  v_scene text := NULLIF(btrim(COALESCE(p_scene, '')), '');
  v_page integer := GREATEST(COALESCE(p_page, 1), 1);
  v_page_size integer := LEAST(GREATEST(COALESCE(p_page_size, 20), 1), 100);
  v_summary jsonb;
  v_rows jsonb;
  v_total_rows integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin role required';
  END IF;
  IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
    RAISE EXCEPTION 'Invalid date range';
  END IF;
  IF p_end_date - p_start_date > 366 THEN
    RAISE EXCEPTION 'Date range cannot exceed 367 days';
  END IF;

  WITH filtered AS (
    SELECT d.*
    FROM public.ai_usage_daily d
    JOIN auth.users u ON u.id = d.user_id
    LEFT JOIN public.profiles p ON p.user_id = d.user_id
    WHERE d.used_on BETWEEN p_start_date AND p_end_date
      AND (v_scene IS NULL OR d.scene = v_scene)
      AND (
        v_search = ''
        OR lower(u.email) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.nickname, '')) LIKE '%' || v_search || '%'
      )
  )
  SELECT jsonb_build_object(
    'total_uses', COALESCE(sum(count), 0),
    'active_users', count(DISTINCT user_id),
    'daily_uses', COALESCE(sum(count) FILTER (WHERE quota_source = 'daily'), 0),
    'credit_uses', COALESCE(sum(count) FILTER (WHERE quota_source = 'credits'), 0),
    'unlimited_uses', COALESCE(sum(count) FILTER (WHERE quota_source = 'unlimited'), 0)
  ) INTO v_summary
  FROM filtered;

  WITH filtered AS (
    SELECT d.*
    FROM public.ai_usage_daily d
    JOIN auth.users u ON u.id = d.user_id
    LEFT JOIN public.profiles p ON p.user_id = d.user_id
    WHERE d.used_on BETWEEN p_start_date AND p_end_date
      AND (v_scene IS NULL OR d.scene = v_scene)
      AND (
        v_search = ''
        OR lower(u.email) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.nickname, '')) LIKE '%' || v_search || '%'
      )
  ),
  matched_keys AS (
    SELECT DISTINCT user_id, used_on FROM filtered
  ),
  scene_rows AS (
    SELECT user_id, used_on, scene,
      sum(count)::int AS total_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'daily'), 0)::int AS daily_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'credits'), 0)::int AS credit_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'unlimited'), 0)::int AS unlimited_used
    FROM filtered
    GROUP BY user_id, used_on, scene
  ),
  day_totals AS (
    SELECT d.user_id, d.used_on,
      sum(d.count)::int AS total_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'daily'), 0)::int AS daily_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'credits'), 0)::int AS credit_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'unlimited'), 0)::int AS unlimited_used
    FROM public.ai_usage_daily d
    JOIN matched_keys k ON k.user_id = d.user_id AND k.used_on = d.used_on
    GROUP BY d.user_id, d.used_on
  ),
  result AS (
    SELECT dt.user_id, dt.used_on, u.email::text AS email,
      COALESCE(p.nickname, '') AS nickname, l.daily_limit,
      dt.total_used, dt.daily_used, dt.credit_used, dt.unlimited_used,
      COALESCE(sr.scenes, '[]'::jsonb) AS scenes
    FROM day_totals dt
    JOIN auth.users u ON u.id = dt.user_id
    LEFT JOIN public.profiles p ON p.user_id = dt.user_id
    LEFT JOIN public.user_ai_limits l ON l.user_id = dt.user_id
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'scene', s.scene, 'total_used', s.total_used, 'daily_used', s.daily_used,
        'credit_used', s.credit_used, 'unlimited_used', s.unlimited_used
      ) ORDER BY s.total_used DESC, s.scene) AS scenes
      FROM scene_rows s
      WHERE s.user_id = dt.user_id AND s.used_on = dt.used_on
    ) sr ON true
  )
  SELECT count(*) INTO v_total_rows FROM result;

  WITH filtered AS (
    SELECT d.*
    FROM public.ai_usage_daily d
    JOIN auth.users u ON u.id = d.user_id
    LEFT JOIN public.profiles p ON p.user_id = d.user_id
    WHERE d.used_on BETWEEN p_start_date AND p_end_date
      AND (v_scene IS NULL OR d.scene = v_scene)
      AND (
        v_search = ''
        OR lower(u.email) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.nickname, '')) LIKE '%' || v_search || '%'
      )
  ),
  matched_keys AS (
    SELECT DISTINCT user_id, used_on FROM filtered
  ),
  scene_rows AS (
    SELECT user_id, used_on, scene,
      sum(count)::int AS total_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'daily'), 0)::int AS daily_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'credits'), 0)::int AS credit_used,
      COALESCE(sum(count) FILTER (WHERE quota_source = 'unlimited'), 0)::int AS unlimited_used
    FROM filtered
    GROUP BY user_id, used_on, scene
  ),
  day_totals AS (
    SELECT d.user_id, d.used_on,
      sum(d.count)::int AS total_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'daily'), 0)::int AS daily_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'credits'), 0)::int AS credit_used,
      COALESCE(sum(d.count) FILTER (WHERE d.quota_source = 'unlimited'), 0)::int AS unlimited_used
    FROM public.ai_usage_daily d
    JOIN matched_keys k ON k.user_id = d.user_id AND k.used_on = d.used_on
    GROUP BY d.user_id, d.used_on
  ),
  result AS (
    SELECT dt.user_id, dt.used_on, u.email::text AS email,
      COALESCE(p.nickname, '') AS nickname, l.daily_limit,
      dt.total_used, dt.daily_used, dt.credit_used, dt.unlimited_used,
      COALESCE(sr.scenes, '[]'::jsonb) AS scenes
    FROM day_totals dt
    JOIN auth.users u ON u.id = dt.user_id
    LEFT JOIN public.profiles p ON p.user_id = dt.user_id
    LEFT JOIN public.user_ai_limits l ON l.user_id = dt.user_id
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'scene', s.scene, 'total_used', s.total_used, 'daily_used', s.daily_used,
        'credit_used', s.credit_used, 'unlimited_used', s.unlimited_used
      ) ORDER BY s.total_used DESC, s.scene) AS scenes
      FROM scene_rows s
      WHERE s.user_id = dt.user_id AND s.used_on = dt.used_on
    ) sr ON true
  )
  SELECT COALESCE(jsonb_agg(row_to_json(paged)::jsonb), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT * FROM result
    ORDER BY used_on DESC, total_used DESC, email
    LIMIT v_page_size OFFSET (v_page - 1) * v_page_size
  ) paged;

  RETURN v_summary || jsonb_build_object(
    'rows', v_rows,
    'total_rows', v_total_rows,
    'page', v_page,
    'page_size', v_page_size
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_get_ai_usage_stats(date, date, text, text, integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_ai_usage_stats(date, date, text, text, integer, integer) TO authenticated;
