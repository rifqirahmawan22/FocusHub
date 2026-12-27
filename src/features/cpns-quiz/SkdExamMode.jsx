import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { formatSecondsToMMSS } from '../../utils/dateUtils';
import { sanitizeSvgMarkup } from '../../utils/svgUtils';
import MathText from '../../components/ui/MathText';
import { Moon, Sun } from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function SkdExamMode({
  title,
  questions = [],
  durationSeconds = 0,
  onSubmit,
  onExit,
  theme = 'light',
  onToggleTheme,
}) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flagged, setFlagged] = useState({});
  const [gridFilter, setGridFilter] = useState('ALL');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const answersRef = useRef(answers);
  const accumulatedMsRef = useRef(0);
  const runStartedAtRef = useRef(Date.now());
  const submittedRef = useRef(false);
  const onSubmitRef = useRef(onSubmit);
  answersRef.current = answers;
  onSubmitRef.current = onSubmit;

  const syncElapsed = useCallback(() => {
    const activeMs =
      runStartedAtRef.current !== null ? Date.now() - runStartedAtRef.current : 0;
    const elapsed = Math.floor((accumulatedMsRef.current + activeMs) / 1000);
    setElapsedSeconds(elapsed);
    return elapsed;
  }, []);

  const finish = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const elapsed = syncElapsed();
    onSubmitRef.current?.(
      answersRef.current,
      durationSeconds > 0 ? Math.min(elapsed, durationSeconds) : elapsed
    );
  }, [durationSeconds, syncElapsed]);

  const togglePause = useCallback(() => {
    if (!isPaused) {
      if (runStartedAtRef.current !== null) {
        accumulatedMsRef.current += Date.now() - runStartedAtRef.current;
        runStartedAtRef.current = null;
      }
      syncElapsed();
      setIsPaused(true);
    } else {
      runStartedAtRef.current = Date.now();
      setIsPaused(false);
    }
  }, [isPaused, syncElapsed]);

  // Timer berbasis timestamp (tanpa drift & berhenti penuh saat dijeda)
  useEffect(() => {
    if (isPaused) return undefined;
    if (runStartedAtRef.current === null) runStartedAtRef.current = Date.now();
    const id = setInterval(() => {
      const elapsed = syncElapsed();
      if (durationSeconds > 0 && elapsed >= durationSeconds) {
        clearInterval(id);
        finish();
      }
    }, 500);
    return () => clearInterval(id);
  }, [isPaused, durationSeconds, finish, syncElapsed]);

  // Cegah tutup/refresh tab tanpa sengaja
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = String(e.key).toUpperCase();
      if (key === 'P') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (isPaused) return;

      const q = questions[currentIdx];
      if (!q) return;
      const letterIdx = OPTION_LETTERS.indexOf(key);
      const numIdx = ['1', '2', '3', '4', '5'].indexOf(key);
      const chosen = letterIdx !== -1 ? letterIdx : numIdx;

      if (chosen !== -1 && Array.isArray(q.options) && q.options[chosen] !== undefined) {
        setAnswers((prev) => ({ ...prev, [currentIdx]: chosen }));
      } else if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIdx, questions, isPaused, togglePause]);

  const filteredIndices = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => gridFilter === 'ALL' || (q?.subtes || q?.category) === gridFilter);
  }, [questions, gridFilter]);

  const currentQ = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;

  const handleManualSubmit = () => {
    const unanswered = questions.length - answeredCount;
    if (
      unanswered > 0 &&
      !window.confirm(`Masih ada ${unanswered} soal belum dijawab. Kirim sekarang?`)
    ) {
      return;
    }
    finish();
  };

  const handleExit = () => {
    if (
      answeredCount > 0 &&
      !window.confirm('Keluar dari sesi? Semua jawaban yang sudah dipilih akan hilang.')
    ) {
      return;
    }
    onExit?.();
  };

  if (!currentQ) {
    return (
      <div className="min-h-screen bg-ground text-ink flex items-center justify-center p-8">
        <div className="flex flex-col items-start gap-4 max-w-md">
          <h1 className="t-28">Soal tidak tersedia</h1>
          <p className="t-14 muted">Paket ini tidak berisi soal yang bisa dibaca.</p>
          <button type="button" onClick={onExit} className="btn btn-lime">
            Kembali
          </button>
        </div>
      </div>
    );
  }

  const options = Array.isArray(currentQ.options) ? currentQ.options : [];
  const secondsLeft = durationSeconds > 0 ? Math.max(0, durationSeconds - elapsedSeconds) : 0;
  const isUrgent = durationSeconds > 0 && secondsLeft <= 300 && !isPaused;
  const currentSubtes = currentQ.subtes || currentQ.category || 'TWK';
  const cleanSvgSoal = sanitizeSvgMarkup(currentQ.svg_soal);
  const hasOpsiSvg = Array.isArray(currentQ.opsi_svg) && currentQ.opsi_svg.length === 5;

  return (
    <div className="min-h-screen bg-ground text-ink flex flex-col">
      <header className="sticky top-0 z-20 min-h-16 py-2 bg-ground border-b border-hairline flex items-center">
        <div className="daun-container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-4 min-w-0">
            <span className="t-28 shrink-0">{currentSubtes}</span>
            <span className="t-14 truncate">{title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {durationSeconds > 0 ? (
              <div
                className={`px-3.5 py-1.5 rounded inline-flex items-baseline gap-2.5 ${
                  isPaused
                    ? 'border-2 border-ink bg-ground text-ink'
                    : isUrgent
                    ? 'bg-lime text-[#0F1A12] border-2 border-ink'
                    : 'bg-ink text-ground'
                }`}
              >
                <span className="t-28 tabular">{formatSecondsToMMSS(secondsLeft)}</span>
                <span className="t-12">{isPaused ? 'dijeda' : 'sisa waktu'}</span>
              </div>
            ) : (
              <div className="px-3.5 py-1.5 rounded border border-hairline inline-flex items-baseline gap-2">
                <span className="t-28 tabular">{formatSecondsToMMSS(elapsedSeconds)}</span>
                <span className="t-12 muted">{isPaused ? 'dijeda' : 'tanpa batas'}</span>
              </div>
            )}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="icon-btn"
                aria-label="Ganti tema"
                title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
              >
                {theme === 'dark' ? (
                  <Sun className="h-[18px] w-[18px]" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={togglePause}
              className="btn btn-outline-ink btn-sm"
              title="Jeda / lanjut waktu (shortcut: P)"
            >
              {isPaused ? 'Lanjut' : 'Jeda waktu'}
            </button>

            <button type="button" onClick={handleManualSubmit} className="btn btn-lime btn-sm">
              Selesai ({answeredCount}/{questions.length})
            </button>
          </div>
        </div>
      </header>

      {isPaused ? (
        <main className="daun-container flex-1 flex items-center justify-center py-16">
          <div className="max-w-md w-full border-2 border-ink bg-ground p-8 flex flex-col gap-5 text-center">
            <h1 className="t-48">Waktu dijeda</h1>
            <p className="t-14 muted">
              Soal disembunyikan sementara agar fokus tetap terjaga. Silakan sholat atau istirahat sejenak.
            </p>
            <div className="border-t border-b border-hairline py-4 flex justify-around tabular">
              <div>
                <div className="t-28">
                  {formatSecondsToMMSS(durationSeconds > 0 ? secondsLeft : elapsedSeconds)}
                </div>
                <div className="t-12 muted">{durationSeconds > 0 ? 'Sisa waktu' : 'Berjalan'}</div>
              </div>
              <div>
                <div className="t-28">
                  {answeredCount}/{questions.length}
                </div>
                <div className="t-12 muted">Terjawab</div>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <button type="button" onClick={togglePause} className="btn btn-lime w-full">
                Lanjutkan ujian (P)
              </button>
              <button type="button" onClick={handleExit} className="text-link mx-auto">
                Batalkan dan kembali
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="daun-container py-10 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <section className="lg:col-span-8 flex flex-col gap-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="t-48 tabular">Soal {currentIdx + 1}</h1>
                  <span className="t-14 muted tabular">dari {questions.length}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="t-14 font-semibold">
                    {currentSubtes}, {currentQ.sub_materi || currentQ.subtopic || currentSubtes}
                  </span>
                  {currentQ.referensi && (
                    <span className="t-12 px-2.5 py-0.5 rounded border border-hairline text-grey">
                      {currentQ.referensi}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setFlagged((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }))
                }
                className={`btn btn-outline-ink btn-sm cpns-flag-btn ${
                  flagged[currentIdx] ? 'active' : ''
                }`}
              >
                <span className="w-3 h-3 border border-current inline-block mark hatched" />
                <span>{flagged[currentIdx] ? 'Ditandai ragu' : 'Tandai ragu'}</span>
              </button>
            </div>

            <div className="t-17 max-w-[68ch] whitespace-pre-line">
              <MathText text={currentQ.question} />
            </div>

            {cleanSvgSoal && (
              <div
                className="flex justify-center rounded border border-hairline bg-white p-4 overflow-x-auto max-w-[68ch]"
                dangerouslySetInnerHTML={{ __html: cleanSvgSoal }}
              />
            )}

            <div
              className={
                hasOpsiSvg
                  ? 'grid grid-cols-2 sm:grid-cols-5 gap-3 border-t border-b border-hairline py-4'
                  : 'border-t border-b border-hairline'
              }
              role="radiogroup"
              aria-label="Pilihan jawaban"
            >
              {options.map((opt, oIdx) => {
                const isSelected = answers[currentIdx] === oIdx;
                const cleanOpsiSvg = hasOpsiSvg ? sanitizeSvgMarkup(currentQ.opsi_svg[oIdx]) : '';

                if (hasOpsiSvg) {
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: oIdx }))}
                      className={`flex flex-col items-center gap-2 p-3 border transition-colors ${
                        isSelected
                          ? 'bg-ink text-ground border-ink'
                          : 'border-hairline hover:border-ink'
                      }`}
                    >
                      <span
                        className={`cpns-option-letter t-28 ${
                          isSelected ? '!border-ground !text-ground' : ''
                        }`}
                      >
                        {OPTION_LETTERS[oIdx]}
                      </span>
                      {cleanOpsiSvg && (
                        <div
                          className="w-24 h-24 max-w-full rounded bg-white p-1.5 border border-hairline [&>svg]:w-full [&>svg]:h-full"
                          dangerouslySetInnerHTML={{ __html: cleanOpsiSvg }}
                        />
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={oIdx}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: oIdx }))}
                    className={`cpns-option-row w-full text-left ${isSelected ? 'selected' : ''}`}
                  >
                    <span className="cpns-option-letter t-28">{OPTION_LETTERS[oIdx]}</span>
                    <span className="t-17">
                      <MathText text={opt} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-5 pt-2">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="btn btn-outline-ink disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="btn btn-outline-ink"
                  >
                    Selanjutnya
                  </button>
                ) : (
                  <button type="button" onClick={handleManualSubmit} className="btn btn-lime">
                    Selesai dan kirim
                  </button>
                )}
              </div>
              <p className="text-center t-12 muted">
                Tekan A–E untuk menjawab, panah kiri/kanan untuk pindah soal, P untuk jeda waktu.
              </p>
            </div>
          </section>

          <aside className="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-8 flex flex-col gap-5">
            <div className="t-17 tabular font-bold">
              Navigasi soal, {answeredCount} dari {questions.length} terjawab
            </div>

            {questions.length > 30 && (
              <div className="flex items-center gap-5 border-b border-hairline">
                {['ALL', 'TWK', 'TIU', 'TKP'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setGridFilter(tab)}
                    className={`pb-2.5 -mb-[1px] text-sm font-medium border-b-[3px] ${
                      gridFilter === tab
                        ? 'border-ink text-ink font-bold'
                        : 'border-transparent text-grey hover:text-ink'
                    }`}
                  >
                    {tab === 'ALL' ? 'Semua' : tab}
                  </button>
                ))}
              </div>
            )}

            <div className="cpns-nav-grid max-h-[380px] overflow-y-auto p-1">
              {filteredIndices.map(({ idx }) => {
                const isCurrent = idx === currentIdx;
                const isAnswered = answers[idx] !== undefined;
                const isFlagged = flagged[idx];
                const stateClass = isFlagged ? 'ragu' : isAnswered ? 'dijawab' : 'kosong';
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`cpns-q-cell ${stateClass} ${isCurrent ? 'current' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4 pt-1 t-12">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 bg-ink inline-block" />
                Dijawab
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 mark hatched inline-block" />
                Ragu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 border border-grey inline-block" />
                Kosong
              </span>
            </div>

            <button type="button" onClick={handleExit} className="text-link">
              Batalkan dan kembali
            </button>
          </aside>
        </main>
      )}
    </div>
  );
}