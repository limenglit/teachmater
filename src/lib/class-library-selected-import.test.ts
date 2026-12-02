import { describe, expect, it } from 'vitest';
import { buildSelectedClassRosterPreview } from './roster-import';

describe('班级库单班导入', () => {
  it('按单班模板读取学号和姓名，并绑定当前班级', () => {
    const { preview, skippedRows } = buildSelectedClassRosterPreview([
      ['学号', '姓名'],
      ['2026001', '张三'],
      ['2026002', '李四'],
    ], '计算机学院', '计科2201');

    expect(skippedRows).toBe(0);
    expect(preview).toEqual([
      { college: '计算机学院', className: '计科2201', studentNumber: '2026001', name: '张三' },
      { college: '计算机学院', className: '计科2201', studentNumber: '2026002', name: '李四' },
    ]);
  });

  it('旧版表格中的院系和班级不会改变导入目标', () => {
    const { preview } = buildSelectedClassRosterPreview([
      ['学生院系', '行政班', '学号', '姓名'],
      ['其他学院', '其他班级', '001', '王五'],
    ], '目标学院', '目标班级');

    expect(preview).toEqual([
      { college: '目标学院', className: '目标班级', studentNumber: '001', name: '王五' },
    ]);
  });

  it('支持无表头的学号姓名两列和仅姓名一列', () => {
    expect(buildSelectedClassRosterPreview([
      ['001', '张三'],
      ['002', '李四'],
    ], '学院', '班级').preview.map(row => [row.studentNumber, row.name])).toEqual([
      ['001', '张三'],
      ['002', '李四'],
    ]);
    expect(buildSelectedClassRosterPreview([
      ['张三'],
      ['李四'],
    ], '学院', '班级').preview.map(row => [row.studentNumber, row.name])).toEqual([
      ['', '张三'],
      ['', '李四'],
    ]);
  });

  it('跳过空行和缺少姓名的行，同名学生不去重', () => {
    const { preview, skippedRows } = buildSelectedClassRosterPreview([
      ['学号', '姓名'],
      ['001', '张三'],
      ['002', '张三'],
      ['', ''],
      ['003', ''],
    ], '学院', '班级');

    expect(skippedRows).toBe(2);
    expect(preview.map(row => row.name)).toEqual(['张三', '张三']);
  });
});
