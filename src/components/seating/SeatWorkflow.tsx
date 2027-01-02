import type { ReactNode } from 'react';
import { CheckCircle2, CircleAlert, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import type { seatHealth } from '@/lib/seat-capacity';

const copies = {
  zh: { edit: '排座操作', manage: '方案与历史', delivery: '现场与导出', checkin: '座位签到', export: '导出图纸', exportHint: 'PNG / PDF / SVG 用于打印与留档，不含签到二维码。现场扫码请点击「座位签到」。', total: '名单', capacity: '可用席位', assigned: '已落座', pending: '待安排', shortage: '席位不足，缺', enough: '席位充足', empty: '请先导入名单', expand: '一键扩容', next: '扩容只增加席位，保留已有座次；之后点击「自动排座」或手动安排。', prepare: '请先导入名单，再排座或打开签到设置。', unseated: '尚未全员落座；可先安排座位，也可在签到设置中选择仅签到。', expandBy: '一键扩容 · 增加 {0} 席', expanded: '已增加 {0} 个席位，原座次保持不变，请继续排座', limit: '已达到此场地的自动扩容上限；请开放已关闭的座位，或在「场地与参数」中调整布局。' },
  en: { edit: 'Arrange seats', manage: 'Plans & history', delivery: 'Live & export', checkin: 'Seat check-in', export: 'Export chart', exportHint: 'PNG / PDF / SVG are for printing and archiving, without a check-in QR. Use Seat check-in for live scanning.', total: 'Roster', capacity: 'Available seats', assigned: 'Seated', pending: 'Unseated', shortage: 'Seat shortage:', enough: 'Enough seats', empty: 'Import a roster first', expand: 'Add seats', next: 'Adding seats preserves current placements. Then arrange seats automatically or manually.', prepare: 'Import a roster before arranging seats or opening check-in.', unseated: 'Some people are unseated. Arrange them first or choose attendance-only in check-in settings.', expandBy: 'Add {0} seats', expanded: 'Added {0} seats. Existing placements are unchanged; continue arranging.', limit: 'This venue has reached its automatic limit. Reopen closed seats or adjust the layout in Venue & settings.' },
  ru: { edit: 'Рассадка', manage: 'Планы и история', delivery: 'Регистрация и экспорт', checkin: 'Регистрация мест', export: 'Экспорт схемы', exportHint: 'PNG / PDF / SVG для печати и архива, без QR-кода. Для сканирования используйте регистрацию мест.', total: 'Список', capacity: 'Доступные места', assigned: 'Рассажено', pending: 'Без места', shortage: 'Не хватает мест:', enough: 'Мест достаточно', empty: 'Сначала импортируйте список', expand: 'Добавить места', next: 'Добавление мест сохраняет текущую рассадку. Затем распределите людей автоматически или вручную.', prepare: 'Сначала импортируйте список.', unseated: 'Не все рассажены. Распределите места или выберите только регистрацию в настройках.', expandBy: 'Добавить мест: {0}', expanded: 'Добавлено мест: {0}. Текущая рассадка сохранена, продолжайте рассадку.', limit: 'Достигнут предел автоматического расширения. Откройте закрытые места или измените схему в параметрах площадки.' },
  ja: { edit: '座席配置', manage: 'プランと履歴', delivery: '受付と書き出し', checkin: '座席チェックイン', export: '座席表を書き出す', exportHint: 'PNG / PDF / SVG は印刷・保存用です。QRコードは含みません。受付には座席チェックインを使用してください。', total: '名簿', capacity: '利用可能席', assigned: '配置済み', pending: '未配置', shortage: '不足席数：', enough: '座席数は十分です', empty: '先に名簿を読み込んでください', expand: '座席を追加', next: '追加しても既存の配置は保持されます。その後、自動または手動で配置してください。', prepare: '先に名簿を読み込んでください。', unseated: '未配置の人がいます。配置するか、設定で受付のみを選択してください。', expandBy: '{0}席を追加', expanded: '{0}席を追加しました。既存の配置はそのままです。続けて配置してください。', limit: 'この会場の自動拡張の上限です。閉じた席を開くか、「会場と設定」でレイアウトを調整してください。' },
  ko: { edit: '좌석 배치', manage: '계획 및 기록', delivery: '출석 및 내보내기', checkin: '좌석 출석', export: '좌석표 내보내기', exportHint: 'PNG / PDF / SVG는 인쇄 및 보관용이며 QR 코드가 없습니다. 현장 스캔은 좌석 출석을 이용하세요.', total: '명단', capacity: '사용 가능 좌석', assigned: '배치됨', pending: '미배치', shortage: '부족한 좌석:', enough: '좌석 충분', empty: '먼저 명단을 가져오세요', expand: '좌석 추가', next: '좌석 추가 시 기존 배치는 유지됩니다. 이후 자동 또는 수동으로 배치하세요.', prepare: '먼저 명단을 가져오세요.', unseated: '미배치 인원이 있습니다. 먼저 배치하거나 설정에서 출석만 선택하세요.', expandBy: '좌석 {0}개 추가', expanded: '좌석 {0}개를 추가했습니다. 기존 배치는 유지됩니다. 계속 배치하세요.', limit: "이 공간의 자동 확장 한도입니다. 닫힌 좌석을 열거나 '공간 및 설정'에서 배치를 조정하세요." },
  es: { edit: 'Distribuir asientos', manage: 'Planes e historial', delivery: 'Asistencia y exportación', checkin: 'Registro de asiento', export: 'Exportar plano', exportHint: 'PNG / PDF / SVG son para imprimir y archivar, sin QR. Para escanear, use el registro de asiento.', total: 'Lista', capacity: 'Asientos disponibles', assigned: 'Sentados', pending: 'Sin asiento', shortage: 'Faltan asientos:', enough: 'Asientos suficientes', empty: 'Importe una lista primero', expand: 'Añadir asientos', next: 'Añadir asientos conserva la distribución actual. Después distribúyalos automática o manualmente.', prepare: 'Importe una lista primero.', unseated: 'Hay personas sin asiento. Distribúyalas o elija solo asistencia en la configuración.', expandBy: 'Añadir {0} asientos', expanded: 'Se añadieron {0} asientos. La distribución actual no cambia; continúe.', limit: 'Este espacio alcanzó su límite automático. Reabra asientos cerrados o ajuste el plano en Espacio y ajustes.' },
};
export function useSeatWorkflowCopy() { return copies[useLanguage().lang]; }

export function SeatCapacityBanner({ health, onExpand, expandLabel, hint }: { health: ReturnType<typeof seatHealth>; onExpand?: () => void; expandLabel?: string; hint?: string }) {
  const copy = useSeatWorkflowCopy();
  const warning = health.shortage > 0;
  return <div role="status" data-testid="seat-capacity" className={`mb-3 rounded-xl border p-3 ${warning ? 'border-warning/40 bg-warning/10' : 'border-success/30 bg-success/5'}`}>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span className="inline-flex items-center gap-2 font-medium">{warning ? <CircleAlert className="h-4 w-4 text-warning" /> : <CheckCircle2 className="h-4 w-4 text-success" />}{health.total === 0 ? copy.empty : warning ? `${copy.shortage} ${health.shortage}` : copy.enough}</span>
      {([[copy.total, health.total], [copy.capacity, health.capacity], [copy.assigned, health.assigned], [copy.pending, health.pending]] as const).map(([label, count]) => <span key={label} className="text-muted-foreground">{label} <strong className="text-foreground tabular-nums">{count}</strong></span>)}
      {warning && onExpand && <Button size="sm" variant="outline" onClick={onExpand}>{expandLabel ?? copy.expand}</Button>}
    </div>
    {(warning || health.pending > 0) && <p className="mt-2 text-xs text-muted-foreground">{hint ?? (warning ? copy.next : copy.unseated)}</p>}
  </div>;
}

export function SeatActionBar({ edit, manage, delivery }: { edit: ReactNode; manage?: ReactNode; delivery: ReactNode }) {
  const copy = useSeatWorkflowCopy();
  return <div data-testid="seat-actions" className="mb-4 rounded-xl border border-border/60 bg-card">
    <section aria-label={copy.edit} className="flex flex-wrap items-center gap-2 p-3"><span className="w-full text-xs text-muted-foreground sm:w-20 sm:shrink-0">{copy.edit}</span>{edit}</section>
    <section aria-label={copy.delivery} className="flex flex-wrap items-start gap-2 border-t border-border/60 p-3"><span className="w-full text-xs text-muted-foreground sm:w-20 sm:shrink-0 sm:pt-2">{copy.delivery}</span>{delivery}</section>
    {manage && <details className="border-t border-border/60 p-3"><summary className="cursor-pointer text-sm font-medium text-muted-foreground">{copy.manage}</summary><div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">{manage}</div></details>}
  </div>;
}

export function SeatCheckinAction({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) {
  const copy = useSeatWorkflowCopy();
  return <Button onClick={onClick} disabled={disabled} className="gap-2"><QrCode className="h-4 w-4" />{copy.checkin}</Button>;
}

export function SeatChartExport({ children }: { children: ReactNode }) {
  const copy = useSeatWorkflowCopy();
  return <details className="min-w-0 max-w-full rounded-md border border-border px-3 py-2"><summary className="cursor-pointer text-sm">{copy.export}</summary><p className="my-2 max-w-lg text-xs text-muted-foreground">{copy.exportHint}</p><div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div></details>;
}
