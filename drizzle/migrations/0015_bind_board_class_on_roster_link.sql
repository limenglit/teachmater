-- Finds the single class of p_owner whose roster the given names clearly are.
-- Returns NULL when nothing matches or the match is ambiguous.
CREATE OR REPLACE FUNCTION public.match_owned_class_by_roster(p_owner uuid, p_names jsonb)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH valid AS (
    SELECT DISTINCT lower(regexp_replace(trim(replace(n, '　', ' ')), '\s+', ' ', 'g')) AS k
    FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(p_names) = 'array' THEN p_names ELSE '[]'::jsonb END
    ) AS t(n)
    WHERE trim(replace(n, '　', ' ')) <> ''
  ),
  total AS (SELECT count(*) AS n FROM valid),
  roster AS (
    SELECT s.class_id,
           lower(regexp_replace(trim(replace(s.name, '　', ' ')), '\s+', ' ', 'g')) AS k
    FROM public.class_students s
    JOIN public.classes c ON c.id = s.class_id AND c.user_id = p_owner
    WHERE s.user_id = p_owner
  ),
  scored AS (
    SELECT r.class_id,
           count(DISTINCT r.k) AS class_size,
           count(DISTINCT r.k) FILTER (WHERE r.k IN (SELECT k FROM valid)) AS hits
    FROM roster r
    GROUP BY r.class_id
  ),
  qualified AS (
    SELECT s.class_id, s.hits
    FROM scored s, total t
    WHERE p_owner IS NOT NULL
      AND t.n >= 2
      AND s.hits * 5 >= t.n * 4          -- at least 80% of the names are in the class
      AND s.hits * 2 >= s.class_size     -- and they cover at least half of the class
  ),
  best AS (
    SELECT q.class_id FROM qualified q
    WHERE q.hits = (SELECT max(hits) FROM qualified)
  )
  SELECT CASE WHEN (SELECT count(*) FROM best) = 1 THEN (SELECT class_id FROM best) END;
$function$;

REVOKE ALL ON FUNCTION public.match_owned_class_by_roster(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_owned_class_by_roster(uuid, jsonb) TO service_role;

-- Saves a board's roster together with the class it came from.
CREATE OR REPLACE FUNCTION public.set_board_roster(
  p_board_id uuid,
  p_token text,
  p_student_names jsonb,
  p_class_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner_id uuid;
  v_names jsonb;
  v_class_id uuid;
BEGIN
  IF p_token IS NULL OR p_token = '' THEN
    RAISE EXCEPTION 'Token required';
  END IF;

  SELECT b.user_id INTO v_owner_id
  FROM public.boards b
  WHERE b.id = p_board_id AND b.creator_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized or board not found';
  END IF;

  v_names := CASE WHEN jsonb_typeof(p_student_names) = 'array' THEN p_student_names ELSE '[]'::jsonb END;

  -- Only the signed-in owner of the board can tie it to one of their classes.
  IF v_owner_id IS NOT NULL AND auth.uid() = v_owner_id THEN
    IF p_class_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.classes c WHERE c.id = p_class_id AND c.user_id = v_owner_id
    ) THEN
      v_class_id := p_class_id;
    ELSE
      v_class_id := public.match_owned_class_by_roster(v_owner_id, v_names);
    END IF;
  END IF;

  UPDATE public.boards
  SET student_names = v_names, class_id = v_class_id
  WHERE id = p_board_id;

  RETURN jsonb_build_object('class_id', v_class_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.set_board_roster(uuid, text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_board_roster(uuid, text, jsonb, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.add_board_roster_student(
  p_board_id uuid,
  p_token text,
  p_student_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_name text;
  v_key text;
  v_class_id uuid;
  v_owner_id uuid;
  v_names jsonb;
  v_class_synced boolean := false;
  v_board_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  v_name := regexp_replace(
    trim(replace(COALESCE(p_student_name, ''), '　', ' ')),
    '\s+', ' ', 'g'
  );
  v_key := lower(v_name);

  IF v_name = '' THEN
    RAISE EXCEPTION 'Student name required';
  END IF;
  IF p_token IS NULL OR p_token = '' THEN
    RAISE EXCEPTION 'Token required';
  END IF;

  SELECT b.class_id, b.user_id, b.student_names
  INTO v_class_id, v_owner_id, v_names
  FROM public.boards b
  WHERE b.id = p_board_id AND b.creator_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized or board not found';
  END IF;

  -- Boards linked before the class was recorded: recognise the class from the
  -- roster snapshot, for the signed-in owner only, and remember it.
  IF v_class_id IS NULL AND v_owner_id IS NOT NULL AND auth.uid() = v_owner_id THEN
    v_class_id := public.match_owned_class_by_roster(v_owner_id, v_names);
    IF v_class_id IS NOT NULL THEN
      UPDATE public.boards SET class_id = v_class_id WHERE id = p_board_id;
    END IF;
  END IF;

  -- Class-library writes require both board ownership and class ownership.
  -- A guest with a board token can still update that board, never the library.
  IF v_class_id IS NOT NULL
     AND v_owner_id IS NOT NULL
     AND auth.uid() = v_owner_id
     AND EXISTS (
       SELECT 1 FROM public.classes c
       WHERE c.id = v_class_id AND c.user_id = v_owner_id
     ) THEN
    v_class_synced := true;

    -- There is intentionally no unique constraint on existing rosters.
    -- Serialize this name within the class so concurrent additions do not duplicate it.
    PERFORM pg_advisory_xact_lock(hashtextextended(v_class_id::text || ':' || v_key, 0));

    IF NOT EXISTS (
      SELECT 1
      FROM public.class_students s
      WHERE s.class_id = v_class_id
        AND s.user_id = v_owner_id
        AND lower(regexp_replace(trim(replace(s.name, '　', ' ')), '\s+', ' ', 'g')) = v_key
    ) THEN
      INSERT INTO public.class_students (class_id, user_id, name, student_number)
      VALUES (v_class_id, v_owner_id, v_name, '');
    END IF;
  END IF;

  -- Each board keeps its own snapshot. Add the name to this board and other
  -- roster-linked boards in the class. An empty roster means "not linked":
  -- leave it empty so its authors do not suddenly become off-roster.
  WITH updated AS (
    UPDATE public.boards b
    SET student_names = COALESCE(b.student_names, '[]'::jsonb) || jsonb_build_array(v_name)
    WHERE (
      b.id = p_board_id
      OR (
        v_class_synced
        AND b.user_id = v_owner_id
        AND b.class_id = v_class_id
        AND jsonb_typeof(b.student_names) = 'array'
        AND jsonb_array_length(b.student_names) > 0
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(COALESCE(b.student_names, '[]'::jsonb)) AS existing(name)
      WHERE lower(regexp_replace(trim(replace(existing.name, '　', ' ')), '\s+', ' ', 'g')) = v_key
    )
    RETURNING b.id
  )
  SELECT array_agg(u.id) INTO v_board_ids FROM updated u;

  v_board_ids := COALESCE(v_board_ids, ARRAY[]::uuid[]);
  IF NOT (p_board_id = ANY(v_board_ids)) THEN
    v_board_ids := array_prepend(p_board_id, v_board_ids);
  END IF;

  RETURN jsonb_build_object(
    'name', v_name,
    'class_synced', v_class_synced,
    'class_id', CASE WHEN v_class_synced THEN v_class_id END,
    'board_ids', to_jsonb(v_board_ids)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.add_board_roster_student(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_board_roster_student(uuid, text, text) TO anon, authenticated;