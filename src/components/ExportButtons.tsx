import { useId, useState } from 'react';
import { FileImage, FileText, FileCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { exportToPNG, exportToPDF, exportToSVG } from '@/lib/export';
import type { SeatIndexEntry } from '@/lib/seat-index';
import { toast } from '@/hooks/use-toast';

interface Props {
  targetRef: React.RefObject<HTMLElement | null>;
  filename: string;
  // Accepted for existing seat scenes; exporting never creates or embeds a check-in QR.
  resolveQrCode?: () => Promise<{ value: string; className?: string } | null>;
  titleValue?: string;
  onTitleChange?: (value: string) => void;
  hideTitleInput?: boolean;
  /** Seat list for the PDF's second page (学生座位快速索引表). */
  getSeatIndex?: () => SeatIndexEntry[];
  /** Short reading hint shown under the index title, e.g. how seats are counted. */
  seatIndexNote?: string;
}

export default function ExportButtons({ targetRef, filename, titleValue, onTitleChange, hideTitleInput = false, getSeatIndex, seatIndexNote }: Props) {
  const [customTitle, setCustomTitle] = useState('');
  const [sortByStudentNumber, setSortByStudentNumber] = useState(true);
  const [printStudentNumber, setPrintStudentNumber] = useState(true);
  const optionsId = useId();
  const isControlled = typeof titleValue === 'string' && typeof onTitleChange === 'function';
  const currentTitle = isControlled ? titleValue : customTitle;

  const getExportTitle = () => {
    const trimmed = currentTitle.trim();
    return trimmed.length > 0 ? trimmed : filename;
  };

  const handleExport = async (type: 'png' | 'pdf' | 'svg') => {
    if (!targetRef.current) return;
    const exportTitle = getExportTitle();
    try {
      if (type === 'png') {
        await exportToPNG(targetRef.current, exportTitle, exportTitle);
      } else if (type === 'pdf') {
        const index = getSeatIndex?.();
        if (index?.length) await exportToPDF(targetRef.current, exportTitle, exportTitle, index, seatIndexNote, { sortByStudentNumber, printStudentNumber });
        else await exportToPDF(targetRef.current, exportTitle, exportTitle);
      } else {
        await exportToSVG(targetRef.current, exportTitle, exportTitle);
      }
      toast({ title: `已导出为 ${type.toUpperCase()}`, description: `${exportTitle}.${type}` });
    } catch (err) {
      toast({ title: '导出失败', description: '请重试', variant: 'destructive' });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!hideTitleInput && (
        <Input
          value={currentTitle}
          onChange={e => {
            if (isControlled) onTitleChange(e.target.value);
            else setCustomTitle(e.target.value);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (!currentTitle.trim()) {
                if (isControlled) onTitleChange(filename);
                else setCustomTitle(filename);
              }
            }
          }}
          placeholder={`导出名称（回车缺省：${filename}）`}
          className="h-8 w-64 text-xs"
        />
      )}
      <Button variant="outline" size="sm" onClick={() => handleExport('png')} className="gap-1.5 h-8 text-xs">
        <FileImage className="w-3.5 h-3.5" /> PNG
      </Button>
      <Button variant="outline" size="sm" onClick={() => handleExport('svg')} className="gap-1.5 h-8 text-xs">
        <FileCode className="w-3.5 h-3.5" /> SVG
      </Button>
      <Button variant="outline" size="sm" onClick={() => handleExport('pdf')} className="gap-1.5 h-8 text-xs">
        <FileText className="w-3.5 h-3.5" /> PDF
      </Button>
      {getSeatIndex && (
        <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs border-0 p-0 min-w-0">
          <legend className="sr-only">PDF 名单打印设置</legend>
          <span className="text-muted-foreground">PDF 名单：</span>
          <label htmlFor={`${optionsId}-sort`} className="flex items-center gap-1.5 cursor-pointer">
            <Checkbox id={`${optionsId}-sort`} checked={sortByStudentNumber} onCheckedChange={value => setSortByStudentNumber(value === true)} />
            按学号排序
          </label>
          <label htmlFor={`${optionsId}-number`} className="flex items-center gap-1.5 cursor-pointer">
            <Checkbox id={`${optionsId}-number`} checked={printStudentNumber} onCheckedChange={value => setPrintStudentNumber(value === true)} />
            打印学号
          </label>
          {!sortByStudentNumber && <span className="text-muted-foreground">按姓名拼音排序</span>}
        </fieldset>
      )}
    </div>
  );
}
