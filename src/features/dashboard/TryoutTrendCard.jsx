import React, { useMemo } from 'react';
import { TrendingUp, TrendingDown, Trophy } from 'lucide-react';
import { Card, Badge } from '../../components/ui/Primitives';
import { SKD_RULES } from '../cpns-quiz/skdCurriculum';

const SUBTES = [
  { code: 'TWK', field: 'twkScore' },
  { code: 'TIU', field: 'tiuScore' },
  { code: 'TKP', field: 'tkpScore' },
];

const TOTAL_PG = SKD_RULES.TWK.passingGrade + SKD_RULES.TIU.passingGrade + SKD_RULES.TKP.passingGrade;

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });

function Sparkline({ values, threshold, label, width = 260, height = 72, pad = 8 }) {
  if (!values.length) return null;

  const all = threshold != null ? [...values, threshold] : values;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const margin = (hi - lo) * 0.12;
  lo -= margin;
  hi += margin;

  const x = (i) =>
    values.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (values.length - 1);
  const y = (v) => height - pad - ((v - lo) / (hi - lo)) * (height - 2 * pad);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');

  const dotColor = (v) => {
    if (threshold == null) return 'rgb(var(--color-primary))';
    return v >= threshold ? 'rgb(var(--color-success))' : 'rgb(var(--color-error))';
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label={`Tren ${label}: ${values.join(', ')}`}
    >
      {threshold != null && (
        <line
          x1="0"
          x2={width}
          y1={y(threshold)}
          y2={y(threshold)}
          stroke="rgb(var(--color-warning))"
          strokeWidth="1"
          strokeDasharray="4 3"
        />
      )}
      {values.length > 1 && (
        <polyline
          points={points}
          fill="none"
          stroke="rgb(var(--color-primary))"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {values.map((v, i) => (
        <circle
          key={i}
          cx={x(i)}
          cy={y(v)}
          r={i === values.length - 1 ? 3.5 : 2.5}
          fill={dotColor(v)}
        >
          <title>{v}</title>
        </circle>
      ))}
    </svg>
  );
}

export default function TryoutTrendCard({ quizHistory = [], onNavigate }) {
  const tryouts = useMemo(
    () =>
      quizHistory
        .filter((h) => h.mode === 'tryout' || h.maxScore === 550)
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .slice(-5),
    [quizHistory]
  );

  const latest = tryouts[tryouts.length - 1];
  const previous = tryouts.length > 1 ? tryouts[tryouts.length - 2] : null;
  const delta = latest && previous ? latest.totalScore - previous.totalScore : null;

  return (
    <Card className="lg:col-span-7 h-full p-6 flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
        <div>
          <h2 className="font-headline text-xl font-semibold text-on-surface">
            Tren Skor Try Out
          </h2>
          <p className="text-xs text-on-surface-variant">
            {tryouts.length > 0
              ? `${tryouts.length} try out terakhir • garis putus-putus = passing grade`
              : 'Belum ada try out 110 soal yang diselesaikan'}
          </p>
        </div>

        {latest && (
          <div className="text-right shrink-0">
            <div className="font-display text-3xl font-semibold leading-none text-primary tabular-nums">
              {latest.totalScore}
              <span className="ml-1 font-mono text-sm text-on-surface-variant">/ {latest.maxScore}</span>
            </div>
            {delta !== null && (
              <Badge variant={delta >= 0 ? 'success' : 'error'} className="mt-1.5">
                {delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {delta >= 0 ? '+' : ''}
                {delta} dari sebelumnya
              </Badge>
            )}
          </div>
        )}
      </header>

      {!latest ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-outline-variant py-10 text-center">
          <Trophy className="h-6 w-6 text-on-surface-variant" />
          <p className="max-w-xs text-xs text-on-surface-variant">
            Selesaikan Try Out Akbar 110 soal untuk melihat grafik kenaikan skor dan posisi
            terhadap passing grade.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.('cpns')}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90"
          >
            Mulai Try Out
          </button>
        </div>
      ) : (
        <>
          <div>
            <Sparkline
              values={tryouts.map((t) => t.totalScore)}
              threshold={TOTAL_PG}
              label="skor total"
            />
            <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-on-surface-variant">
              <span>{shortDate(tryouts[0].createdAt)}</span>
              <span className="text-warning">Total PG {TOTAL_PG}</span>
              <span>{shortDate(latest.createdAt)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-outline-variant pt-4">
            {SUBTES.map(({ code, field }) => {
              const rule = SKD_RULES[code];
              const values = tryouts.map((t) => t[field] ?? 0);
              const last = values[values.length - 1];
              const passed = last >= rule.passingGrade;
              return (
                <div
                  key={code}
                  className="rounded-lg border border-outline-variant bg-surface-container-low p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-on-surface-variant">{code}</span>
                    <Badge variant={passed ? 'success' : 'error'}>{passed ? 'LOLOS' : 'BELUM'}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-on-surface tabular-nums">
                    {last}
                    <span className="text-xs font-normal text-on-surface-variant"> / {rule.maxScore}</span>
                  </div>
                  <Sparkline
                    values={values}
                    threshold={rule.passingGrade}
                    label={code}
                    width={160}
                    height={44}
                    pad={6}
                  />
                  <div className="mt-0.5 text-[10px] text-on-surface-variant">
                    PG {rule.passingGrade}
                    {!passed && ` • kurang ${rule.passingGrade - last}`}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}