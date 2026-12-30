import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Download,
  Upload,
  KeyRound,
  Target,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Plus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { db, exportAllDataAsJson, importBackupJson } from '../../db/database';
import { toDateKey, formatShortDateId } from '../../utils/dateUtils';
import { SKD_RULES } from '../../features/cpns-quiz/skdCurriculum';

const PLATFORM_SUGGESTIONS = [
  'KartASN',
  'JadiASN',
  'AyoCPNS',
  'Privat Al Faiz',
  'Viracun',
  'ASN Institute',
];

export default function SettingsModal({
  open,
  onClose,
  targets,
  customApiKey,
  quizHistory = [],
}) {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'external-to'

  // General settings state
  const [cpnsTitle, setCpnsTitle] = useState('');
  const [cpnsDate, setCpnsDate] = useState('');
  const [qaTitle, setQaTitle] = useState('');
  const [qaDate, setQaDate] = useState('');
  const [focusAnchor, setFocusAnchor] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);

  // External TO state
  const [editingToId, setEditingToId] = useState(null);
  const [toPlatform, setToPlatform] = useState('');
  const [toTitle, setToTitle] = useState('');
  const [toDate, setToDate] = useState(() => toDateKey());
  const [toDurationMin, setToDurationMin] = useState('100');
  const [toTwk, setToTwk] = useState('');
  const [toTiu, setToTiu] = useState('');
  const [toTkp, setToTkp] = useState('');
  const [toStatusMsg, setToStatusMsg] = useState(null);

  const resetExternalForm = useCallback(() => {
    setEditingToId(null);
    setToPlatform('');
    setToTitle('');
    setToDate(toDateKey());
    setToDurationMin('100');
    setToTwk('');
    setToTiu('');
    setToTkp('');
  }, []);

  useEffect(() => {
    if (open) {
      setActiveTab('general');
      setStatusMsg(null);
      setToStatusMsg(null);
      resetExternalForm();
    }
  }, [open, resetExternalForm]);

  useEffect(() => {
    if (open) {
      setCpnsTitle(targets?.cpnsTitle || 'Jadwal SKD CPNS');
      setCpnsDate(targets?.cpnsDate || '');
      setQaTitle(targets?.qaTitle || 'Target Belajar Katalon');
      setQaDate(targets?.qaDate || '');
      setFocusAnchor(targets?.focusAnchor || '');
      setApiKeyInput(customApiKey || '');
    }
  }, [open, targets, customApiKey]);

  const externalTryouts = useMemo(
    () => quizHistory.filter((h) => h.source === 'external'),
    [quizHistory]
  );

  const previewStats = useMemo(() => {
    if (toTwk === '' || toTiu === '' || toTkp === '') return null;
    const twk = Number(toTwk);
    const tiu = Number(toTiu);
    const tkp = Number(toTkp);
    const valid =
      Number.isInteger(twk) && twk >= 0 && twk <= SKD_RULES.TWK.maxScore &&
      Number.isInteger(tiu) && tiu >= 0 && tiu <= SKD_RULES.TIU.maxScore &&
      Number.isInteger(tkp) && tkp >= 0 && tkp <= SKD_RULES.TKP.maxScore;

    if (!valid) return { invalid: true };

    const deficits = [];
    if (twk < SKD_RULES.TWK.passingGrade) {
      deficits.push(`TWK kurang ${SKD_RULES.TWK.passingGrade - twk}`);
    }
    if (tiu < SKD_RULES.TIU.passingGrade) {
      deficits.push(`TIU kurang ${SKD_RULES.TIU.passingGrade - tiu}`);
    }
    if (tkp < SKD_RULES.TKP.passingGrade) {
      deficits.push(`TKP kurang ${SKD_RULES.TKP.passingGrade - tkp}`);
    }

    return {
      invalid: false,
      total: twk + tiu + tkp,
      isPassedPG: deficits.length === 0,
      deficits,
    };
  }, [toTwk, toTiu, toTkp]);

  const envKeyConfigured = Boolean(
    import.meta.env.VITE_GEMINI_API_KEY &&
      import.meta.env.VITE_GEMINI_API_KEY !== 'your_gemini_api_key_here'
  );

  const handleSave = async (e) => {
    e.preventDefault();
    await db.settings.put({
      key: 'targets',
      value: { cpnsTitle, cpnsDate, qaTitle, qaDate, focusAnchor },
    });
    await db.settings.put({
      key: 'geminiApiKey',
      value: apiKeyInput.trim(),
    });
    setStatusMsg({ type: 'success', text: 'Pengaturan berhasil disimpan ke IndexedDB.' });
  };

  const handleExport = async () => {
    const json = await exportAllDataAsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `focushub-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({
      type: 'success',
      text: 'Backup JSON diunduh (berisi kuis, nilai TO eksternal, progres QA, lamaran kerja & catatan PDF).',
    });
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      setStatusMsg({ type: 'success', text: 'Data backup berhasil dipulihkan!' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal membaca file backup.' });
    }
    e.target.value = '';
  };

  const handleSubmitExternalTo = async (e) => {
    e.preventDefault();
    setToStatusMsg(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      setToStatusMsg({ type: 'error', text: 'Tanggal pengerjaan TO tidak valid.' });
      return;
    }

    const parsedDate = new Date(`${toDate}T12:00:00`);
    if (Number.isNaN(parsedDate.getTime())) {
      setToStatusMsg({ type: 'error', text: 'Tanggal pengerjaan TO tidak valid.' });
      return;
    }

    if (toTwk === '' || toTiu === '' || toTkp === '') {
      setToStatusMsg({ type: 'error', text: 'Skor TWK, TIU, dan TKP wajib diisi.' });
      return;
    }

    const twk = Number(toTwk);
    const tiu = Number(toTiu);
    const tkp = Number(toTkp);

    if (!Number.isInteger(twk) || twk < 0 || twk > SKD_RULES.TWK.maxScore) {
      setToStatusMsg({
        type: 'error',
        text: `Skor TWK harus angka bulat antara 0 sampai ${SKD_RULES.TWK.maxScore}.`,
      });
      return;
    }
    if (!Number.isInteger(tiu) || tiu < 0 || tiu > SKD_RULES.TIU.maxScore) {
      setToStatusMsg({
        type: 'error',
        text: `Skor TIU harus angka bulat antara 0 sampai ${SKD_RULES.TIU.maxScore}.`,
      });
      return;
    }
    if (!Number.isInteger(tkp) || tkp < 0 || tkp > SKD_RULES.TKP.maxScore) {
      setToStatusMsg({
        type: 'error',
        text: `Skor TKP harus angka bulat antara 0 sampai ${SKD_RULES.TKP.maxScore}.`,
      });
      return;
    }

    const rawDuration = toDurationMin === '' ? 100 : Number(toDurationMin);
    if (!Number.isFinite(rawDuration) || rawDuration < 1 || rawDuration > 300) {
      setToStatusMsg({
        type: 'error',
        text: 'Durasi harus antara 1 sampai 300 menit.',
      });
      return;
    }

    const platformClean = toPlatform.trim() || 'Platform Lain';
    const titleClean = toTitle.trim() || `TO SKD ${platformClean}`;
    const totalScore = twk + tiu + tkp;
    const isPassedPG =
      twk >= SKD_RULES.TWK.passingGrade &&
      tiu >= SKD_RULES.TIU.passingGrade &&
      tkp >= SKD_RULES.TKP.passingGrade;

    const payload = {
      mode: 'tryout',
      source: 'external',
      platform: platformClean,
      title: titleClean,
      createdAt: parsedDate.toISOString(),
      durationSeconds: Math.round(rawDuration) * 60,
      totalScore,
      maxScore: SKD_RULES.TRYOUT_MAX_SCORE,
      twkScore: twk,
      tiuScore: tiu,
      tkpScore: tkp,
      isPassedPG,
      questionsJson: '[]',
      userAnswersJson: '{}',
    };

    try {
      if (editingToId !== null) {
        await db.quizHistory.update(editingToId, payload);
        setToStatusMsg({
          type: 'success',
          text: `Perubahan "${titleClean}" berhasil disimpan. Grafik otomatis diperbarui.`,
        });
      } else {
        await db.quizHistory.add(payload);
        setToStatusMsg({
          type: 'success',
          text: `Nilai "${titleClean}" (${totalScore}/550) ditambahkan ke grafik & riwayat.`,
        });
      }
      resetExternalForm();
    } catch (err) {
      setToStatusMsg({
        type: 'error',
        text: err?.message || 'Gagal menyimpan nilai TO eksternal ke IndexedDB.',
      });
    }
  };

  const handleEditExternalTo = (item) => {
    const parsed = new Date(item.createdAt);
    setEditingToId(item.id);
    setToPlatform(item.platform || '');
    setToTitle(item.title || '');
    setToDate(Number.isNaN(parsed.getTime()) ? toDateKey() : toDateKey(parsed));
    setToDurationMin(String(Math.max(1, Math.round((item.durationSeconds || 6000) / 60))));
    setToTwk(String(item.twkScore ?? ''));
    setToTiu(String(item.tiuScore ?? ''));
    setToTkp(String(item.tkpScore ?? ''));
    setToStatusMsg(null);
  };

  const handleDeleteExternalTo = async (item) => {
    if (!window.confirm(`Hapus nilai "${item.title}" dari grafik & riwayat?`)) return;
    try {
      await db.quizHistory.delete(item.id);
      if (editingToId === item.id) {
        resetExternalForm();
      }
      setToStatusMsg({
        type: 'success',
        text: `"${item.title}" dihapus dari grafik & riwayat.`,
      });
    } catch (err) {
      setToStatusMsg({
        type: 'error',
        text: err?.message || 'Gagal menghapus nilai TO.',
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pengaturan FocusHub"
      subtitle="Target countdown, nilai TO platform lain, integrasi Gemini API & backup lokal"
      maxWidth="max-w-2xl"
    >
      {/* Tab Switcher */}
      <div
        role="tablist"
        aria-label="Menu pengaturan"
        className="mb-4 flex items-center gap-2 border-b border-outline-variant"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          onClick={() => setActiveTab('general')}
          className={`px-3 pb-2.5 -mb-px text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'general'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Umum &amp; Backup
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'external-to'}
          onClick={() => setActiveTab('external-to')}
          className={`px-3 pb-2.5 -mb-px text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'external-to'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Nilai TO Eksternal ({externalTryouts.length})
        </button>
      </div>

      {/* TAB 1: UMUM & BACKUP */}
      {activeTab === 'general' && (
        <form onSubmit={handleSave} className="space-y-4">
          {/* Targets Section */}
          <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <Target className="h-4 w-4" />
              <span>Multi-Target Countdown &amp; Focus Anchor</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Label Target CPNS
                </label>
                <input
                  type="text"
                  value={cpnsTitle}
                  onChange={(e) => setCpnsTitle(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Tanggal Target CPNS
                </label>
                <input
                  type="date"
                  value={cpnsDate}
                  onChange={(e) => setCpnsDate(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Label Target QA/Katalon
                </label>
                <input
                  type="text"
                  value={qaTitle}
                  onChange={(e) => setQaTitle(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Tanggal Target QA
                </label>
                <input
                  type="date"
                  value={qaDate}
                  onChange={(e) => setQaDate(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-on-surface-variant mb-1">
                Pesan Pengingat Anti-Doomscroll (Focus Anchor)
              </label>
              <input
                type="text"
                value={focusAnchor}
                onChange={(e) => setFocusAnchor(e.target.value)}
                placeholder="Contoh: Fokus lulus SKD CPNS & dapat kerja QA tahun ini!"
                className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Gemini API Section */}
          <div className="space-y-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-warning">
                <KeyRound className="h-4 w-4" />
                <span>Gemini API (Model: gemini-3.5-flash)</span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                  envKeyConfigured
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container text-on-surface-variant border border-outline-variant'
                }`}
              >
                {envKeyConfigured ? '.env Terdeteksi' : '.env Kosong'}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant">
              Utama membaca <code className="font-mono text-on-surface">VITE_GEMINI_API_KEY</code>{' '}
              dari file <code className="font-mono text-on-surface">.env</code>. Anda juga bisa
              mengisi API key cadangan di bawah (tersimpan lokal di browser ini).
            </p>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIza... (opsional jika sudah di .env)"
              className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm font-mono text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          {/* Backup & Restore */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div>
              <div className="text-xs font-bold text-on-surface">Backup &amp; Restore Data</div>
              <div className="text-[11px] text-on-surface-variant">
                Ekspor lamaran, riwayat kuis (termasuk TO eksternal) &amp; log QA ke JSON.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface">
                <Upload className="h-3.5 w-3.5" />
                Import
                <input type="file" accept=".json" onChange={handleImport} className="hidden" />
              </label>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                statusMsg.type === 'success'
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-error-container text-on-error-container'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container-low"
            >
              Tutup
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90"
            >
              Simpan Pengaturan
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: NILAI TO EKSTERNAL */}
      {activeTab === 'external-to' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitExternalTo}
            className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                <TrendingUp className="h-4 w-4" />
                <span>
                  {editingToId !== null ? 'Edit Nilai TO Eksternal' : 'Tambah Nilai TO Platform Lain'}
                </span>
              </div>
              {editingToId !== null && (
                <button
                  type="button"
                  onClick={() => {
                    resetExternalForm();
                    setToStatusMsg(null);
                  }}
                  className="text-xs font-semibold text-on-surface-variant hover:text-on-surface underline"
                >
                  Batal edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">Platform</label>
                <input
                  type="text"
                  list="external-to-platforms"
                  value={toPlatform}
                  onChange={(e) => setToPlatform(e.target.value)}
                  placeholder="Misal: KartASN, JadiASN..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
                <datalist id="external-to-platforms">
                  {PLATFORM_SUGGESTIONS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Nama Paket TO (opsional)
                </label>
                <input
                  type="text"
                  value={toTitle}
                  onChange={(e) => setToTitle(e.target.value)}
                  placeholder="Contoh: TO Akbar SKD #3"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Tanggal Mengerjakan
                </label>
                <input
                  type="date"
                  required
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  Durasi (menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={toDurationMin}
                  onChange={(e) => setToDurationMin(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  TWK <span className="opacity-70">(PG 65 / 150)</span>
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={SKD_RULES.TWK.maxScore}
                  value={toTwk}
                  onChange={(e) => setToTwk(e.target.value)}
                  placeholder="0–150"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm font-mono text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  TIU <span className="opacity-70">(PG 80 / 175)</span>
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={SKD_RULES.TIU.maxScore}
                  value={toTiu}
                  onChange={(e) => setToTiu(e.target.value)}
                  placeholder="0–175"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm font-mono text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-on-surface-variant mb-1">
                  TKP <span className="opacity-70">(PG 166 / 225)</span>
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={SKD_RULES.TKP.maxScore}
                  value={toTkp}
                  onChange={(e) => setToTkp(e.target.value)}
                  placeholder="0–225"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm font-mono text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {previewStats && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  previewStats.invalid
                    ? 'bg-error-container text-on-error-container'
                    : previewStats.isPassedPG
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {previewStats.invalid ? (
                  <span>Pastikan skor TWK (0–150), TIU (0–175), dan TKP (0–225) berupa angka bulat.</span>
                ) : (
                  <>
                    <span className="font-mono font-bold tabular-nums">
                      Total: {previewStats.total} / {SKD_RULES.TRYOUT_MAX_SCORE}
                    </span>
                    <span>
                      {previewStats.isPassedPG
                        ? 'Lolos passing grade SKD'
                        : `Belum lolos (${previewStats.deficits.join(', ')})`}
                    </span>
                  </>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-on-surface-variant">
                Langsung tampil di grafik Beranda, Kuis CPNS &amp; tabel Riwayat.
              </span>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                {editingToId !== null ? 'Simpan Perubahan' : 'Tambah ke Grafik'}
              </button>
            </div>
          </form>

          {toStatusMsg && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                toStatusMsg.type === 'success'
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-error-container text-on-error-container'
              }`}
            >
              {toStatusMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toStatusMsg.text}</span>
            </div>
          )}

          {/* List of saved external TO entries */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 space-y-2.5">
            <div className="text-xs font-bold text-on-surface">
              Daftar Nilai TO Eksternal ({externalTryouts.length})
            </div>

            {externalTryouts.length === 0 ? (
              <p className="text-xs text-on-surface-variant py-3">
                Belum ada nilai TO dari platform lain yang ditambahkan.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant max-h-56 overflow-y-auto pr-1">
                {externalTryouts.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-on-surface truncate">
                        {item.title}{' '}
                        <span className="font-normal text-on-surface-variant">
                          · {item.platform || 'Eksternal'}
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant tabular-nums">
                        {formatShortDateId(item.createdAt)} · TWK {item.twkScore} · TIU{' '}
                        {item.tiuScore} · TKP {item.tkpScore} ·{' '}
                        <strong className="text-on-surface">{item.totalScore}/550</strong>{' '}
                        ({item.isPassedPG ? 'Lolos' : 'Belum lolos'})
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditExternalTo(item)}
                        className="rounded-md border border-outline-variant bg-surface-container p-1.5 text-on-surface-variant hover:text-on-surface"
                        title="Edit nilai TO"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExternalTo(item)}
                        className="rounded-md border border-outline-variant bg-surface-container p-1.5 text-on-surface-variant hover:text-on-error-container hover:bg-error-container"
                        title="Hapus nilai TO"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container-low"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}