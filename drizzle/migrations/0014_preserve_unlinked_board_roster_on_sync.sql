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

  SELECT b.class_id, b.user_id
  INTO v_class_id, v_owner_id
  FROM public.boards b
  WHERE b.id = p_board_id AND b.creator_token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized or board not found';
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
    'board_ids', to_jsonb(v_board_ids)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.add_board_roster_student(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_board_roster_student(uuid, text, text) TO anon, authenticated;
