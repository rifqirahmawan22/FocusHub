import React, { useMemo } from 'react';
import { db } from '../../db/database';
import { getDaysRemaining, formatTargetDate } from '../../utils/dateUtils';
import { SKD_RULES } from '../cpns-quiz/skdCurriculum';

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
  qaTopics = [],
  jobs = [],
  quizHistory = [],
  pdfBooks = [],
  onNavigate,
  onStartDailyQuiz,
  onTriggerFocus,
  onQuickAddJob,
  onOpenBook,
}) {
  const daysLeft = getDaysRemaining(targets?.cpnsDate);
  const displayDays = daysLeft !== null ? Math.max(0, daysLeft) : 46;
  const totalWindow = 118;
  const currentDayNum = Math.max(1, Math.min(totalWindow, totalWindow - displayDays));

  const qaDaysLeft = getDaysRemaining(targets?.qaDate);
  const completedQa = qaTopics.filter((t) => t.completed).length;
  const totalQa = qaTopics.length || 17;

  // Latest tryout / quiz from Dexie quizHistory
  const tryouts = useMemo(
    () => quizHistory.filter((h) => h.mode === 'tryout' || h.maxScore === 550),
    [quizHistory]
  );
  const latestTryout = tryouts[0] || quizHistory[0] || null;

  // Subtest scores (fallback to 0 if no history yet)
  const twkScore = latestTryout ? latestTryout.twkScore || 0 : 0;
  const tiuScore = latestTryout ? latestTryout.tiuScore || 0 : 0;
  const tkpScore = latestTryout ? latestTryout.tkpScore || 0 : 0;

  const twkDiff = twkScore - SKD_RULES.TWK.passingGrade;
  const tiuDiff = tiuScore - SKD_RULES.TIU.passingGrade;
  const tkpDiff = tkpScore - SKD_RULES.TKP.passingGrade;

  // Weakest subtest message for Hero Right
  const weakestMessage = useMemo(() => {
    if (!latestTryout) {
      return 'Belum ada riwayat Try Out. Mulai latihan 10 soal atau Try Out 110 soal untuk memetakan skor Anda.';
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

  // Ribbon 118 cells
  const ribbonCells = useMemo(() => {
    const cells = [];
    for (let i = 0; i < totalWindow; i++) {
      if (i === currentDayNum - 1) {
        cells.push({ type: 'today', key: i });
      } else if (i === totalWindow - 1) {
        cells.push({ type: 'finish', key: i });
      } else if (i < currentDayNum - 1) {
        // Subtle deterministic pattern weighted by streak
        const hasStreak = (streak?.count || 0) > 0;
        const step = hasStreak ? ((i * 7 + 3) % 5) : (i % 6 === 0 ? 1 : 0);
        cells.push({ type: `s${step}`, key: i });
      } else {
        cells.push({ type: 'future', key: i });
      }
    }
    return cells;
  }, [currentDayNum, streak?.count]);

  // Tryout bars positioned across the ribbon
  const tryoutBars = useMemo(() => {
    const list = [...tryouts].slice(0, 8).reverse();
    return list.map((item, idx) => {
      const pct = Math.min(100, Math.max(10, Math.round((item.totalScore / 550) * 100)));
      const heightPx = Math.round((pct / 100) * 110);
      const leftPct = 14 + idx * 7;
      const isLast = idx === list.length - 1;
      const passed = item.totalScore >= 311;
      const barClass = !passed ? 'hatched' : isLast ? 'solid' : 'mid';
      return {
        id: item.id,
        score: item.totalScore,
        heightPx,
        leftPct,
        barClass,
      };
    });
  }, [tryouts]);

  // Katalon 36 segments
  const katalonFilledCount = Math.round((completedQa / Math.max(1, totalQa)) * 36);

  // Today's interactive checklist from QA topics
  const checklistTopics = qaTopics.slice(0, 6);
  const checklistDone = checklistTopics.filter((t) => t.completed).length;

  const handleToggleChecklistTopic = async (topic) => {
    await db.qaTopics.update(topic.id, {
      completed: !topic.completed,
      updatedAt: new Date().toISOString(),
    });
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

  // Latest book & quiz
  const latestBook = [...pdfBooks].sort(
    (a, b) => new Date(b.lastReadAt || b.createdAt) - new Date(a.lastReadAt || a.createdAt)
  )[0];
  const bookProgress =
    latestBook && latestBook.totalPages > 0
      ? Math.round(((latestBook.currentPage || 1) / latestBook.totalPages) * 100)
      : 0;

  return (
    <>
      {/* HERO BAND */}
      <section className="hero-band">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="countdown-line">
              <span className="t-28">Tersisa</span>
              <span className="t-200 countdown-num">{displayDays}</span>
              <span className="t-48">hari</span>
            </div>
            <p className="t-17 tabular">
              {targets?.cpnsTitle || 'SKD CPNS'}, {formatTargetDate(targets?.cpnsDate)}. Hari ke-
              {currentDayNum} dari {totalWindow}.
            </p>
          </div>

          <div className="hero-right">
            <div className="hero-actions">
              <button type="button" onClick={onStartDailyQuiz} className="btn btn-lime">
                Mulai latihan 10 soal
              </button>
              <button type="button" onClick={onTriggerFocus} className="btn btn-outline-light">
                Mode fokus 25 menit
              </button>
            </div>
            <p className="t-14">{weakestMessage}</p>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT ON GROUND */}
      <main className="daun-container py-14 pb-20 flex flex-col gap-14">
        {/* LINTASAN RIBBON + KATALON TRACK */}
        <section className="ribbon-block">
          <div className="flex flex-col gap-2.5 w-full">
            <div className="tryout-band">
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
                  >
                    <span className="tryout-val">{bar.score}</span>
                  </div>
                ))
              )}
            </div>

            <div className="ribbon-grid" aria-label="Lintasan persiapan CPNS">
              {ribbonCells.map((cell) => (
                <div key={cell.key} className={`day-cell ${cell.type}`} />
              ))}
            </div>

            <div className="flex items-baseline justify-between gap-4">
              <span className="t-12 muted tabular">
                Streak {streak?.count || 0} hari · Total sesi fokus:{' '}
                {streak?.totalFocusSessions || 0}. Batang = skor total try out.
              </span>
              <span className="t-12 font-bold tabular">SKD</span>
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
                {checklistDone} dari {checklistTopics.length} selesai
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
                : tkpDiff < 0
                ? 'TKP perlu dikejar ke batas lolos'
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
                ? `${latestTryout.title} — Total ${latestTryout.totalScore} / ${latestTryout.maxScore}.`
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
                {latestBook
                  ? `${latestBook.title}, halaman ${latestBook.currentPage || 1} dari ${
                      latestBook.totalPages || 1
                    }`
                  : 'Belum ada modul PDF atau Markdown di perpustakaan'}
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
                {latestTryout
                  ? `${latestTryout.title}: ${latestTryout.totalScore} dari ${latestTryout.maxScore}`
                  : 'Belum ada riwayat Try Out selesai'}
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
