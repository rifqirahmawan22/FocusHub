// src/features/pdf-library/PdfQuestionImportModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, Square } from 'lucide-react';
import { Modal, Badge, ProgressBar } from '../../components/ui/Primitives';
import {
  extractPdfPages,
  extractQuestionsFromPages,
  saveQuestionsToBank,
} from '../../services/pdfQuestionImport';
import { getPdfFileData } from '../../db/database';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function PdfQuestionImportModal({
  open,
  book,
  apiKey,
  onClose,
  onOpenSettings,
  onOpenQuestionBank,
}) {
  const [phase, setPhase] = useState('scanning'); // scanning | analyzing | review | saved | error
  const [progress, setProgress] = useState({ label: '', percent: 0, found: 0 });
  const [questions, setQuestions] = useState([]);
  const [selected, setSelected] = useState({});
  const [error, setError] = useState(null); // { message, noKey }
  const [packetTitle, setPacketTitle] = useState('');
  const [saveInfo, setSaveInfo] = useState(null);
  const [saving, setSaving] = useState(false);
  const tokenRef = useRef({ cancelled: false, stop: false });
  const bookId = book?.id;

  useEffect(() => {
    if (!open || !book) return undefined;

    const token = { cancelled: false, stop: false };
    tokenRef.current = token;

    setPhase('scanning');
    setError(null);
    setQuestions([]);
    setSelected({});
    setSaveInfo(null);
    setPacketTitle(`Impor PDF — ${book.title}`);
    setProgress({ label: 'Menyiapkan...', percent: 0, found: 0 });

    (async () => {
      try {
        if (!apiKey) throw Object.assign(new Error('Gemini API Key belum diatur.'), { noKey: true });

        let pages;
        if (book.fileType === 'markdown') {
          pages = [{ page: 1, text: book.markdownText || '' }];
        } else {
          const fileData = await getPdfFileData(book.id);
          if (!fileData) throw new Error('Berkas PDF tidak ditemukan di penyimpanan.');
          pages = await extractPdfPages(fileData, ({ current, total }) => {
            if (token.cancelled) return;
            setProgress({
              label: `Membaca teks halaman ${current}/${total}...`,
              percent: Math.round((current / total) * 20),
              found: 0,
            });
          });
        }
        if (token.cancelled) return;

        const totalChars = pages.reduce((s, p) => s + (p.text || '').trim().length, 0);
        if (totalChars < pages.length * 30) {
          throw new Error(
            'Hampir tidak ada teks yang terbaca. PDF ini kemungkinan hasil scan (gambar) sehingga butuh OCR — belum didukung.'
          );
        }

        setPhase('analyzing');
        const res = await extractQuestionsFromPages({
          apiKey,
          bookId: book.id,
          bookTitle: book.title,
          pages,
          shouldCancel: () => token.cancelled || token.stop,
          onProgress: ({ current, total, found, percent }) => {
            if (token.cancelled) return;
            setProgress({
              label: `Menganalisis bagian ${Math.min(current + 1, total)}/${total}...`,
              percent: 20 + Math.round(percent * 0.8),
              found,
            });
          },
        });
        if (token.cancelled) return;

        if (res.questions.length === 0) {
          throw new Error(
            'Tidak ditemukan soal pilihan ganda di file ini. Pastikan e-book berisi soal beserta opsi A–E dalam bentuk teks.'
          );
        }
        setQuestions(res.questions);
        setSelected(Object.fromEntries(res.questions.map((_, i) => [i, true])));
        setPhase('review');
      } catch (err) {
        if (token.cancelled) return;
        setError({ message: err.message || 'Gagal memproses file.', noKey: Boolean(err.noKey) });
        setPhase('error');
      }
    })();

    return () => {
      token.cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bookId]);

  const stats = useMemo(() => {
    const picked = questions.filter((_, i) => selected[i]);
    return {
      total: questions.length,
      picked: picked.length,
      TWK: picked.filter((q) => q.subtes === 'TWK').length,
      TIU: picked.filter((q) => q.subtes === 'TIU').length,
      TKP: picked.filter((q) => q.subtes === 'TKP').length,
      aiKey: picked.filter((q) => q.jawabanSumber === 'ai').length,
    };
  }, [questions, selected]);

  const toggleAll = (value) =>
    setSelected(Object.fromEntries(questions.map((_, i) => [i, value])));

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveQuestionsToBank({
        title: packetTitle.trim() || `Impor PDF — ${book.title}`,
        questions: questions.filter((_, i) => selected[i]),
        bookId: book.id,
      });
      setSaveInfo(res);
      setPhase('saved');
    } catch (err) {
      setError({ message: err.message || 'Gagal menyimpan ke bank soal.' });
      setPhase('error');
    } finally {
      setSaving(false);
    }
  };

  if (!open || !book) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Impor Soal CPNS dari E-Book"
      subtitle={book.title}
      maxWidth="max-w-3xl"
    >
      {(phase === 'scanning' || phase === 'analyzing') && (
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-2 text-sm font-bold text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{progress.label}</span>
          </div>
          <ProgressBar value={progress.percent} colorClass="bg-primary" />
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>
              Soal ditemukan: <strong className="font-mono text-on-surface">{progress.found}</strong>
            </span>
            <span className="font-mono">{progress.percent}%</span>
          </div>
          <p className="text-xs text-on-surface-variant">
            E-book tebal bisa memakan beberapa menit. Tab jangan ditutup selama proses berjalan.
          </p>
          {phase === 'analyzing' && (
            <button
              type="button"
              onClick={() => {
                tokenRef.current.stop = true;
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container-low"
            >
              <Square className="h-3 w-3" />
              Hentikan & pakai hasil sejauh ini
            </button>
          )}
        </div>
      )}

      {phase === 'error' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-error-container p-3.5 text-xs text-on-error-container">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error?.message}</span>
          </div>
          <div className="flex justify-end gap-2">
            {error?.noKey && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings?.();
                }}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary"
              >
                Atur API Key
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {phase === 'review' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">{stats.total} soal ditemukan</Badge>
            <Badge variant="slate">TWK {stats.TWK}</Badge>
            <Badge variant="slate">TIU {stats.TIU}</Badge>
            <Badge variant="slate">TKP {stats.TKP}</Badge>
            {stats.aiKey > 0 && (
              <Badge variant="warning">{stats.aiKey} kunci diperkirakan AI</Badge>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">
              Nama paket di Bank Soal (otomatis dipecah per subtes, maks 30 soal/paket)
            </label>
            <input
              type="text"
              value={packetTitle}
              onChange={(e) => setPacketTitle(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-on-surface">
              Dipilih {stats.picked} / {stats.total}
            </span>
            <div className="flex gap-3 font-bold text-primary">
              <button type="button" onClick={() => toggleAll(true)} className="hover:underline">
                Pilih semua
              </button>
              <button type="button" onClick={() => toggleAll(false)} className="hover:underline">
                Kosongkan
              </button>
            </div>
          </div>

          <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {questions.map((q, i) => (
              <label
                key={q.id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-xs transition-colors ${
                  selected[i]
                    ? 'border-primary bg-primary-container/30'
                    : 'border-outline-variant bg-surface-container-low/50 opacity-70'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(selected[i])}
                  onChange={() => setSelected((s) => ({ ...s, [i]: !s[i] }))}
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-on-surface-variant">#{i + 1}</span>
                    <Badge variant="primary">{q.subtes}</Badge>
                    <Badge variant="slate">{q.sub_materi}</Badge>
                    {q.sumberHalaman && (
                      <span className="text-[11px] text-on-surface-variant">
                        hal. {q.sumberHalaman}
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-on-surface">{q.question}</p>
                  <p className="text-on-surface-variant">
                    Kunci:{' '}
                    <strong className="text-on-surface">{LETTERS[q.correctIndex]}</strong> —{' '}
                    {q.options[q.correctIndex]}{' '}
                    {q.jawabanSumber === 'ai' ? (
                      <span className="font-bold text-warning">(perkiraan AI)</span>
                    ) : (
                      <span className="font-bold text-success">(dari buku)</span>
                    )}
                  </p>
                </div>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-outline-variant pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container-low"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={stats.picked === 0 || saving}
              onClick={handleSave}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : `Simpan ${stats.picked} Soal ke Bank Soal`}
            </button>
          </div>
        </div>
      )}

      {phase === 'saved' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-success-container p-3.5 text-xs text-on-success-container">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {saveInfo?.added > 0
                ? `${saveInfo.added} soal masuk ke Bank Soal dalam ${saveInfo.packets} paket.`
                : 'Tidak ada soal baru yang ditambahkan.'}
              {saveInfo?.skipped > 0 && ` ${saveInfo.skipped} soal dilewati karena sudah ada (duplikat).`}
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuestionBank?.();
              }}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary"
            >
              Buka Bank Soal CPNS
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}