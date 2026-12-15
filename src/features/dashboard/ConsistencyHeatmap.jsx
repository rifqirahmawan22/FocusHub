import React, { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { Card, Badge } from '../../components/ui/Primitives';
import { toDateKey } from '../../utils/dateUtils';

const DAYS = 30;
const WEEKDAY_LABELS = ['Sen', '', 'Rab', '', 'Jum', '', ''];
const LEVEL_CLASS = [
  'bg-surface-container-low border-outline-variant',
  'bg-primary/25 border-primary/20',
  'bg-primary/50 border-primary/30',
  'bg-primary/75 border-primary/40',
  'bg-primary border-primary',
];

const levelOf = (n) => (n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const emptyDay = () => ({ focus: 0, quiz: 0, notes: 0 });
const isoToKey = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : toDateKey(d);
};

export default function ConsistencyHeatmap({
  streak,
  activityLog = {},
  quizHistory = [],
  qaLogs = [],
  pdfNotes = [],
}) {
  const { cells, totals, activeDays } = useMemo(() => {
    const map = {};
    const bump = (key, field, n = 1) => {
      if (!key) return;
      if (!map[key]) map[key] = emptyDay();
      map[key][field] += n;
    };

    Object.entries(activityLog || {}).forEach(([k, v]) => bump(k, 'focus', v?.sessions || 0));
    quizHistory.forEach((h) => bump(isoToKey(h.createdAt), 'quiz'));
    qaLogs.forEach((l) => bump(isoToKey(l.createdAt), 'notes'));
    pdfNotes.forEach((n) => bump(isoToKey(n.createdAt), 'notes'));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - (DAYS - 1));
    const offset = (start.getDay() + 6) % 7; // Senin = baris pertama

    const list = Array(offset).fill(null);
    const sum = { focus: 0, quiz: 0, notes: 0 };
    let active = 0;

    for (let i = 0; i < DAYS; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const a = map[toDateKey(d)] || emptyDay();
      const total = a.focus + a.quiz + a.notes;
      if (total > 0) active += 1;
      sum.focus += a.focus;
      sum.quiz += a.quiz;
      sum.notes += a.notes;
      list.push({ date: d, ...a, total, level: levelOf(total), isToday: i === DAYS - 1 });
    }
    return { cells: list, totals: sum, activeDays: active };
  }, [activityLog, quizHistory, qaLogs, pdfNotes]);

  const gridRows = { gridTemplateRows: 'repeat(7, 1.75rem)' };

  return (
    <Card className="lg:col-span-5 h-full p-6 flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
        <div>
          <h2 className="font-headline text-xl font-semibold text-on-surface">
            Konsistensi Belajar
          </h2>
          <p className="text-xs text-on-surface-variant">30 hari terakhir</p>
        </div>
        <Badge variant="warning">
          <Flame className="h-3 w-3" />
          Streak {streak?.count || 0} hari
        </Badge>
      </header>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex gap-2">
          <div className="grid gap-1.5 text-[10px] text-on-surface-variant" style={gridRows}>
            {WEEKDAY_LABELS.map((label, i) => (
              <span key={i} className="flex items-center">
                {label}
              </span>
            ))}
          </div>

          <div className="grid grid-flow-col gap-1.5" style={gridRows}>
            {cells.map((cell, i) =>
              cell ? (
                <div
                  key={i}
                  title={`${cell.date.toLocaleDateString('id-ID', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })} — ${cell.total} aktivitas (${cell.focus} fokus, ${cell.quiz} kuis, ${cell.notes} catatan)`}
                  className={`h-7 w-7 rounded border ${LEVEL_CLASS[cell.level]} ${
                    cell.isToday ? 'ring-2 ring-on-surface ring-offset-1 ring-offset-surface-container' : ''
                  }`}
                />
              ) : (
                <div key={i} className="h-7 w-7" />
              )
            )}
          </div>
        </div>

        <dl className="flex-1 min-w-[140px] space-y-2 text-xs">
          {[
            { label: 'Hari aktif', value: `${activeDays} / ${DAYS}`, strong: true },
            { label: 'Sesi fokus', value: totals.focus },
            { label: 'Kuis selesai', value: totals.quiz },
            { label: 'Catatan QA & PDF', value: totals.notes },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-baseline justify-between gap-3 border-b border-outline-variant pb-1.5"
            >
              <dt className="text-on-surface-variant">{row.label}</dt>
              <dd
                className={`font-mono tabular-nums ${
                  row.strong ? 'text-base font-bold text-primary' : 'font-semibold text-on-surface'
                }`}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-auto flex items-center justify-end gap-1.5 text-[10px] text-on-surface-variant">
        <span>Sedikit</span>
        {LEVEL_CLASS.map((cls, i) => (
          <span key={i} className={`h-3 w-3 rounded-sm border ${cls}`} />
        ))}
        <span>Banyak</span>
      </div>
    </Card>
  );
}