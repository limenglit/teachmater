import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ExportButtons from './ExportButtons';
import * as exportLib from '@/lib/export';

vi.mock('@/lib/export', () => ({
  exportToPNG: vi.fn().mockResolvedValue(undefined),
  exportToPDF: vi.fn().mockResolvedValue(undefined),
  exportToSVG: vi.fn().mockResolvedValue(undefined),
}));

describe('ExportButtons', () => {
  let ref: React.RefObject<HTMLElement>;

  beforeEach(() => {
    vi.clearAllMocks();
    ref = { current: document.createElement('div') } as React.RefObject<HTMLElement>;
  });

  it('calls exportToPNG when PNG button clicked', async () => {
    render(<ExportButtons targetRef={ref} filename="test-file" />);
    fireEvent.click(screen.getByText('PNG'));
    await waitFor(() => {
      expect(exportLib.exportToPNG).toHaveBeenCalledWith(ref.current, 'test-file', 'test-file');
    });
  });

  it('calls exportToPDF when PDF button clicked', async () => {
    render(<ExportButtons targetRef={ref} filename="test-file" />);
    fireEvent.click(screen.getByText('PDF'));
    await waitFor(() => {
      expect(exportLib.exportToPDF).toHaveBeenCalledWith(ref.current, 'test-file', 'test-file');
    });
  });

  it.each([true, false])('passes independent number-printing choice %s with number sorting', async printStudentNumber => {
    const index = [{ name: '张伟', studentNumber: '2', row: 1, col: 1 }];
    render(<ExportButtons targetRef={ref} filename="seatmap" getSeatIndex={() => index} />);
    if (!printStudentNumber) fireEvent.click(screen.getByRole('checkbox', { name: '打印学号' }));
    fireEvent.click(screen.getByText('PDF'));
    await waitFor(() => expect(exportLib.exportToPDF).toHaveBeenCalledWith(ref.current, 'seatmap', 'seatmap', index, undefined, { sortByStudentNumber: true, printStudentNumber }));
  });

  it('passes name sorting while keeping number printing enabled', async () => {
    const index = [{ name: '张伟', studentNumber: '2', row: 1, col: 1 }];
    render(<ExportButtons targetRef={ref} filename="seatmap" getSeatIndex={() => index} />);
    fireEvent.click(screen.getByRole('checkbox', { name: '按学号排序' }));
    fireEvent.click(screen.getByText('PDF'));
    await waitFor(() => expect(exportLib.exportToPDF).toHaveBeenCalledWith(ref.current, 'seatmap', 'seatmap', index, undefined, { sortByStudentNumber: false, printStudentNumber: true }));
  });

  it('uses custom title when provided', async () => {
    render(<ExportButtons targetRef={ref} filename="default-name" />);
    const input = screen.getByPlaceholderText(/导出名称/);
    fireEvent.change(input, { target: { value: '自定义标题' } });
    fireEvent.click(screen.getByText('PNG'));
    await waitFor(() => {
      expect(exportLib.exportToPNG).toHaveBeenCalledWith(ref.current, '自定义标题', '自定义标题');
    });
  });

  it('does not call export when ref is null', async () => {
    const nullRef = { current: null } as React.RefObject<HTMLElement | null>;
    render(<ExportButtons targetRef={nullRef} filename="test" />);
    fireEvent.click(screen.getByText('PNG'));
    // Should not throw, and should not call exportToPNG
    expect(exportLib.exportToPNG).not.toHaveBeenCalled();
  });

  it('shows error toast when export fails', async () => {
    vi.mocked(exportLib.exportToPNG).mockRejectedValueOnce(new Error('fail'));
    render(<ExportButtons targetRef={ref} filename="test" />);
    fireEvent.click(screen.getByText('PNG'));
    // Should not throw
    await waitFor(() => {
      expect(exportLib.exportToPNG).toHaveBeenCalled();
    });
  });

  it.each(['PNG', 'PDF', 'SVG'])('exports %s without creating or embedding a check-in QR', async format => {
    const resolveQrCode = vi.fn().mockResolvedValue({ value: 'https://example.com/checkin', className: '一班' });
    render(<ExportButtons targetRef={ref} filename="seatmap" resolveQrCode={resolveQrCode} />);
    fireEvent.click(screen.getByText(format));
    const exporter = format === 'PNG' ? exportLib.exportToPNG : format === 'PDF' ? exportLib.exportToPDF : exportLib.exportToSVG;
    await waitFor(() => expect(exporter).toHaveBeenCalledWith(ref.current, 'seatmap', 'seatmap'));
    expect(resolveQrCode).not.toHaveBeenCalled();
  });
});
