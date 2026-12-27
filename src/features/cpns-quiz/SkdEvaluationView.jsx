import React, { useState, useMemo } from 'react';
import { SKD_RULES, evaluateSkdAnswers } from './skdCurriculum';
import { sanitizeSvgMarkup } from '../../services/geminiQuiz';
import { formatSecondsToMMSS } from '../../utils/dateUtils';
import MathText from '../../components/ui/MathText';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function SkdEvaluationView({
  title,
  questions = [],
  userAnswers = {},
  durationSeconds = 0,
  onRetryOffline,
  onBack,
}) {
  const [filterTab, setFilterTab] = useState('ALL');

  const evalResult = useMemo(
    () => evaluateSkdAnswers(questions, userAnswers),
    [questions, userAnswers]
  );

  const visibleItems = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q, idx }) => {
        if (!q) return false;
        const subtes = q.subtes || q.category || 'TWK';
        if (filterTab === 'WRONG') {
          if (subtes === 'TKP') {
            const ans = userAnswers[idx];
            const pts =
              ans !== undefined && Array.isArray(q.tkpScores) ? q.tkpScores[ans] : 0;
            return pts < 5;
          }
          return userAnswers[idx] !== q.correctIndex;
        }
        if (filterTab === 'TWK' || filterTab === 'TIU' || filterTab === 'TKP') {
          return subtes === filterTab;
        }
        return true;
      });
  }, [questions, userAnswers, filterTab]);

  const isFullTryout = evalResult.maxScore === 550;
  const totalDeficit = Math.max(0, 311 - evalResult.totalScore);

  return (
    <>
      {/* A. HERO: full-bleed Daun hero band */}
      <section className="hero-band cpns-fullbleed -mt-8">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="t-200">{evalResult.totalScore}</div>
            <p className="t-17 tabular">dari {evalResult.maxScore}</p>
          </div>
          <div className="hero-right">
            <h1 className="t-48">
              {evalResult.isPassedPG
                ? 'Lolos passing grade SKD'
                : isFullTryout
                ? `Belum lolos, kurang ${totalDeficit} poin dari batas 311`
                : 'Belum memenuhi passing grade di salah satu subtes'}
            </h1>
            <p className="t-17 tabular">
              {title} · Waktu mengerjakan{' '}
              <span className="font-bold" style={{ color: 'var(--lime)' }}>
                {formatSecondsToMMSS(durationSeconds || 0)}
              </span>
            </p>
            <div className="hero-actions">
              {onRetryOffline && (
                <button type="button" onClick={onRetryOffline} className="btn btn-lime">
                  {isFullTryout ? 'Ulangi try out' : 'Ulangi latihan'}
                </button>
              )}
              <button type="button" onClick={onBack} className="btn btn-outline-light">
                Kembali ke latihan
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="py-14 flex flex-col gap-14">
        {/* B. SECTION "Skor per subtes" */}
        <section className="cpns-sec-grid">
          <div className="cpns-sec-title">
            <h2 className="t-28">Skor per subtes</h2>
          </div>

          <div className="cpns-sec-body">
            <div className="border-t border-b border-hairline">
              {[
                evalResult.twkCount > 0 && {
                  code: 'TWK',
                  name: 'Tes Wawasan Kebangsaan',
                  count: evalResult.twkCount,
                  score: evalResult.twkScore,
                  max: evalResult.twkMax,
                  pg:
                    evalResult.twkCount === 30
                      ? SKD_RULES.TWK.passingGrade
                      : Math.round((evalResult.twkMax * 65) / 150),
                  passed: evalResult.twkPassed,
                },
                evalResult.tiuCount > 0 && {
                  code: 'TIU',
                  name: 'Tes Intelegensia Umum',
                  count: evalResult.tiuCount,
                  score: evalResult.tiuScore,
                  max: evalResult.tiuMax,
                  pg:
                    evalResult.tiuCount === 35
                      ? SKD_RULES.TIU.passingGrade
                      : Math.round((evalResult.tiuMax * 80) / 175),
                  passed: evalResult.tiuPassed,
                },
                evalResult.tkpCount > 0 && {
                  code: 'TKP',
                  name: 'Tes Karakteristik Pribadi',
                  count: evalResult.tkpCount,
                  score: evalResult.tkpScore,
                  max: evalResult.tkpMax,
                  pg:
                    evalResult.tkpCount === 45
                      ? SKD_RULES.TKP.passingGrade
                      : Math.round((evalResult.tkpMax * 166) / 225),
                  passed: evalResult.tkpPassed,
                },
              ]
                .filter(Boolean)
                .map((sub) => {
                  const pct =
                    sub.max > 0 ? Math.min(100, Math.round((sub.score / sub.max) * 100)) : 0;
                  const pgPct = sub.max > 0 ? Math.round((sub.pg / sub.max) * 100) : 0;
                  const diff = sub.pg - sub.score;
                  return (
                    <div
                      key={sub.code}
                      className="cpns-subtes-row !pl-0 !cursor-default"
                    >
                      <span className="t-48">{sub.code}</span>
                      <div>
                        <div className="text-[17px] font-semibold">{sub.name}</div>
                        <div className="t-14 muted tabular">
                          {sub.count} soal, skor maks {sub.max}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <div className="t-12 tabular">
                          {sub.score} dari {sub.max}
                        </div>
                        <div className="bar-track">
                          <div
                            className={`bar-fill ${sub.passed ? 'solid' : 'hatched'}`}
                            style={{ width: `${pct}%` }}
                          />
                          <div className="pg-tick" style={{ left: `${pgPct}%` }}>
                            <span className="pg-note">Batas {sub.pg}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 text-sm tabular">
                        {sub.passed ? (
                          <span className="w-3.5 h-3.5 bg-ink inline-flex items-center justify-center shrink-0">
                            <svg width="9" height="8" viewBox="0 0 12 10" fill="none">
                              <path
                                d="M1.5 5L4.5 8L10.5 2"
                                stroke="var(--check-tick)"
                                strokeWidth="2"
                                strokeLinecap="square"
                              />
                            </svg>
                          </span>
                        ) : (
                          <span className="w-3.5 h-3.5 mark hatched inline-block shrink-0" />
                        )}
                        <span>
                          {sub.passed
                            ? 'Lolos'
                            : `Belum lolos, kurang ${Math.max(1, diff)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </section>

        {/* C. SECTION "Kunci jawaban dan pembahasan" */}
        <section className="cpns-sec-grid">
          <div className="cpns-sec-title">
            <h2 className="t-28">Kunci jawaban dan pembahasan</h2>
          </div>

          <div className="cpns-sec-body">
            <div
              className="flex flex-wrap items-center gap-7 border-b border-hairline"
              role="tablist"
            >
              {[
                { id: 'ALL', label: `Semua (${questions.length})` },
                ...(evalResult.twkCount > 0 ? [{ id: 'TWK', label: 'TWK' }] : []),
                ...(evalResult.tiuCount > 0 ? [{ id: 'TIU', label: 'TIU' }] : []),
                ...(evalResult.tkpCount > 0 ? [{ id: 'TKP', label: 'TKP' }] : []),
                { id: 'WRONG', label: 'Belum maksimal' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === tab.id}
                  onClick={() => setFilterTab(tab.id)}
                  className={`pb-3 -mb-[1px] text-sm font-medium border-b-[3px] ${
                    filterTab === tab.id
                      ? 'border-ink text-ink font-bold'
                      : 'border-transparent text-grey hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-6 t-12 muted">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 mark hatched inline-block" />
                Jawaban Anda (arsir)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 bg-ink inline-block" />
                Kunci jawaban (kontras)
              </span>
            </div>

            <div className="flex flex-col">
              {visibleItems.length === 0 ? (
                <div className="py-10 text-sm muted border-t border-b border-hairline">
                  {filterTab === 'WRONG'
                    ? 'Semua jawaban pada sesi ini sudah maksimal. Mantap!'
                    : 'Tidak ada soal pada filter ini.'}
                </div>
              ) : (
                visibleItems.map(({ q, idx }) => {
                  const userAns = userAnswers[idx];
                  const subtes = q.subtes || q.category || 'TWK';
                  const isTkp = subtes === 'TKP';
                  const tkpPointsEarned =
                    isTkp && userAns !== undefined && Array.isArray(q.tkpScores)
                      ? q.tkpScores[userAns]
                      : userAns === q.correctIndex
                      ? 5
                      : 0;
                  const isCorrect = userAns === q.correctIndex;
                  const cleanSvgSoal = sanitizeSvgMarkup(q.svg_soal, '0 0 320 120');
                  const cleanedOpsiSvgs = Array.isArray(q.opsi_svg)
                    ? q.opsi_svg.slice(0, 5).map((svg) => sanitizeSvgMarkup(svg, '0 0 80 80'))
                    : [];
                  const hasOpsiSvg =
                    cleanedOpsiSvgs.length === 5 && cleanedOpsiSvgs.every(Boolean);
                  const safeOptions = Array.isArray(q.options) ? q.options : [];

                  return (
                    <article
                      key={idx}
                      className="py-8 first:pt-2 border-b border-hairline last:border-b-0 flex flex-col gap-5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <div className="flex flex-wrap items-baseline gap-3.5">
                          <span className="t-28 tabular">Soal {idx + 1}</span>
                          <span className="t-14 muted">
                            {subtes}, {q.sub_materi || q.subtopic || subtes}
                          </span>
                          {q.referensi && (
                            <span className="t-12 px-2 py-0.5 rounded border border-hairline text-grey">
                              {q.referensi}
                            </span>
                          )}
                        </div>

                        <div className="text-sm font-semibold tabular">
                          {isTkp
                            ? `Poin Anda: ${userAns !== undefined ? tkpPointsEarned : 0} / 5`
                            : isCorrect
                            ? 'Benar (+5)'
                            : userAns === undefined
                            ? 'Kosong (0)'
                            : 'Salah (0)'}
                        </div>
                      </div>

                      <div className="t-17 max-w-[68ch] whitespace-pre-line">
                        <MathText text={q.question || ''} />
                      </div>

                      {cleanSvgSoal && (
                        <div
                          className="flex justify-center rounded border border-hairline bg-white p-3 overflow-x-auto max-w-[68ch]"
                          dangerouslySetInnerHTML={{ __html: cleanSvgSoal }}
                        />
                      )}

                      <div
                        className={
                          hasOpsiSvg
                            ? 'grid grid-cols-2 sm:grid-cols-5 gap-2 border-t border-b border-hairline py-3'
                            : 'border-t border-b border-hairline'
                        }
                      >
                        {safeOptions.map((opt, oIdx) => {
                          const isRightOpt = oIdx === q.correctIndex;
                          const isUserOpt = oIdx === userAns;
                          const tkpScoreOpt =
                            isTkp && Array.isArray(q.tkpScores) ? q.tkpScores[oIdx] : null;
                          const cleanOpsiSvg = hasOpsiSvg ? cleanedOpsiSvgs[oIdx] : '';

                          return (
                            <div
                              key={oIdx}
                              className={`eval-option-row ${hasOpsiSvg ? 'is-svg' : ''} ${
                                isRightOpt ? 'is-correct' : ''
                              } ${isUserOpt ? 'is-user' : ''}`}
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                {/* Huruf: diarsir bila ini jawaban pengguna */}
                                <span className={`eval-letter ${isUserOpt ? 'hatched' : ''}`}>
                                  <span>{OPTION_LETTERS[oIdx]}</span>
                                </span>
                                {cleanOpsiSvg ? (
                                  <div
                                    className="w-24 h-24 max-w-full rounded bg-white p-1 border border-hairline [&>svg]:w-full [&>svg]:h-full"
                                    dangerouslySetInnerHTML={{ __html: cleanOpsiSvg }}
                                  />
                                ) : (
                                  <span className="t-14">
                                    <MathText text={opt} />
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3 shrink-0 text-[13px] font-semibold">
                                {isUserOpt && <span>Jawaban Anda</span>}
                                {isRightOpt && (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3 h-3 bg-current inline-block" />
                                    Kunci
                                  </span>
                                )}
                                {tkpScoreOpt !== null && (
                                  <span className="tabular opacity-70">Poin {tkpScoreOpt}</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="border-l-2 border-ink pl-4 flex flex-col gap-2">
  <div className="text-sm font-bold uppercase tracking-wider text-grey">
    Pembahasan &amp; Cara Cepat
  </div>
  <div className="text-lg leading-relaxed max-w-[66ch] whitespace-pre-line">
    <MathText text={q.pembahasan || q.explanation || ''} />
  </div>
</div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}