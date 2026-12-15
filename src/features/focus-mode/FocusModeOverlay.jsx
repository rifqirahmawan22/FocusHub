import React, { useState, useEffect } from 'react';
import {
  Shield,
  Play,
  Pause,
  RotateCcw,
  BrainCircuit,
  BookOpen,
  Flame,
  X,
  CheckCircle2,
} from 'lucide-react';
import { formatSecondsToMMSS } from '../../utils/dateUtils';
import { recordFocusActivity } from '../../db/database';

const POMODORO_DEFAULT = 25 * 60;

export default function FocusModeOverlay({
  open,
  onClose,
  targets,
  streak,
  hasPdfBook,
  onRedirectQuiz5,
  onRedirectRead5,
}) {
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_DEFAULT);
  const [isRunning, setIsRunning] = useState(true);
  const [sessionCompleted, setSessionCompleted] = useState(false);

  useEffect(() => {
    if (open) {
      setSecondsLeft(POMODORO_DEFAULT);
      setIsRunning(true);
      setSessionCompleted(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !isRunning) return;
    if (secondsLeft <= 0) {
      setIsRunning(false);
      setSessionCompleted(true);
      recordFocusActivity(25);
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [open, isRunning, secondsLeft]);

  if (!open) return null;

  const progress = Math.round(((POMODORO_DEFAULT - secondsLeft) / POMODORO_DEFAULT) * 100);

  const handleMarkQuickWin = async (callback) => {
    await recordFocusActivity(5);
    callback();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-surface/98 backdrop-blur-xl p-6 lg:p-10 overflow-y-auto">
      <div className="flex items-center justify-between max-w-4xl w-full mx-auto">
        <div className="inline-flex items-center gap-2 rounded-full bg-error-container px-3.5 py-1.5 text-xs font-bold text-on-error-container">
          <Shield className="h-4 w-4" />
          <span>MODE FOKUS: ANTI-DOOMSCROLL AKTIF</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-warning-container px-3 py-1.5 text-xs font-mono font-bold text-on-warning-container">
            <Flame className="h-4 w-4" />
            Streak: {streak?.count || 0} hari
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
          >
            <X className="h-4 w-4" />
            Keluar Lock
          </button>
        </div>
      </div>

      <div className="my-auto py-8 max-w-2xl w-full mx-auto text-center space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-error">
            Ingat Target Utama Anda
          </p>
          <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface leading-snug">
            {targets?.focusAnchor ||
              'Lolos CPNS & Dapat Kerja QA Engineer. Jangan tukar masa depan dengan scroll tanpa tujuan!'}
          </h2>
        </div>

        <div className="mx-auto max-w-sm rounded-2xl border border-outline-variant bg-surface-container p-7 shadow-xl">
          <div className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
            Deep Focus Pomodoro
          </div>
          <div className="mt-3 font-mono text-6xl font-bold tracking-tight text-primary tabular-nums">
            {formatSecondsToMMSS(secondsLeft)}
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-container-low">
            <div
              className="h-full bg-primary transition-all duration-1000"
              style={{ width: `${progress}%` }}
            />
          </div>

          {sessionCompleted ? (
            <div className="mt-5 inline-flex items-center gap-2 rounded-lg bg-success-container px-4 py-2 text-xs font-bold text-on-success-container">
              <CheckCircle2 className="h-4 w-4" />
              Sesi 25 Menit Selesai! Streak Tercatat.
            </div>
          ) : (
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsRunning((r) => !r)}
                className="inline-flex items-center gap-2 rounded-lg bg-primary text-on-primary hover:opacity-90 px-5 py-2.5 text-sm font-bold transition-opacity"
              >
                {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isRunning ? 'Jeda' : 'Lanjut Fokus'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setSecondsLeft(POMODORO_DEFAULT);
                }}
                className="rounded-lg border border-outline-variant bg-surface-container-low p-2.5 text-on-surface hover:bg-surface"
                title="Reset Timer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold text-on-surface-variant">
            Atau langsung alihkan dorongan scrolling ke aksi produktif 5 menit:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => handleMarkQuickWin(onRedirectQuiz5)}
              className="flex items-center gap-3.5 rounded-xl border border-outline-variant bg-surface-container hover:border-primary p-4 text-left transition-colors"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-on-surface">
                  Kerjakan 5 Soal CPNS Cepat
                </div>
                <div className="text-xs text-on-surface-variant mt-0.5">
                  Ambil langsung dari Bank Soal Offline
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleMarkQuickWin(onRedirectRead5)}
              className="flex items-center gap-3.5 rounded-xl border border-outline-variant bg-surface-container hover:border-primary p-4 text-left transition-colors"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-warning text-on-warning">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-on-surface">
                  Baca 5 Halaman E-Book
                </div>
                <div className="text-xs text-on-surface-variant mt-0.5">
                  {hasPdfBook
                    ? 'Lanjutkan PDF terakhir Anda'
                    : 'Buka Library & unggah modul PDF'}
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="text-center text-[11px] text-on-surface-variant">
        Shortcut cepat: tekan{' '}
        <kbd className="rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 font-mono text-on-surface">
          Ctrl+Shift+F
        </kbd>{' '}
        kapan saja saat butuh pengingat fokus.
      </div>
    </div>
  );
}
