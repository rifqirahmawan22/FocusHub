import React, { useState, useEffect } from 'react';
import { Download, Upload, KeyRound, Target, CheckCircle2, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Primitives';
import { db, exportAllDataAsJson, importBackupJson } from '../../db/database';

export default function SettingsModal({ open, onClose, targets, customApiKey }) {
  const [cpnsTitle, setCpnsTitle] = useState('');
  const [cpnsDate, setCpnsDate] = useState('');
  const [qaTitle, setQaTitle] = useState('');
  const [qaDate, setQaDate] = useState('');
  const [focusAnchor, setFocusAnchor] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    if (open) {
      setCpnsTitle(targets?.cpnsTitle || 'Jadwal SKD CPNS');
      setCpnsDate(targets?.cpnsDate || '');
      setQaTitle(targets?.qaTitle || 'Target Belajar Katalon');
      setQaDate(targets?.qaDate || '');
      setFocusAnchor(targets?.focusAnchor || '');
      setApiKeyInput(customApiKey || '');
      setStatusMsg(null);
    }
  }, [open, targets, customApiKey]);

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
      text: 'Backup JSON diunduh (berisi kuis, progres QA, lamaran kerja & catatan PDF).',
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pengaturan FocusHub"
      subtitle="Target countdown, integrasi Gemini API, dan backup data lokal (IndexedDB)"
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {/* Targets Section */}
        <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Target className="h-4 w-4" />
            <span>Multi-Target Countdown &amp; Focus Anchor</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-on-surface-variant mb-1">Label Target CPNS</label>
              <input
                type="text"
                value={cpnsTitle}
                onChange={(e) => setCpnsTitle(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-on-surface-variant mb-1">Tanggal Target CPNS</label>
              <input
                type="date"
                value={cpnsDate}
                onChange={(e) => setCpnsDate(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-on-surface-variant mb-1">Label Target QA/Katalon</label>
              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-on-surface-variant mb-1">Tanggal Target QA</label>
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
            Utama membaca <code className="font-mono text-on-surface">VITE_GEMINI_API_KEY</code> dari file{' '}
            <code className="font-mono text-on-surface">.env</code>. Anda juga bisa mengisi API key cadangan
            di bawah (tersimpan lokal di browser ini).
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
              Ekspor lamaran, riwayat kuis &amp; log QA ke JSON.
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
    </Modal>
  );
}
