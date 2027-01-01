import { useEffect, useId, useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';

const copies = {
  zh: { open: '场地与参数', title: '场地与排座参数', hint: '参数已收纳到侧边，关闭后可专注查看与调整画布。', close: '关闭参数面板' },
  en: { open: 'Venue & settings', title: 'Venue and seating settings', hint: 'Settings are tucked away here. Close the panel to focus on the canvas.', close: 'Close settings panel' },
  ru: { open: 'Площадка и параметры', title: 'Параметры площадки и рассадки', hint: 'Параметры собраны здесь. Закройте панель, чтобы сосредоточиться на схеме.', close: 'Закрыть панель параметров' },
  ja: { open: '会場と設定', title: '会場・座席の設定', hint: '設定をここにまとめました。閉じるとキャンバスに集中できます。', close: '設定パネルを閉じる' },
  ko: { open: '공간 및 설정', title: '공간 및 좌석 설정', hint: '설정을 한곳에 모았습니다. 패널을 닫으면 캔버스에 집중할 수 있습니다.', close: '설정 패널 닫기' },
  es: { open: 'Espacio y ajustes', title: 'Ajustes del espacio y asientos', hint: 'Los ajustes están aquí. Cierra el panel para centrarte en el lienzo.', close: 'Cerrar panel de ajustes' },
};

export default function SeatParametersPanel({ children, sceneLabel }: { children: ReactNode; sceneLabel?: string }) {
  const { lang } = useLanguage();
  const copy = copies[lang] ?? copies.zh;
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return <>
    {!open && <Button
      type="button"
      variant="outline"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 gap-2 bg-card shadow-elevated"
      aria-expanded={false}
      aria-controls={panelId}
      data-testid="seat-parameters-toggle"
      title={copy.hint}
      onClick={() => setOpen(true)}
    >
      <SlidersHorizontal className="h-4 w-4" />{copy.open}
    </Button>}
    {open && <>
      <button type="button" aria-label={copy.close} className="fixed inset-0 z-30 bg-foreground/20 sm:hidden" onClick={() => setOpen(false)} />
      <aside
        id={panelId}
        data-testid="seat-parameters-panel"
        aria-label={copy.title}
        className="fixed bottom-4 right-3 top-[4.5rem] z-40 flex w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-elevated sm:bottom-6 sm:right-6 sm:top-24"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">{copy.title}</h2>
            {sceneLabel && <p className="mt-0.5 truncate text-xs font-medium text-primary">{sceneLabel}</p>}
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.hint}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={copy.close} onClick={() => setOpen(false)} autoFocus>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
      </aside>
    </>}
  </>;
}
