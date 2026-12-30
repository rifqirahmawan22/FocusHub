import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { db, recordStreakActivity } from '../../db/database';
import { formatShortDateId } from '../../utils/dateUtils';
import {
  SKD_CURRICULUM,
  SKD_RULES,
  evaluateSkdAnswers,
} from './skdCurriculum';
import {
  generateSubtesDrill,
  generateTryoutAkbar110,
} from '../../services/geminiQuiz';
import SkdExamMode from './SkdExamMode';
import SkdEvaluationView from './SkdEvaluationView';
import { sanitizeQuestions, safeParseJson } from './sessionUtils';

const packageLabel = (category) => {
  if (['TWK', 'TIU', 'TKP'].includes(category)) return category;
  if (category === 'TRYOUT' || category === 'SKD') return 'SKD (TWK, TIU, TKP)';
  return 'TWK & TIU';
};

function formatLongDateId(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getPacketSignature(questions) {
  if (!Array.isArray(questions) || questions.length === 0) return '';
  const first = String(questions[0]?.question || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${questions.length}:${first}`;
}

function isTryoutPacket(item) {
  return (
    item?.mode === 'tryout' ||
    item?.category === 'TRYOUT' ||
    item?.source === 'generated-tryout' ||
    item?.maxScore === 550
  );
}

export default function CpnsQuizView({
  quizzes = [],
  quizHistory = [],
  apiKey,
  quickLaunchRequest,
  onClearQuickLaunch,
  onExamStateChange,
  onOpenSettings,
  theme = 'light',
  onToggleTheme,
}) {
  const [activeSubTab, setActiveSubTab] = useState('drill'); // 'drill' | 'tryout' | 'history'
  const [screenMode, setScreenMode] = useState('home'); // 'home' | 'exam' | 'evaluation'

  // Custom Drill Form
  const [subtes, setSubtes] = useState('TKP');
  const [subMateri, setSubMateri] = useState('ALL');
  const [questionCount, setQuestionCount] = useState(10);
  const [useTimer, setUseTimer] = useState(true);
  const [showAngkaTable, setShowAngkaTable] = useState(false);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [genMode, setGenMode] = useState(null); // 'drill' | 'tryout' | null
  const [genProgress, setGenProgress] = useState(null);
  const [displayPct, setDisplayPct] = useState(0);
  const [genError, setGenError] = useState(null);
  const [partialResult, setPartialResult] = useState(null);

  // Active session state
  const [sessionMeta, setSessionMeta] = useState(null);
  const [evaluationData, setEvaluationData] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const mountedRef = useRef(true);
  const abortRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    onExamStateChange?.(screenMode === 'exam');
  }, [screenMode, onExamStateChange]);

  // Pastikan mode bebas-gangguan dimatikan saat halaman ini ditutup
  useEffect(() => () => onExamStateChange?.(false), [onExamStateChange]);

  // Selalu mulai dari atas saat pindah layar (home / ujian / evaluasi)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screenMode]);

  useEffect(() => {
    setSubMateri('ALL');
  }, [subtes]);

  // Ticker halus: persenan terus naik selama batch Gemini berlangsung
  useEffect(() => {
    if (!isGenerating || !genProgress) return undefined;
    if ((genProgress.percent || 0) >= 100) return undefined;
    const ceiling = Math.max(0, (genProgress.batchEndPct ?? 90) - 4);

    const id = setInterval(() => {
      setDisplayPct((prev) => {
        if (prev >= ceiling) return prev;
        const step = Math.max(1, Math.ceil((ceiling - prev) * 0.12));
        return Math.min(ceiling, prev + step);
      });
    }, 450);
    return () => clearInterval(id);
  }, [isGenerating, genProgress]);

  const tryouts = useMemo(
    () => quizHistory.filter((h) => isTryoutPacket(h)),
    [quizHistory]
  );
  const repeatableTryouts = useMemo(
  () => tryouts.filter((t) => t.source !== 'external'),
  [tryouts]
);

  // Gabungkan paket Try Out di db.quizzes dan riwayat Try Out lama tanpa duplikasi
  const { tryoutBankItems, otherBankItems, tryoutBankTitleBySig, nextTryoutBankNumber } =
    useMemo(() => {
      const generatedQuizzes = quizzes.filter((q) => q.source === 'generated-tryout');
      const others = quizzes.filter((q) => q.source !== 'generated-tryout');

      const mapBySig = new Map();

      // 1. Masukkan yang tersimpan di db.quizzes terlebih dahulu
      generatedQuizzes.forEach((q) => {
        const qs = Array.isArray(q.questions) ? q.questions : [];
        const sig = q.bankSignature || getPacketSignature(qs);
        if (!sig) return;
        mapBySig.set(sig, {
          key: `db-${q.id}`,
          dbId: q.id,
          source: 'generated-tryout',
          category: q.category || 'TRYOUT',
          mode: 'tryout',
          originalTitle: q.title,
          createdAt: q.createdAt,
          questions: qs,
          signature: sig,
          lastScore: q.lastScore ?? null,
          maxScore: qs.length * 5,
        });
      });

      // 2. Masukkan riwayat Try Out lama (urut lama -> baru supaya tanggal generate = kemunculan pertama)
      const histAsc = [...tryouts].sort(
        (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
      );
      histAsc.forEach((h) => {
        const qs = safeParseJson(h?.questionsJson, []);
        if (!Array.isArray(qs) || qs.length === 0) return;
        const sig = getPacketSignature(qs);
        if (!sig) return;

        if (mapBySig.has(sig)) {
          const existing = mapBySig.get(sig);
          existing.lastScore = h.totalScore ?? existing.lastScore;
          existing.maxScore = h.maxScore || existing.maxScore;
          if (new Date(h.createdAt) < new Date(existing.createdAt)) {
            existing.createdAt = h.createdAt;
          }
        } else {
          mapBySig.set(sig, {
            key: `hist-${h.id}`,
            dbId: null,
            source: 'tryout-history',
            category: 'TRYOUT',
            mode: 'tryout',
            originalTitle: h.title,
            createdAt: h.createdAt,
            questions: qs,
            signature: sig,
            lastScore: h.totalScore ?? null,
            maxScore: h.maxScore || qs.length * 5,
          });
        }
      });

      const sorted = [...mapBySig.values()].sort(
        (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
      );
      const titleMap = new Map();
      const numbered = sorted.map((item, idx) => {
        const numberedTitle = `Bank soal ${idx + 1} — ${formatLongDateId(item.createdAt)}`;
        titleMap.set(item.signature, numberedTitle);
        return {
          ...item,
          title: numberedTitle,
        };
      });

      return {
        tryoutBankItems: numbered,
        otherBankItems: others,
        tryoutBankTitleBySig: titleMap,
        nextTryoutBankNumber: numbered.length + 1,
      };
    }, [quizzes, tryouts]);

  const handleCancelGenerate = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setGenMode(null);
    setGenProgress(null);
    setDisplayPct(0);
  };

  const startSession = useCallback(
    ({ mode, title, questions, durationSeconds = 0, perQuestionSeconds = 0 }) => {
      const clean = sanitizeQuestions(questions);
      if (clean.length === 0) {
        setSessionError(
          'Paket soal ini kosong atau formatnya tidak valid, sehingga tidak bisa dibuka.'
        );
        return false;
      }
      setSessionError(null);
      setEvaluationData(null);
      setSessionMeta({
        mode,
        title,
        questions: clean,
        durationSeconds: perQuestionSeconds > 0 ? clean.length * perQuestionSeconds : durationSeconds,
      });
      setScreenMode('exam');
      return true;
    },
    []
  );

  const finishToExam = useCallback(
    async (sessionPayload) => {
      setDisplayPct(100);
      setGenProgress((p) => ({
        ...(p || {}),
        stageLabel: 'Soal siap! Membuka layar ujian CAT...',
        percent: 100,
        generatedCount: sessionPayload.questions.length,
        totalCount: sessionPayload.questions.length,
      }));
      await new Promise((r) => setTimeout(r, 500));
      if (!mountedRef.current) return;
      setIsGenerating(false);
      setGenMode(null);
      setGenProgress(null);
      setDisplayPct(0);
      startSession(sessionPayload);
    },
    [startSession]
  );

  useEffect(() => {
    if (!quickLaunchRequest) return;
    if (quickLaunchRequest.type === 'quick5') {
      const starter = quizzes.find((q) => sanitizeQuestions(q?.questions).length > 0);
      if (starter) {
        startSession({
          mode: 'drill',
          title: 'Kuis Kilat 5 Soal CPNS',
          questions: sanitizeQuestions(starter.questions).slice(0, 5),
          perQuestionSeconds: 90,
        });
      } else {
        setSessionError('Belum ada paket soal offline yang bisa dipakai untuk kuis kilat.');
      }
      onClearQuickLaunch?.();
    } else if (quickLaunchRequest.type === 'daily10') {
      setActiveSubTab('drill');
      onClearQuickLaunch?.();
    }
  }, [quickLaunchRequest, quizzes, startSession, onClearQuickLaunch]);

  const handleExamSubmit = useCallback(
    async (userAnswers, elapsedSeconds) => {
      if (!sessionMeta) return;
      const evalResult = evaluateSkdAnswers(sessionMeta.questions, userAnswers);

      // Tampilkan evaluasi lebih dulu agar tidak pernah terblokir oleh penyimpanan
      setEvaluationData({
        title: sessionMeta.title,
        questions: sessionMeta.questions,
        userAnswers,
        durationSeconds: elapsedSeconds,
        mode: sessionMeta.mode,
      });
      setScreenMode('evaluation');

      try {
        await db.quizHistory.add({
          mode: sessionMeta.mode,
          title: sessionMeta.title,
          createdAt: new Date().toISOString(),
          durationSeconds: elapsedSeconds,
          totalScore: evalResult.totalScore,
          maxScore: evalResult.maxScore,
          twkScore: evalResult.twkScore,
          tiuScore: evalResult.tiuScore,
          tkpScore: evalResult.tkpScore,
          isPassedPG: evalResult.isPassedPG,
          questionsJson: JSON.stringify(sessionMeta.questions),
          userAnswersJson: JSON.stringify(userAnswers),
        });
        await recordStreakActivity({
          source: sessionMeta.mode === 'tryout' ? 'tryout' : 'quiz',
        });
      } catch (err) {
        console.error('Gagal menyimpan riwayat:', err);
        if (mountedRef.current) {
          setSessionError(
            'Hasil sesi terakhir tidak bisa disimpan ke riwayat (penyimpanan browser penuh atau bermasalah).'
          );
        }
      }
    },
    [sessionMeta]
  );

  const handleGenerateDrill = async () => {
    if (isGenerating) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGenError(null);
    setSessionError(null);
    setPartialResult(null);
    setGenMode('drill');
    setIsGenerating(true);
    setDisplayPct(4);
    setGenProgress({
      stageLabel: `Menyusun ${questionCount} soal ${subtes}...`,
      generatedCount: 0,
      totalCount: questionCount,
      percent: 0,
      batchEndPct: questionCount <= 5 ? 95 : Math.round((5 / questionCount) * 100),
    });

    try {
      const res = await generateSubtesDrill({
        apiKey,
        subtes,
        subMateri,
        count: questionCount,
        signal: controller.signal,
        onProgress: (p) => {
          if (!mountedRef.current) return;
          setGenProgress(p);
          setDisplayPct((prev) => Math.max(prev, p.percent || 0));
        },
      });
      if (!mountedRef.current || controller.signal.aborted) return;
      await finishToExam({
        mode: 'drill',
        title: res.title,
        questions: res.questions,
        perQuestionSeconds: useTimer ? 90 : 0,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (!controller.signal.aborted) {
        setGenError(err?.message || 'Gagal membuat soal dari Gemini API.');
        if (Array.isArray(err?.partialQuestions) && err.partialQuestions.length > 0) {
          setPartialResult({
            mode: 'drill',
            title: `Latihan ${subtes} (Parsial ${err.partialQuestions.length} Soal)`,
            questions: err.partialQuestions,
            perQuestionSeconds: useTimer ? 90 : 0,
          });
        }
      }
      setIsGenerating(false);
      setGenMode(null);
      setGenProgress(null);
      setDisplayPct(0);
    }
  };

  const handleGenerateTryout110 = async () => {
    if (isGenerating) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGenError(null);
    setSessionError(null);
    setPartialResult(null);
    setGenMode('tryout');
    setIsGenerating(true);
    setDisplayPct(2);
    setGenProgress({
      stageLabel: 'Memulai penyusunan 110 Soal Try Out Akbar SKD...',
      generatedCount: 0,
      totalCount: 110,
      percent: 0,
      batchEndPct: 9,
    });

    try {
      const res = await generateTryoutAkbar110({
        apiKey,
        signal: controller.signal,
        onProgress: (p) => {
          if (!mountedRef.current) return;
          setGenProgress(p);
          setDisplayPct((prev) => Math.max(prev, p.percent || 0));
        },
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      // Langsung simpan ke Bank Soal offline begitu selesai di-generate
      const nowIso = new Date().toISOString();
      const bankTitle = `Bank soal ${nextTryoutBankNumber} — ${formatLongDateId(nowIso)}`;
      try {
        await db.quizzes.add({
          title: bankTitle,
          category: 'TRYOUT',
          source: 'generated-tryout',
          bankSignature: getPacketSignature(res.questions),
          questionCount: res.questions.length,
          questions: res.questions,
          lastScore: null,
          lastAttemptAt: null,
          createdAt: nowIso,
        });
      } catch (saveErr) {
        console.error('Gagal menyimpan Try Out ke bank soal:', saveErr);
      }

      await finishToExam({
        mode: 'tryout',
        title: bankTitle,
        questions: res.questions,
        durationSeconds: SKD_RULES.TRYOUT_DURATION_SECONDS,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (!controller.signal.aborted) {
        setGenError(err?.message || 'Gagal menyusun Try Out 110 soal.');
        if (Array.isArray(err?.partialQuestions) && err.partialQuestions.length > 0) {
          setPartialResult({
            mode: 'drill',
            title: `Try Out Parsial (${err.partialQuestions.length} Soal)`,
            questions: err.partialQuestions,
            perQuestionSeconds: 55,
          });
        }
      }
      setIsGenerating(false);
      setGenMode(null);
      setGenProgress(null);
      setDisplayPct(0);
    }
  };

  const openOfflinePackage = (quiz) => {
    const isTryout =
      isTryoutPacket(quiz) ||
      (Array.isArray(quiz?.questions) && quiz.questions.length >= 100);
    startSession({
      mode: isTryout ? 'tryout' : 'drill',
      title: quiz?.title || 'Bank Soal',
      questions: quiz?.questions,
      durationSeconds: isTryout ? SKD_RULES.TRYOUT_DURATION_SECONDS : 0,
      perQuestionSeconds: isTryout ? 0 : 90,
    });
  };

  const restartFromHistory = (item) => {
    const isTryout = isTryoutPacket(item);
    const qs = safeParseJson(item?.questionsJson, []);
    const sig = getPacketSignature(qs);
    const displayTitle =
      isTryout && sig && tryoutBankTitleBySig.has(sig)
        ? tryoutBankTitleBySig.get(sig)
        : item?.title || 'Latihan';

    startSession({
      mode: item?.mode || (isTryout ? 'tryout' : 'drill'),
      title: displayTitle,
      questions: qs,
      durationSeconds: isTryout ? SKD_RULES.TRYOUT_DURATION_SECONDS : 0,
      perQuestionSeconds: isTryout ? 0 : 90,
    });
  };

  const openHistoryEvaluation = (item) => {
    // dropInvalid:false menjaga indeks jawaban tersimpan tetap sejajar dengan soal
    const questions = sanitizeQuestions(safeParseJson(item?.questionsJson, []), {
      dropInvalid: false,
    });
    if (questions.length === 0) {
      setSessionError('Data soal pada riwayat ini rusak atau kosong, pembahasan tidak bisa dibuka.');
      return;
    }
    setSessionError(null);
    setEvaluationData({
      title: item.title,
      questions,
      userAnswers: safeParseJson(item.userAnswersJson, {}),
      durationSeconds: item.durationSeconds || 0,
      mode: item.mode,
    });
    setScreenMode('evaluation');
  };

  const handleDeleteHistory = (item) => {
    if (window.confirm(`Hapus riwayat "${item.title}"?`)) {
      db.quizHistory.delete(item.id);
    }
  };

  // Pisahkan Try Out penuh dari latihan subtes agar bar PG 65/80/166 akurat
  const latestTryout = tryouts[0] || null;

  const historyStats = useMemo(() => {
    const highestTryout =
      tryouts.length > 0 ? Math.max(...tryouts.map((t) => t.totalScore || 0)) : 0;
    const avgPercent =
      quizHistory.length > 0
        ? Math.round(
            quizHistory.reduce(
              (sum, h) => sum + (h.maxScore > 0 ? (h.totalScore / h.maxScore) * 100 : 0),
              0
            ) / quizHistory.length
          )
        : 0;
    const passedCount = quizHistory.filter((h) => h.isPassedPG).length;
    return {
      highestTryout,
      avgPercent,
      totalSessions: quizHistory.length,
      passedCount,
    };
  }, [quizHistory, tryouts]);

  if (screenMode === 'exam' && sessionMeta) {
    return (
      <SkdExamMode
        title={sessionMeta.title}
        questions={sessionMeta.questions}
        durationSeconds={sessionMeta.durationSeconds}
        onSubmit={handleExamSubmit}
        onExit={() => setScreenMode('home')}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
    );
  }

  if (screenMode === 'evaluation' && evaluationData) {
    return (
      <SkdEvaluationView
        title={evaluationData.title}
        questions={evaluationData.questions}
        userAnswers={evaluationData.userAnswers}
        durationSeconds={evaluationData.durationSeconds}
        onRetryOffline={() =>
          startSession({
            mode: evaluationData.mode || 'drill',
            title: evaluationData.title,
            questions: evaluationData.questions,
            durationSeconds:
              evaluationData.mode === 'tryout'
                ? SKD_RULES.TRYOUT_DURATION_SECONDS
                : evaluationData.questions.length * 90,
          })
        }
        onBack={() => {
          setScreenMode('home');
          setActiveSubTab('history');
        }}
      />
    );
  }

  const syllabusItems = SKD_CURRICULUM[subtes] || [];
  const progressPct = Math.min(100, Math.max(0, displayPct));
  const filledSegs = Math.max(0, Math.min(10, Math.round((progressPct / 100) * 10)));

  const twkScore = latestTryout ? latestTryout.twkScore || 0 : 0;
  const tiuScore = latestTryout ? latestTryout.tiuScore || 0 : 0;
  const tkpScore = latestTryout ? latestTryout.tkpScore || 0 : 0;

  return (
    <>
      {/* Modal Progress Mengambang (terlihat dari Hero maupun tombol bawah) */}
      {isGenerating && genProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div
            role="status"
            aria-live="polite"
            className="w-full max-w-md border-2 border-ink bg-ground text-ink p-7 flex flex-col gap-5"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="t-28">
                {genMode === 'tryout'
                  ? 'Menyusun Try Out 110'
                  : `Menyusun ${questionCount} soal ${subtes}`}
              </h2>
              <span className="t-28 tabular">{progressPct}%</span>
            </div>

            <div className="cpns-gen-segs">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className={`cpns-gen-seg ${i < filledSegs ? 'filled' : ''}`} />
              ))}
            </div>

            <div className="flex flex-col gap-1">
              <span className="t-14 font-medium">{genProgress.stageLabel}</span>
              <span className="t-12 muted tabular">
                {genProgress.generatedCount} / {genProgress.totalCount} soal siap
                {genProgress.totalBatches
                  ? ` · Batch ${genProgress.currentBatch}/${genProgress.totalBatches}`
                  : ''}
              </span>
            </div>

            {progressPct < 100 && (
              <button
                type="button"
                onClick={handleCancelGenerate}
                className="btn btn-outline-ink btn-sm self-start"
              >
                Batalkan
              </button>
            )}
          </div>
        </div>
      )}

      {/* A. HERO BAND */}
      <section className="hero-band cpns-hero cpns-fullbleed -mt-8">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="t-200 countdown-num">
              {latestTryout ? latestTryout.totalScore : 311}
            </div>
            <p className="t-17 tabular">
              {latestTryout
                ? `Skor Try Out terakhir dari ${latestTryout.maxScore}`
                : 'Ambang batas total SKD (311)'}
            </p>
          </div>
          <div className="hero-right">
            <h1 className="t-48">
              {latestTryout
                ? latestTryout.isPassedPG
                  ? `Skor ${latestTryout.totalScore}, memenuhi passing grade SKD`
                  : `Skor ${latestTryout.totalScore}, masih perlu kejar batas lolos`
                : 'Latihan CPNS AI terkalibrasi SKD BKN'}
            </h1>
            <p className="t-17">
              TWK PG 65 · TIU PG 80 · TKP PG 166. Soal HOTS dilengkapi pembahasan langkah demi
              langkah dan cara cepat.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  setActiveSubTab('drill');
                  handleGenerateDrill();
                }}
                className="btn btn-lime"
              >
                {isGenerating ? 'Menyusun soal...' : `Mulai latihan ${questionCount} soal`}
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('tryout')}
                className="btn btn-outline-light"
              >
                Try out 110 soal
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* B. TAB BAR directly under hero + 2px ink rule */}
      <div className="cpns-fullbleed bg-ground">
        <div className="daun-container">
          <div className="cpns-tabbar-inner" role="tablist" aria-label="Tab latihan CPNS">
            {[
              { id: 'drill', label: 'Latihan per subtes' },
              { id: 'tryout', label: 'Try out 110 soal' },
              { id: 'history', label: `Riwayat (${quizHistory.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeSubTab === tab.id}
                onClick={() => {
                  setGenError(null);
                  setSessionError(null);
                  setActiveSubTab(tab.id);
                }}
                className={`cpns-tab-btn ${activeSubTab === tab.id ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB CONTENT */}
      <div className="py-14 flex flex-col gap-14">
        {sessionError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-error-container text-on-error-container text-sm"
          >
            <span>{sessionError}</span>
            <button type="button" onClick={() => setSessionError(null)} className="text-link">
              Tutup
            </button>
          </div>
        )}

        {/* TAB 1: LATIHAN PER SUBTES */}
        {activeSubTab === 'drill' && (
          <>
            {/* Lintasan try out */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Lintasan try out</h2>
              </div>

              <div className="cpns-sec-body">
                <h3 className="t-28">
                  {tryouts.length > 0
                    ? `${tryouts.length} try out tercatat, skor tertinggi ${historyStats.highestTryout} dari 550`
                    : 'Belum ada riwayat Try Out Akbar'}
                </h3>

                <div className="flex flex-col gap-3 w-full max-w-[708px]">
                  <div className="tryout-band has-dates">
                    <div className="threshold-line" />
                    <span className="threshold-label">Batas lolos 311</span>

                    {[...tryouts]
                      .slice(0, 8)
                      .reverse()
                      .map((item, idx, arr) => {
                        const pct = Math.min(100, Math.max(10, Math.round((item.totalScore / 550) * 100)));
                        const heightPx = Math.round((pct / 100) * 110);
                        const leftPct = 10 + idx * 11;
                        const passed =
                          typeof item.isPassedPG === 'boolean'
                            ? item.isPassedPG
                            : item.totalScore >= 311;
                        const isLast = idx === arr.length - 1;
                        const dateLabel = formatShortDateId(item.createdAt);
                        const platformTag =
                          item.source === 'external' && item.platform ? `[${item.platform}] ` : '';
                        return (
                          <div
                            key={item.id}
                            className={`tryout-bar ${
                              !passed ? 'hatched' : isLast ? 'solid' : 'mid'
                            }`}
                            style={{ left: `${leftPct}%`, height: `${heightPx}px` }}
                            title={`${platformTag}${item.title} · ${dateLabel} — TWK ${item.twkScore}, TIU ${item.tiuScore}, TKP ${item.tkpScore} (${passed ? 'Lolos PG' : 'Belum lolos PG'})`}
                          >
                            <span className="tryout-val">{item.totalScore}</span>
                            <span className="tryout-date">{dateLabel}</span>
                          </div>
                        );
                      })}
                  </div>

                  <div className="flex items-baseline justify-between gap-4 pt-1">
                    <span className="t-12 muted tabular">
                      Bar berarsir = di bawah batas lolos. Skor maks 550.
                    </span>
                    {tryouts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAngkaTable((v) => !v)}
                        className="text-link"
                      >
                        {showAngkaTable ? 'Sembunyikan angka' : 'Lihat angka'}
                      </button>
                    )}
                  </div>

                  {showAngkaTable && tryouts.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse mt-2">
                        <thead>
                          <tr>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              Tanggal
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              Try out
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              TWK
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              TIU
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              TKP
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 pr-3 border-b border-hairline">
                              Total
                            </th>
                            <th className="text-left text-xs font-medium text-grey py-2 border-b border-hairline">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="tabular text-sm">
                          {tryouts.slice(0, 8).map((t) => (
                            <tr key={t.id}>
                              <td className="py-2.5 pr-3 muted border-b border-hairline whitespace-nowrap">
                                {formatShortDateId(t.createdAt)}
                              </td>
                              <td className="py-2.5 pr-3 border-b border-hairline font-medium">
                                {t.title}
                                {t.source === 'external' && (
                                  <span className="ml-2 t-12 muted font-normal">
                                    ({t.platform || 'Eksternal'})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 border-b border-hairline">{t.twkScore}</td>
                              <td className="py-2.5 pr-3 border-b border-hairline">{t.tiuScore}</td>
                              <td className="py-2.5 pr-3 border-b border-hairline">{t.tkpScore}</td>
                              <td className="py-2.5 pr-3 border-b border-hairline font-bold">
                                {t.totalScore}
                              </td>
                              <td className="py-2.5 border-b border-hairline whitespace-nowrap">
                                {t.isPassedPG ? 'Lolos' : 'Belum lolos'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Pilih subtes */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Pilih subtes</h2>
              </div>

              <div className="cpns-sec-body">
                <div className="cpns-subtes-list">
                  {[
                    {
                      code: 'TWK',
                      name: 'Tes Wawasan Kebangsaan',
                      count: 30,
                      max: 150,
                      pg: 65,
                      score: twkScore,
                    },
                    {
                      code: 'TIU',
                      name: 'Tes Intelegensia Umum',
                      count: 35,
                      max: 175,
                      pg: 80,
                      score: tiuScore,
                    },
                    {
                      code: 'TKP',
                      name: 'Tes Karakteristik Pribadi',
                      count: 45,
                      max: 225,
                      pg: 166,
                      score: tkpScore,
                    },
                  ].map((sub) => {
                    const isSelected = subtes === sub.code;
                    const pct = Math.min(100, Math.round((sub.score / sub.max) * 100));
                    const pgPct = Math.round((sub.pg / sub.max) * 100);
                    const passed = sub.score >= sub.pg;
                    const diff = Math.abs(sub.score - sub.pg);

                    return (
                      <div
                        key={sub.code}
                        onClick={() => setSubtes(sub.code)}
                        className={`cpns-subtes-row ${isSelected ? 'selected' : ''}`}
                      >
                        <span className="t-48">{sub.code}</span>
                        <div>
                          <div className={`text-[17px] ${isSelected ? 'font-bold' : 'font-medium'}`}>
                            {sub.name}
                          </div>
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
                              className={`bar-fill ${passed ? 'solid' : 'hatched'}`}
                              style={{ width: `${pct}%` }}
                            />
                            <div className="pg-tick" style={{ left: `${pgPct}%` }}>
                              <span className="pg-note">Batas {sub.pg}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 text-sm tabular">
                          {passed ? (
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
                            {!latestTryout
                              ? `Batas lolos ${sub.pg}`
                              : passed
                              ? `Lolos, lebih ${diff}`
                              : `Belum lolos, kurang ${diff}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Atur latihan {subtes} */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Atur latihan {subtes}</h2>
              </div>

              <div className="cpns-sec-body">
                {/* Sub-materi */}
                <div className="flex flex-col gap-3">
                  <div className="t-14 muted">Sub-materi</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                    <button
                      type="button"
                      onClick={() => setSubMateri('ALL')}
                      className="flex items-center gap-3 text-left"
                    >
                      <span className={`cpns-sq-box ${subMateri === 'ALL' ? 'checked' : ''}`}>
                        {subMateri === 'ALL' && (
                          <svg width="11" height="9" viewBox="0 0 12 10" fill="none">
                            <path
                              d="M1.5 5L4.5 8L10.5 2"
                              stroke="var(--check-tick)"
                              strokeWidth="2"
                              strokeLinecap="square"
                            />
                          </svg>
                        )}
                      </span>
                      <span className={`t-14 ${subMateri === 'ALL' ? 'font-semibold' : ''}`}>
                        Semua sub-materi {subtes} (acak)
                      </span>
                    </button>

                    {syllabusItems.map((item) => {
                      const active = subMateri === item.label;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSubMateri(item.label)}
                          className="flex items-center gap-3 text-left"
                        >
                          <span className={`cpns-sq-box ${active ? 'checked' : ''}`}>
                            {active && (
                              <svg width="11" height="9" viewBox="0 0 12 10" fill="none">
                                <path
                                  d="M1.5 5L4.5 8L10.5 2"
                                  stroke="var(--check-tick)"
                                  strokeWidth="2"
                                  strokeLinecap="square"
                                />
                              </svg>
                            )}
                          </span>
                          <span className={`t-14 ${active ? 'font-semibold' : ''}`}>
                            {item.group ? `${item.group} — ${item.label}` : item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Jumlah soal */}
                <div className="flex flex-col gap-3">
                  <div className="t-14 muted">Jumlah soal</div>
                  <div className="cpns-jumlah-grid">
                    {[5, 10, 15, 30].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setQuestionCount(n)}
                        className={`cpns-jumlah-seg ${questionCount === n ? 'selected' : ''}`}
                      >
                        <span className="text-[17px] font-bold tabular">{n}</span>
                        <span className="text-xs opacity-75 tabular">
                          {Math.round((n * 90) / 60)} menit
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timer + CTA */}
                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleGenerateDrill}
                    className="btn btn-lime disabled:opacity-60"
                  >
                    {isGenerating
                      ? 'Menyusun soal...'
                      : `Generate & mulai ${questionCount} soal ${subtes}`}
                  </button>

                  <label className="inline-flex items-center gap-2.5 cursor-pointer t-14">
                    <input
                      type="checkbox"
                      checked={useTimer}
                      onChange={(e) => setUseTimer(e.target.checked)}
                      className="h-4 w-4 accent-ink"
                    />
                    <span>Gunakan timer (90 detik/soal)</span>
                  </label>
                </div>

                {genError && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-error-container text-on-error-container text-xs">
                    <span>{genError}</span>
                    <div className="flex items-center gap-4">
                      {partialResult && (
                        <button
                          type="button"
                          onClick={() => startSession(partialResult)}
                          className="text-link font-bold"
                        >
                          Kerjakan {partialResult.questions.length} soal yang sudah siap
                        </button>
                      )}
                      <button type="button" onClick={onOpenSettings} className="text-link">
                        Atur API Key
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Bank soal (Try Out hasil generate + paket offline / impor PDF) */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Bank soal</h2>
              </div>

              <div className="cpns-sec-body">
                <div className="border-t border-b border-hairline">
                  {tryoutBankItems.length === 0 && otherBankItems.length === 0 && (
                    <div className="py-6 t-14 muted">
                      Belum ada paket di bank soal. Impor dari e-book di Perpustakaan atau generate Try Out dulu.
                    </div>
                  )}

                  {tryoutBankItems.map((bank) => (
                    <div
                      key={bank.key}
                      className="flex flex-wrap items-baseline justify-between gap-4 py-4 border-b border-hairline last:border-b-0"
                    >
                      <div>
                        <div className="text-[15px] font-semibold">{bank.title}</div>
                        <div className="t-12 muted tabular">
                          {bank.questions.length} soal {packageLabel(bank.category)} ·{' '}
                          {bank.source === 'generated-tryout'
                            ? 'Tersimpan offline'
                            : 'Dari riwayat try out'}
                          {bank.lastScore !== null
                            ? ` · Skor terakhir ${bank.lastScore}/${bank.maxScore}`
                            : ' · Belum dikerjakan'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openOfflinePackage(bank)}
                        className="text-link shrink-0"
                      >
                        Kerjakan offline
                      </button>
                    </div>
                  ))}

                  {otherBankItems.map((quiz) => (
                    <div
                      key={`quiz-${quiz.id}`}
                      className="flex flex-wrap items-baseline justify-between gap-4 py-4 border-b border-hairline last:border-b-0"
                    >
                      <div>
                        <div className="text-[15px] font-semibold">{quiz.title}</div>
                        <div className="t-12 muted tabular">
                          {quiz.questions?.length || quiz.questionCount || 0} soal {packageLabel(quiz.category)} · Tersimpan di IndexedDB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openOfflinePackage(quiz)}
                        className="text-link shrink-0"
                      >
                        Kerjakan offline
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: TRY OUT 110 SOAL */}
        {activeSubTab === 'tryout' && (
          <>
            {/* A. KOMPOSISI 110 SOAL */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Komposisi try out</h2>
              </div>

              <div className="cpns-sec-body">
                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div>
                    <h3 className="t-28">110 soal standar BKN, skor maksimal 550</h3>
                    <p className="t-14 muted mt-1">
                      30 TWK (PG 65) · 35 TIU (PG 80, termasuk Figural SVG) · 45 TKP (PG 166)
                    </p>
                  </div>

                  <div className="inline-flex items-baseline gap-2.5">
                    <span className="t-48 px-3 py-1.5 bg-lime text-[#0F1A12] tabular">
                      100:00
                    </span>
                    <span className="t-14 muted">menit</span>
                  </div>
                </div>

                {/* Visual 110 cells */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-3 flex flex-col gap-2">
                    <div className="cpns-comp-cells g30">
                      {Array.from({ length: 30 }).map((_, i) => (
                        <div key={i} className="cpns-comp-cell" />
                      ))}
                    </div>
                    <span className="t-12 muted tabular">30 TWK · maks 150</span>
                  </div>

                  <div className="md:col-span-4 flex flex-col gap-2">
                    <div className="cpns-comp-cells g35">
                      {Array.from({ length: 35 }).map((_, i) => (
                        <div key={i} className="cpns-comp-cell" />
                      ))}
                    </div>
                    <span className="t-12 muted tabular">35 TIU · maks 175</span>
                  </div>

                  <div className="md:col-span-5 flex flex-col gap-2">
                    <div className="cpns-comp-cells g45">
                      {Array.from({ length: 45 }).map((_, i) => (
                        <div key={i} className="cpns-comp-cell" />
                      ))}
                    </div>
                    <span className="t-12 muted tabular">45 TKP · maks 225</span>
                  </div>
                </div>
              </div>
            </section>

            {/* B. CARA KERJA & GENERATE */}
            <section className="cpns-sec-grid">
              <div className="cpns-sec-title">
                <h2 className="t-28">Mulai simulasi</h2>
              </div>

              <div className="cpns-sec-body">
                <div className="flex flex-col gap-2 t-14">
                  <p>1. Soal disusun bertahap dalam 14 batch ringan (3–11 soal) agar respons Gemini API lengkap.</p>
                  <p>2. Timer 100 menit berjalan otomatis, bisa dijeda (P), dan mengirim jawaban saat waktu habis.</p>
                  <p>3. Begitu selesai disusun, paket soal langsung tersimpan otomatis di Bank soal dan bisa diulang di tab Riwayat.</p>
                </div>

                <div>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleGenerateTryout110}
                    className="btn btn-lime disabled:opacity-60"
                  >
                    {isGenerating ? 'Menyusun try out...' : 'Generate & mulai try out 110 soal'}
                  </button>
                </div>

                {genError && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-error-container text-on-error-container text-xs">
                    <span>{genError}</span>
                    <div className="flex items-center gap-4">
                      {partialResult && (
                        <button
                          type="button"
                          onClick={() => startSession(partialResult)}
                          className="text-link font-bold"
                        >
                          Kerjakan {partialResult.questions.length} soal yang sudah siap
                        </button>
                      )}
                      <button type="button" onClick={onOpenSettings} className="text-link">
                        Atur API Key
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* C. ULANGI TRY OUT SEBELUMNYA */}
            {tryouts.length > 0 && (
              <section className="cpns-sec-grid">
                <div className="cpns-sec-title">
                  <h2 className="t-28">Ulangi try out</h2>
                </div>

                <div className="cpns-sec-body">
                  <div className="border-t border-b border-hairline">
                    {tryouts.slice(0, 5).map((item) => {
                      const pct = Math.min(100, Math.round((item.totalScore / 550) * 100));
                      const pgPct = Math.round((311 / 550) * 100);
                      const qs = safeParseJson(item?.questionsJson, []);
                      const sig = getPacketSignature(qs);
                      const label =
                        sig && tryoutBankTitleBySig.has(sig)
                          ? tryoutBankTitleBySig.get(sig)
                          : item.title;

                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 md:grid-cols-12 items-center gap-4 py-4 border-b border-hairline last:border-b-0"
                        >
                          <div className="md:col-span-4 font-semibold text-sm">{label}</div>
                          <div className="md:col-span-2 t-14 tabular">
                            {item.totalScore} / {item.maxScore}
                          </div>
                          <div className="md:col-span-3">
                            <div className="bar-track !mt-0">
                              <div
                                className={`bar-fill ${item.isPassedPG ? 'solid' : 'hatched'}`}
                                style={{ width: `${pct}%` }}
                              />
                              <div className="pg-tick" style={{ left: `${pgPct}%` }} />
                            </div>
                          </div>
                          <div className="md:col-span-3 flex items-center justify-end gap-4">
                            <span className="t-12 muted">
                              {item.isPassedPG ? 'Lolos' : 'Belum lolos'}
                            </span>
                            <button
                              type="button"
                              onClick={() => restartFromHistory(item)}
                              className="text-link"
                            >
                              Ulangi
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {/* TAB 3: RIWAYAT */}
        {activeSubTab === 'history' && (
          <div className="flex flex-col gap-12">
            {/* A. Four figures in one row */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-8" aria-label="Ringkasan riwayat latihan">
              <div className="flex flex-col gap-2">
                <span className="t-48 tabular">{historyStats.highestTryout} / 550</span>
                <span className="t-14 muted">Skor tertinggi try out</span>
              </div>
              <div className="flex flex-col gap-2">
                <span className="t-48 tabular">{historyStats.avgPercent}%</span>
                <span className="t-14 muted">Rata-rata semua sesi</span>
              </div>
              <div className="flex flex-col gap-2">
                <span className="t-48 tabular">{historyStats.totalSessions}</span>
                <span className="t-14 muted">Sesi selesai</span>
              </div>
              <div className="flex flex-col gap-2">
                <span className="t-48 tabular">{historyStats.passedCount}</span>
                <span className="t-14 muted">Sesi lolos batas lolos</span>
              </div>
            </section>

            {/* B. Table */}
            <section className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      Tanggal
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      Paket
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      Total
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      TWK
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      TIU
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      TKP
                    </th>
                    <th className="text-left text-xs font-medium text-grey pb-3 pr-3 border-b border-hairline">
                      Status
                    </th>
                    <th className="text-right text-xs font-medium text-grey pb-3 border-b border-hairline">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular text-sm">
                  {quizHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center muted">
                        Belum ada riwayat Try Out atau Latihan Subtes yang selesai.
                      </td>
                    </tr>
                  ) : (
                    quizHistory.map((item) => {
                      const pct =
                        item.maxScore > 0
                          ? Math.min(100, Math.round((item.totalScore / item.maxScore) * 100))
                          : 0;
                      const isExternal = item.source === 'external';
                      const qs = isExternal ? [] : safeParseJson(item.questionsJson, []);
                      const twkN = qs.filter((q) => (q?.subtes || q?.category) === 'TWK').length;
                      const tiuN = qs.filter((q) => (q?.subtes || q?.category) === 'TIU').length;
                      const tkpN = qs.filter((q) => (q?.subtes || q?.category) === 'TKP').length;
                      const pgScore = isExternal
                        ? 311
                        : (twkN > 0 ? Math.round((twkN * 5 * 65) / 150) : 0) +
                          (tiuN > 0 ? Math.round((tiuN * 5 * 80) / 175) : 0) +
                          (tkpN > 0 ? Math.round((tkpN * 5 * 166) / 225) : 0);
                      const tickPct =
                        item.maxScore > 0 ? Math.round((pgScore / item.maxScore) * 100) : 56.55;

                      return (
                        <tr key={item.id}>
                          <td className="py-4 pr-3 muted border-b border-hairline whitespace-nowrap">
                            {new Date(item.createdAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-4 pr-3 font-semibold border-b border-hairline">
                            {item.title}
                            {isExternal && (
                              <span className="ml-2 t-12 muted font-normal">
                                ({item.platform || 'Eksternal'})
                              </span>
                            )}
                          </td>
                          <td className="py-4 pr-3 border-b border-hairline">
                            <div className="flex flex-col gap-1.5 w-[120px]">
                              <span>
                                {item.totalScore} / {item.maxScore}
                              </span>
                              <div className="relative h-2 w-full bg-hairline">
                                <div
                                  className={`h-full ${
                                    item.isPassedPG ? 'bg-ink' : 'mark hatched !w-auto'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                                <div
                                  className="absolute -top-0.5 h-3 w-[1.5px] bg-ink"
                                  style={{ left: `${tickPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-4 pr-3 border-b border-hairline">
                            {isExternal ? item.twkScore : item.twkScore || '—'}
                          </td>
                          <td className="py-4 pr-3 border-b border-hairline">
                            {isExternal ? item.tiuScore : item.tiuScore || '—'}
                          </td>
                          <td className="py-4 pr-3 border-b border-hairline">
                            {isExternal ? item.tkpScore : item.tkpScore || '—'}
                          </td>
                          <td className="py-4 pr-3 border-b border-hairline whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              {item.isPassedPG ? (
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
                              <span>{item.isPassedPG ? 'Lolos' : 'Belum lolos'}</span>
                            </span>
                          </td>
                          <td className="py-4 border-b border-hairline text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-3.5">
                              {isExternal ? (
                                <span className="t-12 muted">Input manual</span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openHistoryEvaluation(item)}
                                    className="text-link"
                                  >
                                    Pembahasan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => restartFromHistory(item)}
                                    className="text-link"
                                  >
                                    Ulangi latihan
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteHistory(item)}
                                className="text-link !text-grey !border-grey"
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </section>
          </div>
        )}
      </div>
    </>
  );
}