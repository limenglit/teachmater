import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ClassLibrary from './ClassLibrary';

const mocks = vi.hoisted(() => ({ from: vi.fn(), replaceStudents: vi.fn(), user: { id: 'teacher' } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/contexts/StudentContext', () => ({ useStudents: () => ({ replaceStudents: mocks.replaceStudents }) }));
vi.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/lib/excel-utils', () => ({ readSpreadsheetFile: vi.fn(), writeExcelFile: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));

type Result = { data: unknown[] | null; error: null | Error };
const result = (data: unknown[]): Result => ({ data, error: null });
function deferred() {
  let resolve: (value: Result) => void = () => {};
  const promise = new Promise<Result>(done => { resolve = done; });
  return { promise, resolve };
}
const calls: { table: string; select: string; filters: Record<string, string>; from: number }[] = [];
let counts: ReturnType<typeof deferred>;
let rosters: Record<string, ReturnType<typeof deferred>>;

beforeEach(() => {
  calls.length = 0;
  mocks.replaceStudents.mockReset();
  counts = deferred();
  rosters = { a: deferred(), b: deferred() };
  mocks.from.mockImplementation((table: string) => {
    const query = { table, select: '', filters: {} as Record<string, string>, from: 0 };
    const run = () => {
      calls.push({ ...query, filters: { ...query.filters } });
      if (table === 'colleges') return Promise.resolve(result([{ id: 'college', name: '学校', user_id: 'teacher' }]));
      if (table === 'classes') return Promise.resolve(result(['a', 'b'].map(id => ({ id, name: `班级${id}`, college_id: 'college', user_id: 'teacher' }))));
      if (query.from > 0) return Promise.resolve(result([]));
      return query.select === 'class_id' ? counts.promise : (rosters[query.filters['class_id'] || '']?.promise || Promise.resolve(result([])));
    };
    const builder = {
      select: (value: string) => { query.select = value; return builder; },
      eq: (key: string, value: string) => { query.filters[key] = value; return builder; },
      order: () => builder,
      range: (from: number) => { query.from = from; return builder; },
      then: (yes: (value: Result) => unknown, no: (reason: unknown) => unknown) => run().then(yes, no),
    };
    return builder;
  });
});
afterEach(cleanup);

async function openClass(id: string) {
  if (!screen.queryByText(`班级${id}`)) fireEvent.click(await screen.findByText('学校'));
  fireEvent.click(screen.getByText(`班级${id}`));
}

describe('班级库渐进式加载', () => {
  it('人数请求未返回时仍显示学校，并且不读取全库学生详情', async () => {
    render(<ClassLibrary />);
    await screen.findByText('学校');
    expect(calls.filter(q => q.table === 'class_students')).toEqual([
      { table: 'class_students', select: 'class_id', filters: { user_id: 'teacher' }, from: 0 },
    ]);
  });

  it('只查询选中班级，加载成功后才能把该班名单加载到工作区', async () => {
    render(<ClassLibrary />);
    await openClass('a');
    const load = screen.getByTitle('library.loadToList');
    expect(load).toBeDisabled();
    await waitFor(() => expect(calls.some(q => q.filters['class_id'] === 'a')).toBe(true));
    const request = calls.find(q => q.filters['class_id'] === 'a');
    expect(request?.filters).toEqual({ user_id: 'teacher', class_id: 'a' });
    rosters['a']?.resolve(result([{ id: 's1', class_id: 'a', user_id: 'teacher', name: '张三', student_number: '001' }]));
    await screen.findByText('张三');
    fireEvent.click(load);
    expect(mocks.replaceStudents).toHaveBeenCalledWith([{ id: 's1', name: '张三', gender: 'unknown', studentNumber: '001' }]);
  });

  it('轻量人数统计继续分页，同时保持目录可操作', async () => {
    render(<ClassLibrary />);
    fireEvent.click(await screen.findByText('学校'));
    counts.resolve(result(Array.from({ length: 1000 }, () => ({ class_id: 'a' }))));
    await waitFor(() => expect(calls.some(q => q.select === 'class_id' && q.from === 1000)).toBe(true));
    await screen.findByText('1000');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(calls.filter(q => q.table === 'class_students').every(q => q.select === 'class_id')).toBe(true);
  });

  it('快速切班时丢弃上一班迟到的结果', async () => {
    render(<ClassLibrary />);
    await openClass('a');
    await waitFor(() => expect(calls.some(q => q.filters['class_id'] === 'a')).toBe(true));
    await openClass('b');
    rosters['b']?.resolve(result([{ id: 's2', class_id: 'b', user_id: 'teacher', name: '李四', student_number: '002' }]));
    await screen.findByText('李四');
    rosters['a']?.resolve(result([{ id: 's1', class_id: 'a', user_id: 'teacher', name: '张三', student_number: '001' }]));
    await waitFor(() => expect(screen.queryByText('张三')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTitle('library.loadToList'));
    expect(mocks.replaceStudents.mock.calls[0]?.[0]).toEqual([{ id: 's2', name: '李四', gender: 'unknown', studentNumber: '002' }]);
  });

  it('名单加载失败可重试，不会把失败当作空名单', async () => {
    render(<ClassLibrary />);
    await openClass('a');
    rosters['a']?.resolve({ data: null, error: new Error('offline') });
    fireEvent.click(await screen.findByRole('button', { name: '重试' }));
    await waitFor(() => expect(calls.filter(q => q.filters['class_id'] === 'a')).toHaveLength(2));
    expect(screen.getByTitle('library.loadToList')).toBeDisabled();
  });
});
