CREATE INDEX IF NOT EXISTS class_students_user_id_class_id_idx
  ON public.class_students USING btree (user_id, class_id);

CREATE INDEX IF NOT EXISTS class_students_class_id_idx
  ON public.class_students USING btree (class_id);

ANALYZE public.class_students;