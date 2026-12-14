import { supabase } from '@/integrations/supabase/client';
import { setActiveClassContext } from '@/lib/class-context';
import { readSnapshotClassContext } from '@/lib/seat-history-class';
import type { Student } from '@/hooks/useStudentStore';

/**
 * Restore the owning class and its real roster together. A failed/empty roster
 * read aborts the caller's recovery instead of sanitizing every seat to blank.
 */
export async function restoreSeatHistoryClassRoster(
  snapshot: unknown,
  currentStudents: Array<Pick<Student, 'id' | 'name'>>,
  replaceStudents: (students: Student[]) => void,
): Promise<Array<Pick<Student, 'id' | 'name'>>> {
  const context = readSnapshotClassContext(snapshot);
  if (!context) return currentStudents;

  if (context.classIds.length === 0) {
    setActiveClassContext(context);
    return currentStudents;
  }

  const { data, error } = await supabase
    .from('class_students')
    .select('id, name, student_number')
    .in('class_id', context.classIds);
  if (error) throw new Error('班级名单读取失败，已取消恢复');
  if (!data || data.length === 0) throw new Error('未读取到该班名单，已取消恢复');

  const roster: Student[] = data.map(row => ({
    id: row.id,
    name: row.name,
    gender: 'unknown',
    ...(row.student_number ? { studentNumber: row.student_number } : {}),
  }));
  replaceStudents(roster);
  setActiveClassContext(context);
  return roster;
}
