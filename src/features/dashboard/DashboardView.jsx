import React, { useMemo } from 'react';
import { db, recordStreakActivity } from '../../db/database';
import {
  getDaysRemaining,
  formatTargetDate,
  toDateKey,
  addDaysToKey,
  formatShortDateId,
  isoToDateKey,
} from '../../utils/dateUtils';
import { computeStreakStatus } from '../../utils/streakUtils';
import { SKD_RULES } from '../cpns-quiz/skdCurriculum';
import DailyHero from './DailyHero';

const STAGE_INDEX = {
  applied: 1,
  tes: 2,
  wawancara: 3,
  offering: 4,
  rejected: 0,
};

const STAGE_LABEL = {
  applied: 'Applied',
  tes: 'Tes',
  wawancara: 'Wawancara',
  offering: 'Offering',
  rejected: 'Rejected',
};

export default function DashboardView({
  targets,
  streak,
  activityLog = {},
  qaTopics = [],
  qaLogs = [],
  jobs = [],
  quizHistory = [],
  pdfBooks = [],
  pdfNotes = [],
  onNavigate,
  onStartDailyQuiz,
  onTriggerFocus,
  onQuickAddJob,
  onOpenBook,
}) {
  const todayKey = toDateKey();
  const streakStatus = useMemo(
    () => computeStreakStatus(streak, todayKey),
    [streak, todayKey]
  );

  const daysLeft = getDaysRemaining(targets?.cpnsDate);
  const displayDays = daysLeft !== null ? Math.max(0, daysLeft) : 46;
  const totalWindow = 118;
  const todayIdx =
    daysLeft !== null && displayDays < totalWindow
      ? totalWindow - 1 - displayDays
      : Math.min(totalWindow - 1, 59);
  const currentDayNum = todayIdx + 1;

  const qaDaysLeft = getDaysRemaining(targets?.qaDate);
  const completedQa = qaTopics.filter((t) => t.completed).length;
  const totalQa = qaTopics.length || 17;

  // Pisahkan Try Out penuh dari latihan subtes agar perbandingan PG 65/80/166 akurat
  const tryouts = useMemo(
    () => quizHistory.filter((h) => h.mode === 'tryout' || h.maxScore === 550),
    [quizHistory]
  );
  const latestTryout = tryouts[0] || null;
  const latestAnyQuiz = quizHistory[0] || null;

  // Subtest scores (fallback to 0 if no full tryout yet)
  const twkScore = latestTryout ? latestTryout.twkScore || 0 : 0;
  const tiuScore = latestTryout ? latestTryout.tiuScore || 0 : 0;
  const tkpScore = latestTryout ? latestTryout.tkpScore || 0 : 0;

  const twkDiff = twkScore - SKD_RULES.TWK.passingGrade;
  const tiuDiff = tiuScore - SKD_RULES.TIU.passingGrade;
  const tkpDiff = tkpScore - SKD_RULES.TKP.passingGrade;

  // Weakest subtest message for Hero Right
  const weakestMessage = useMemo(() => {
    if (!latestTryout) {
      return 'Belum ada riwayat Try Out Akbar. Mulai latihan 10 soal atau Try Out 110 soal untuk memetakan skor Anda.';
    }
    const deficits = [
      { name: 'TKP', diff: tkpDiff },
      { name: 'TIU', diff: tiuDiff },
      { name: 'TWK', diff: twkDiff },
    ].filter((d) => d.diff < 0);

    if (deficits.length === 0) {
      return `Semua subtes lolos batas passing grade (${latestTryout.totalScore}/${latestTryout.maxScore}). Pertahankan konsistensi!`;
    }
    deficits.sort((a, b) => a.diff - b.diff);
    const worst = deficits[0];
    return `${worst.name} masih kurang ${Math.abs(worst.diff)} poin dari batas lolos. Itu yang perlu dikejar.`;
  }, [latestTryout, twkDiff, tiuDiff, tkpDiff]);

  // Peta aktivitas asli per tanggal (bukan dummy)
  const activityByDate = useMemo(() => {
    const map = {};
    const add = (key, field, n = 1) => {
      if (!key) return;
      if (!map[key]) map[key] = { quiz: 0, qa: 0, focus: 0, total: 0 };
      map[key][field] += n;
      map[key].total += n;
    };
    Object.entries(activityLog || {}).forEach(([k, v]) => {
      if ((v?.focus || 0) > 0) add(k, 'focus', v.focus);
      else if ((v?.sessions || 0) > 0 && !v?.quiz && !v?.qa) add(k, 'focus', v.sessions);
    });
    quizHistory.forEach((h) => add(isoToDateKey(h.createdAt), 'quiz', 1));
    qaLogs.forEach((l) => add(isoToDateKey(l.createdAt), 'qa', 1));
    pdfNotes.forEach((n) => add(isoToDateKey(n.createdAt), 'focus', 1));
    return map;
  }, [activityLog, quizHistory, qaLogs, pdfNotes]);

  const frozenSet = useMemo(
    () => new Set([...(streak?.frozenDates || []), ...streakStatus.pendingFrozenDates]),
    [streak?.frozenDates, streakStatus.pendingFrozenDates]
  );

  // Ribbon 118 sel dengan tanggal asli + penanda tiap 5/10 hari + hari ini
  const ribbonCells = useMemo(() => {
    const hasRealFinish = daysLeft !== null && displayDays < totalWindow;
    return Array.from({ length: totalWindow }, (_, i) => {
      const dateKey = addDaysToKey(todayKey, i - todayIdx);
      const shortDate = formatShortDateId(dateKey);
      const isToday = i === todayIdx;
      const isFinish = hasRealFinish && i === totalWindow - 1;
      const isFuture = i > todayIdx;
      const info = activityByDate[dateKey];
      const isFrozen = !isFuture && !isToday && frozenSet.has(dateKey);
      const total = info?.total || 0;

      let type = 's0';
      if (isToday && isFinish) type = 'today finish';
      else if (isToday) type = 'today';
      else if (isFinish) type = 'finish';
      else if (isFuture) type = 'future';
      else if (isFrozen && total === 0) type = 'frozen';
      else if (total > 0) type = `s${Math.min(4, total)}`;

      const dayNum = i + 1;
      const isMajor = dayNum === 1 || dayNum % 10 === 0;
      const isMinor = !isMajor && dayNum % 5 === 0;
      const showMajorLabel =
        isMajor && !isToday && Math.abs(i - todayIdx) > 6 && !(hasRealFinish && totalWindow - 1 - i < 5);

      const tooltip = isToday
        ? `Hari ini (${shortDate}) — ${total} aktivitas`
        : isFrozen
        ? `${shortDate} — Streak dibekukan (freeze)`
        : isFinish
        ? `Target SKD (${shortDate})`
        : isFuture
        ? `${shortDate}`
        : `${shortDate} — ${total} aktivitas (${info?.quiz || 0} kuis/TO, ${info?.qa || 0} QA)`;

      return {
        key: i,
        dateKey,
        shortDate,
        dayNum,
        type,
        isToday,
        isMajor,
        isMinor,
        showMajorLabel,
        tooltip,
      };
    });
  }, [daysLeft, displayDays, todayIdx, todayKey, activityByDate, frozenSet]);

  // Tryout bars dengan jarak lega untuk label tanggal di bawahnya
  const tryoutBars = useMemo(() => {
    const list = [...tryouts].slice(0, 8).reverse();
    return list.map((item, idx) => {
      const pct = Math.min(100, Math.max(10, Math.round((item.totalScore / 550) * 100)));
      const heightPx = Math.round((pct / 100) * 110);
      const leftPct = 10 + idx * 11;
      const isLast = idx === list.length - 1;
      const passed =
        typeof item.isPassedPG === 'boolean'
          ? item.isPassedPG
          : item.totalScore >= 311;
      const barClass = !passed ? 'hatched' : isLast ? 'solid' : 'mid';
      return {
        id: item.id,
        title: item.title,
        platform: item.source === 'external' ? item.platform || 'Eksternal' : '',
        passed,
        score: item.totalScore,
        twkScore: item.twkScore || 0,
        tiuScore: item.tiuScore || 0,
        tkpScore: item.tkpScore || 0,
        dateLabel: formatShortDateId(item.createdAt),
        heightPx,
        leftPct,
        barClass,
      };
    });
  }, [tryouts]);

  // Katalon 36 segments
  const katalonFilledCount = Math.round((completedQa / Math.max(1, totalQa)) * 36);

  // Tampilkan 6 topik QA yang belum selesai lebih dulu
  const checklistTopics = useMemo(() => {
    const pending = qaTopics.filter((t) => !t.completed);
    return (pending.length > 0 ? pending : qaTopics).slice(0, 6);
  }, [qaTopics]);
  const checklistDone = completedQa;

  const handleToggleChecklistTopic = async (topic) => {
    const nextCompleted = !topic.completed;
    await db.qaTopics.update(topic.id, {
      completed: nextCompleted,
      updatedAt: new Date().toISOString(),
    });
    if (nextCompleted) {
      await recordStreakActivity({ source: 'qa' });
    }
  };

  // Job Pipeline stats
  const jobCounts = {
    applied: jobs.filter((j) => j.status === 'applied').length,
    tes: jobs.filter((j) => j.status === 'tes').length,
    wawancara: jobs.filter((j) => j.status === 'wawancara').length,
    offering: jobs.filter((j) => j.status === 'offering').length,
  };
  const totalPipeline =
    jobCounts.applied + jobCounts.tes + jobCounts.wawancara + jobCounts.offering;
  const safeDenom = totalPipeline || 1;
  const tesConversion =
    jobs.length > 0
      ? Math.round(
          ((jobCounts.tes + jobCounts.wawancara + jobCounts.offering) / jobs.length) * 100
        )
      : 0;
  const offeringConversion =
    jobCounts.wawancara + jobCounts.offering > 0
      ? Math.round(
          (jobCounts.offering / (jobCounts.wawancara + jobCounts.offering)) * 100
        )
      : 0;

  const recentJobs = jobs.slice(0, 5);

  // Latest book
  const latestBook = [...pdfBooks].sort(
    (a, b) => new Date(b.lastReadAt || b.createdAt) - new Date(a.lastReadAt || a.createdAt)
  )[0];
  const bookProgress =
    latestBook && latestBook.totalPages > 0
      ? Math.round(((latestBook.currentPage || 1) / latestBook.totalPages) * 100)
      : 0;

  const hasSubtesDeficit = [twkDiff, tiuDiff, tkpDiff].some((d) => d < 0);

  return (
    <>
      {/* HERO BAND */}
      <DailyHero
        daysLeft={displayDays}
        dayNum={currentDayNum}
        totalDays={totalWindow}
        title={targets?.cpnsTitle || 'SKD CPNS'}
        dateLabel={formatTargetDate(targets?.cpnsDate)}
        message={weakestMessage}
        anchor={targets?.focusAnchor}
        onStartQuiz={onStartDailyQuiz}
        onFocus={onTriggerFocus}
      />

      {/* MAIN CONTENT ON GROUND */}
      <main className="daun-container py-14 pb-20 flex flex-col gap-14">
        {/* LINTASAN RIBBON + KATALON TRACK */}
        <section className="ribbon-block">
          <div className="ribbon-scroll">
            <div className="ribbon-inner flex flex-col gap-2.5 w-full">
              <div className="tryout-band has-dates">
                <div className="threshold-line" />
                <span className="threshold-label">Batas lolos 311</span>

                {tryoutBars.length === 0 ? (
                  <span className="t-12 muted absolute left-0 bottom-2">
                    Belum ada batang skor Try Out Akbar — kerjakan Simulasi 110 soal di tab Kuis CPNS.
                  </span>
                ) : (
                  tryoutBars.map((bar) => (
                    <div
                      key={bar.id}
                      className={`tryout-bar ${bar.barClass}`}
                      style={{ left: `${bar.leftPct}%`, height: `${bar.heightPx}px` }}
                      title={`${bar.platform ? `[${bar.platform}] ` : ''}${bar.title} (${bar.dateLabel}) — TWK ${bar.twkScore}, TIU ${bar.tiuScore}, TKP ${bar.tkpScore} | Total ${bar.score}/550 · ${bar.passed ? 'Lolos PG' : 'Belum lolos PG'}`}
                    >
                      <span className="tryout-val">{bar.score}</span>
                      <span className="tryout-date">{bar.dateLabel}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="ribbon-grid" aria-label="Lintasan persiapan CPNS">
                {ribbonCells.map((cell) => (
                  <div
                    key={cell.key}
                    className={`day-cell ${cell.type}`}
                    title={cell.tooltip}
                  />
                ))}
              </div>

              {/* Ruler penanda tiap 5 / 10 hari + penanda khusus Hari Ini */}
              <div className="ribbon-ruler" aria-hidden="true">
                {ribbonCells.map((cell) => (
                  <div key={cell.key} className="ruler-slot">
                    {(cell.isMajor || cell.isMinor || cell.isToday) && (
                      <span
                        className={`ruler-tick ${
                          cell.isToday ? 'today' : cell.isMajor ? 'major' : 'minor'
                        }`}
                      />
                    )}
                    {cell.isToday && (
                      <span className="ruler-label today">
                        Hari ini · {cell.shortDate}
                      </span>
                    )}
                    {cell.showMajorLabel && (
                      <span className="ruler-label">{cell.shortDate}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-4 mt-1">
            <span className="t-12 muted tabular">
              Streak <strong>{streakStatus.count} hari</strong>
              {streakStatus.status === 'frozen'
                ? ` (Freeze ${streakStatus.freezeUsed}/3 hari · sisa ${streakStatus.freezeRemaining})`
                : streakStatus.status === 'broken'
                ? ' (Streak sempat terputus — mulai lagi hari ini)'
                : ` (Kuota freeze: ${streakStatus.freezeRemaining}/3 hari berturut-turut)`}
              {' · '}Total sesi fokus: {streak?.totalFocusSessions || 0}.
            </span>
            <div className="flex flex-wrap items-center gap-4 t-12 muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-ink inline-block rounded-[2px]" /> Aktif
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 day-cell-legend-frozen inline-block rounded-[2px]" /> Freeze
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-lime border border-ink inline-block rounded-[2px]" /> Hari ini
              </span>
              <span className="font-bold text-ink tabular">SKD</span>
            </div>
          </div>

          {/* KATALON TRACK */}
          <div className="flex flex-col gap-2.5 w-full">
            <div
              className="katalon-segs"
              aria-label={`Katalon: ${completedQa} dari ${totalQa} materi selesai`}
            >
              {Array.from({ length: 36 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`k-seg ${idx < katalonFilledCount ? 'filled' : ''}`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <span className="t-14 tabular">
                Katalon: {completedQa} dari {totalQa} materi selesai. Target{' '}
                {formatTargetDate(targets?.qaDate)}
                {qaDaysLeft !== null ? `, ${Math.max(0, qaDaysLeft)} hari lagi.` : '.'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('qa')}
                className="text-link"
              >
                Buka roadmap
              </button>
            </div>
          </div>
        </section>

        {/* SECTION B: 7 + 5 COLUMNS */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left (7 cols): Checklist Hari Ini */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="t-28">Hari ini</h2>
              <span className="t-14 muted tabular">
                {checklistDone} dari {totalQa} selesai
              </span>
            </div>

            <ul className="daun-checklist">
              {checklistTopics.map((topic) => (
                <li key={topic.id} className="daun-check-item">
                  <label className="flex items-center gap-3.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={Boolean(topic.completed)}
                      onChange={() => handleToggleChecklistTopic(topic)}
                      className="sr-only peer"
                    />
                    <span className="w-5 h-5 border-2 border-ink rounded-[2px] inline-flex items-center justify-center shrink-0 peer-checked:bg-ink">
                      {topic.completed && (
                        <svg width="12" height="10" viewBox="0 0 12 10" fill="none">
                          <path
                            d="M1.5 5L4.5 8L10.5 2"
                            stroke="var(--check-tick)"
                            strokeWidth="2"
                            strokeLinecap="square"
                          />
                        </svg>
                      )}
                    </span>
                    <span
                      className={`text-base truncate ${
                        topic.completed ? 'line-through text-grey' : 'text-ink'
                      }`}
                    >
                      {topic.title}
                    </span>
                  </label>
                  <span className="t-12 katalon-text shrink-0">Katalon</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onNavigate('qa')}
              className="text-link"
            >
              Buka semua roadmap
            </button>
          </div>

          {/* Right (5 cols): Subtes Score Bars */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <h2 className="t-28">
              {!latestTryout
                ? 'Ringkasan skor subtes SKD'
                : hasSubtesDeficit
                ? 'Ada subtes yang perlu dikejar'
                : 'Progres skor subtes terakhir'}
            </h2>

            <div className="flex flex-col gap-5">
              {[
                {
                  name: 'TWK',
                  score: twkScore,
                  max: 150,
                  pg: 65,
                  diff: twkDiff,
                },
                {
                  name: 'TIU',
                  score: tiuScore,
                  max: 175,
                  pg: 80,
                  diff: tiuDiff,
                },
                {
                  name: 'TKP',
                  score: tkpScore,
                  max: 225,
                  pg: 166,
                  diff: tkpDiff,
                },
              ].map((sub) => {
                const widthPct = Math.min(100, Math.round((sub.score / sub.max) * 100));
                const pgPct = Math.round((sub.pg / sub.max) * 100);
                const passed = sub.diff >= 0;

                return (
                  <div key={sub.name} className="flex flex-col gap-2">
                    <div className="flex justify-between items-baseline gap-3">
                      <span className="t-14 tabular">
                        {sub.name} {sub.score} dari {sub.max}
                      </span>
                      <span className="inline-flex items-center gap-2 text-sm font-medium">
                        <span
                          className={`w-[11px] h-[11px] rounded-[2px] inline-block ${
                            passed ? 'bg-ink' : 'mark hatched'
                          }`}
                        />
                        <span>
                          {!latestTryout
                            ? 'Belum diisi'
                            : passed
                            ? `Lolos, lebih ${sub.diff}`
                            : `Belum lolos, kurang ${Math.abs(sub.diff)}`}
                        </span>
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className={`bar-fill ${passed ? 'solid' : 'hatched'}`}
                        style={{ width: `${widthPct}%` }}
                      />
                      <div className="pg-tick" style={{ left: `${pgPct}%` }}>
                        <span className="pg-note">Batas {sub.pg}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="t-14 muted">
              {latestTryout
                ? `${latestTryout.title}${
                    latestTryout.source === 'external'
                      ? ` (${latestTryout.platform || 'Eksternal'})`
                      : ''
                  } — Total ${latestTryout.totalScore} / ${latestTryout.maxScore}.`
                : 'Kerjakan simulasi Try Out untuk melihat pemetaan skor TWK, TIU, dan TKP.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('cpns')}
              className="text-link"
            >
              Lihat tabel skor
            </button>
          </div>
        </section>

        {/* SECTION C: LAMARAN KERJA */}
        <section className="flex flex-col gap-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="t-28">
              Lamaran kerja: {jobs.length} total, {jobCounts.offering} offering
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="pipeline-bar">
              {totalPipeline === 0 ? (
                <div className="pipe-seg w-full" style={{ background: 'var(--empty)' }} />
              ) : (
                <>
                  <div
                    className="pipe-seg"
                    style={{
                      width: `${(jobCounts.applied / safeDenom) * 100}%`,
                      background: 'var(--step-1)',
                    }}
                  />
                  <div
                    className="pipe-seg"
                    style={{
                      width: `${(jobCounts.tes / safeDenom) * 100}%`,
                      background: 'var(--step-2)',
                    }}
                  />
                  <div
                    className="pipe-seg"
                    style={{
                      width: `${(jobCounts.wawancara / safeDenom) * 100}%`,
                      background: 'var(--step-3)',
                    }}
                  />
                  <div
                    className="pipe-seg"
                    style={{
                      width: `${(jobCounts.offering / safeDenom) * 100}%`,
                      background: 'var(--step-4)',
                    }}
                  />
                </>
              )}
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="flex flex-wrap items-baseline gap-6 t-14 tabular">
                <span>
                  <strong>{jobCounts.applied}</strong> Applied
                </span>
                <span>
                  <strong>{jobCounts.tes}</strong> Tes
                </span>
                <span>
                  <strong>{jobCounts.wawancara}</strong> Wawancara
                </span>
                <span>
                  <strong>{jobCounts.offering}</strong> Offering
                </span>
              </div>
              <div className="flex items-baseline gap-5 t-12 muted tabular">
                <span>{tesConversion}% lanjut ke tes</span>
                <span>{offeringConversion}% wawancara jadi offering</span>
              </div>
            </div>
          </div>

          {recentJobs.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Perusahaan
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Posisi
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Tahap
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Portal
                    </th>
                    <th className="text-right text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Tanggal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recentJobs.map((job) => {
                    const step = STAGE_INDEX[job.status] ?? 1;
                    return (
                      <tr key={job.id}>
                        <td className="py-3.5 text-sm font-semibold border-b border-hairline">
                          {job.company}
                        </td>
                        <td className="py-3.5 text-sm border-b border-hairline">
                          {job.position}
                        </td>
                        <td className="py-3.5 text-sm border-b border-hairline">
                          <div className="stage-track">
                            {[1, 2, 3, 4].map((dotIdx) => (
                              <React.Fragment key={dotIdx}>
                                <span
                                  className={`stage-dot ${
                                    step >= dotIdx ? 'filled' : ''
                                  }`}
                                />
                                {dotIdx < 4 && (
                                  <span
                                    className={`stage-line ${
                                      step > dotIdx ? 'filled' : ''
                                    }`}
                                  />
                                )}
                              </React.Fragment>
                            ))}
                            <span className="t-12 muted ml-2">
                              {STAGE_LABEL[job.status] || job.status}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 text-sm muted border-b border-hairline">
                          {job.portal || '-'}
                        </td>
                        <td className="py-3.5 text-sm tabular muted text-right border-b border-hairline">
                          {job.appliedDate}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center gap-5">
            <button type="button" onClick={onQuickAddJob} className="btn btn-lime">
              Tambah lamaran
            </button>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-link"
            >
              Lihat semua lamaran
            </button>
          </div>
        </section>

        {/* SECTION D: LANJUTKAN */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-12 pt-6 border-t border-hairline">
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="t-14 tabular">
                {latestAnyQuiz
                  ? `${latestAnyQuiz.title}${
                      latestAnyQuiz.source === 'external' && latestAnyQuiz.platform
                        ? ` (${latestAnyQuiz.platform})`
                        : ''
                    }: ${latestAnyQuiz.totalScore} dari ${latestAnyQuiz.maxScore}`
                  : 'Belum ada riwayat kuis atau Try Out selesai'}
              </span>
              <button
                type="button"
                onClick={() =>
                  latestBook ? onOpenBook(latestBook.id) : onNavigate('library')
                }
                className="text-link shrink-0"
              >
                {latestBook ? 'Lanjut baca' : 'Buka perpustakaan'}
              </button>
            </div>
            <div className="thin-progress">
              <div
                className="thin-progress-fill"
                style={{ width: `${bookProgress}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="t-14 tabular">
                {latestAnyQuiz
                  ? `${latestAnyQuiz.title}: ${latestAnyQuiz.totalScore} dari ${latestAnyQuiz.maxScore}`
                  : 'Belum ada riwayat kuis atau Try Out selesai'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('cpns')}
                className="text-link shrink-0"
              >
                Buka kuis
              </button>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}