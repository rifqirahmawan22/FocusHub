// src/features/pdf-library/PdfQuestionImportModal.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  buildChunks,
  extractPdfPages,
  extractQuestionsFromPages,
  saveQuestionsToBank,
} from '../../services/pdfQuestionImport';
import { getPdfFileData } from '../../db/database';
import './importModal.css';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function formatFailedPages(failedChunks = []) {
  const labels = failedChunks
    .slice(0, 6)
    .map((f) => {
      if (f.pageStart && f.pageEnd) {
        return f.pageStart === f.pageEnd ? `${f.pageStart}` : `${f.pageStart}–${f.pageEnd}`;
      }
      return `bag. ${f.index + 1}`;
    });
  if (failedChunks.length > 6) labels.push(`+${failedChunks.length - 6} lainnya`);
  return labels.join(', ');
}

export default function PdfQuestionImportModal({
  open,
  book,
  apiKey,
  onClose,
  onOpenSettings,
  onOpenQuestionBank,
}) {
  const [phase, setPhase] = useState('scanning'); // scanning | analyzing | paused | review | saved | error
  const [progress, setProgress] = useState({ label: '', percent: 0, found: 0, failedCount: 0 });
  const [questions, setQuestions] = useState([]);
  const [selected, setSelected] = useState({});
  const [error, setError] = useState(null);
  const [packetTitle, setPacketTitle] = useState('');
  const [saveInfo, setSaveInfo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [scanMeta, setScanMeta] = useState({
    chunks: [],
    nextIndex: 0,
    totalChunks: 0,
    failedChunks: [],
    stoppedByError: null,
    wasCancelled: false,
  });

  const tokenRef = useRef({ cancelled: false, stop: false });
  const chunksRef = useRef([]);
  const bookId = book?.id;

  const runAnalysis = useCallback(
    async ({ chunks, startIndex = 0, existingQuestions = [], token }) => {
      setPhase('analyzing');
      setError(null);
      setProgress({
        label: `Menganalisis bagian ${Math.min(startIndex + 1, chunks.length)} dari ${chunks.length}`,
        percent: chunks.length > 0 ? Math.round((startIndex / chunks.length) * 100) : 0,
        found: existingQuestions.length,
        failedCount: 0,
      });

      const res = await extractQuestionsFromPages({
        apiKey,
        bookId: book.id,
        bookTitle: book.title,
        chunks,
        startIndex,
        initialQuestions: existingQuestions,
        shouldCancel: () => token.cancelled || token.stop,
        onProgress: ({ current, total, found, failedCount, pageLabel, percent }) => {
          if (token.cancelled) return;
          const partLabel = `Menganalisis bagian ${Math.min(current + 1, total)} dari ${total}${
            pageLabel ? ` (${pageLabel})` : ''
          }`;
          setProgress({
            label: partLabel,
            percent: Math.min(100, percent),
            found,
            failedCount: failedCount || 0,
          });
        },
      });

      if (token.cancelled) return;

      const meta = {
        chunks: res.chunks,
        nextIndex: res.nextIndex,
        totalChunks: res.totalChunks,
        failedChunks: res.failedChunks,
        stoppedByError: res.stoppedByError,
        wasCancelled: res.cancelled,
      };
      setScanMeta(meta);

      if (res.questions.length === 0) {
        const msg = res.stoppedByError
          ? `Gagal membaca soal dari file ini. ${res.stoppedByError}`
          : res.failedChunks.length > 0
          ? `Semua bagian gagal dibaca (${res.failedChunks[0]?.message || 'server sibuk'}). Coba ulangi beberapa saat lagi.`
          : 'Tidak ditemukan soal pilihan ganda di file ini. Pastikan e-book berisi soal beserta opsi A–E dalam bentuk teks.';
        setError({ message: msg, noKey: false });
        setPhase('error');
        return;
      }

      setQuestions(res.questions);
      setSelected((prev) => {
        const next = {};
        res.questions.forEach((_, i) => {
          next[i] = i < existingQuestions.length && i in prev ? prev[i] : true;
        });
        return next;
      });

      if (res.stoppedByError) {
        setPhase('paused');
      } else {
        setPhase('review');
      }
    },
    [apiKey, book?.id, book?.title]
  );

  useEffect(() => {
    if (!open || !book) return undefined;
    const token = { cancelled: false, stop: false };
    tokenRef.current = token;
    chunksRef.current = [];
    setPhase('scanning');
    setError(null);
    setQuestions([]);
    setSelected({});
    setSaveInfo(null);
    setScanMeta({
      chunks: [],
      nextIndex: 0,
      totalChunks: 0,
      failedChunks: [],
      stoppedByError: null,
      wasCancelled: false,
    });
    setPacketTitle(`Impor PDF — ${book.title}`);
    setProgress({ label: 'Menyiapkan...', percent: 0, found: 0, failedCount: 0 });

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
              label: `Membaca teks halaman ${current} dari ${total}`,
              percent: Math.round((current / total) * 100),
              found: 0,
              failedCount: 0,
            });
          });
        }
        if (token.cancelled) return;

        const chars = pages.reduce((s, p) => s + (p.text || '').trim().length, 0);
        if (chars < pages.length * 30) {
          throw new Error(
            'Hampir tidak ada teks yang terbaca. PDF ini kemungkinan hasil scan (gambar) sehingga butuh OCR, dan itu belum didukung.'
          );
        }

        const chunks = buildChunks(pages);
        if (chunks.length === 0) {
          throw new Error('Tidak ada teks halaman yang bisa dipindai.');
        }
        chunksRef.current = chunks;
        await runAnalysis({ chunks, startIndex: 0, existingQuestions: [], token });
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

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleResume = async () => {
    const chunks = chunksRef.current.length > 0 ? chunksRef.current : scanMeta.chunks;
    if (!chunks.length) return;
    const token = { cancelled: false, stop: false };
    tokenRef.current = token;
    try {
      await runAnalysis({
        chunks,
        startIndex: Math.min(scanMeta.nextIndex, chunks.length),
        existingQuestions: questions,
        token,
      });
    } catch (err) {
      if (token.cancelled) return;
      if (questions.length > 0) {
        setScanMeta((m) => ({ ...m, stoppedByError: err.message || 'Gagal melanjutkan pemindaian.' }));
        setPhase('paused');
      } else {
        setError({ message: err.message || 'Gagal memproses file.', noKey: Boolean(err.noKey) });
        setPhase('error');
      }
    }
  };

  const stats = useMemo(() => {
    const picked = questions.filter((_, i) => selected[i]);
    const count = (s) => picked.filter((q) => q.subtes === s).length;
    return {
      total: questions.length,
      picked: picked.length,
      TWK: count('TWK'),
      TIU: count('TIU'),
      TKP: count('TKP'),
      ai: picked.filter((q) => q.jawabanSumber === 'ai').length,
    };
  }, [questions, selected]);

  const toggleAll = (value) => setSelected(Object.fromEntries(questions.map((_, i) => [i, value])));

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

  const closeThen = (next) => () => {
    onClose();
    next?.();
  };
  const canResume = scanMeta.nextIndex < scanMeta.totalChunks;

  return (
    <div className="imp-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="imp-panel" role="dialog" aria-modal="true" aria-label="Impor soal CPNS dari e-book">
        <header className="imp-head">
          <div>
            <h2 className="t-28">Impor soal CPNS dari e-book</h2>
            <p className="t-14 muted">{book.title}</p>
          </div>
          <button type="button" className="text-link" onClick={onClose}>Tutup</button>
        </header>

        <div className="imp-body">
          {(phase === 'scanning' || phase === 'analyzing') && (
            <>
              <div className="imp-between t-17 tabular" aria-live="polite">
                <strong>{progress.label}</strong>
                <strong>{progress.percent}%</strong>
              </div>
              <div className="imp-segs">
                {Array.from({ length: 20 }, (_, i) => (
                  <i key={i} className={i < Math.floor(progress.percent / 5) ? 'on' : ''} />
                ))}
              </div>
              <div className="imp-between t-17 tabular">
                <span>Soal ditemukan: {progress.found}</span>
                {progress.failedCount > 0 && (
                  <span className="t-12 muted">{progress.failedCount} bagian dilewati</span>
                )}
              </div>
              <p className="t-14 muted">
                {phase === 'scanning'
                  ? 'Membaca teks PDF per halaman agar siap dianalisis...'
                  : 'E-book tebal dibagi otomatis jadi potongan kecil supaya tidak gagal. Jangan tutup tab selama proses berjalan.'}
              </p>
              {phase === 'analyzing' && (
                <button
                  type="button"
                  className="btn btn-outline-ink imp-fit"
                  onClick={() => {
                    tokenRef.current.stop = true;
                  }}
                >
                  Hentikan dan simpan hasil sejauh ini
                </button>
              )}
            </>
          )}

          {phase === 'paused' && (
            <>
              <div className="imp-status" role="alert">
                <i className="imp-mark hatch" />
                <div>
                  <p className="t-17 tabular">
                    Pemindaian terhenti di bagian {Math.min(scanMeta.nextIndex + 1, scanMeta.totalChunks)} dari{' '}
                    {scanMeta.totalChunks}, tapi <strong>{questions.length} soal sudah berhasil dibaca</strong>.
                  </p>
                  <p className="t-14 muted" style={{ marginTop: 6 }}>
                    Penyebab: {scanMeta.stoppedByError}
                  </p>
                </div>
              </div>
              <div className="imp-actions">
                <button type="button" className="btn btn-lime" onClick={() => setPhase('review')}>
                  Review &amp; simpan {questions.length} soal ke offline
                </button>
                {canResume && (
                  <button type="button" className="btn btn-outline-ink" onClick={handleResume}>
                    Coba lanjutkan dari bagian {scanMeta.nextIndex + 1}
                  </button>
                )}
                <button type="button" className="text-link muted" onClick={onClose}>Tutup</button>
              </div>
            </>
          )}

          {phase === 'error' && (
            <>
              <div className="imp-status" role="alert">
                <i className="imp-mark hatch" />
                <p className="t-17">{error?.message}</p>
              </div>
              <div className="imp-actions">
                {chunksRef.current.length > 0 && !error?.noKey && (
                  <button type="button" className="btn btn-lime" onClick={handleResume}>
                    Coba lagi
                  </button>
                )}
                {error?.noKey && (
                  <button type="button" className="btn btn-lime" onClick={closeThen(onOpenSettings)}>
                    Atur API key
                  </button>
                )}
                <button type="button" className="btn btn-outline-ink" onClick={onClose}>Tutup</button>
              </div>
            </>
          )}

          {phase === 'review' && (
            <>
              {(scanMeta.stoppedByError || scanMeta.wasCancelled || scanMeta.failedChunks.length > 0) && (
                <div
                  className="imp-status"
                  style={{
                    background: 'var(--warning-container)',
                    color: 'var(--on-warning-container)',
                    padding: '12px 14px',
                    borderRadius: 6,
                  }}
                >
                  <i className="imp-mark sm hatch" />
                  <div className="t-14">
                    <p>
                      <strong>Hasil parsial siap disimpan ke offline.</strong>{' '}
                      {scanMeta.wasCancelled
                        ? `Pemindaian dihentikan di bagian ${scanMeta.nextIndex} dari ${scanMeta.totalChunks}.`
                        : scanMeta.stoppedByError
                        ? `Berhenti di bagian ${scanMeta.nextIndex + 1} dari ${scanMeta.totalChunks}.`
                        : `Semua bagian selesai dipindai.`}
                      {scanMeta.failedChunks.length > 0 &&
                        ` ${scanMeta.failedChunks.length} bagian gagal & dilewati (hal. ${formatFailedPages(
                          scanMeta.failedChunks
                        )}).`}
                    </p>
                    {canResume && (
                      <button
                        type="button"
                        className="text-link"
                        style={{ marginTop: 6, color: 'inherit', borderBottomColor: 'currentColor' }}
                        onClick={handleResume}
                      >
                        Lanjutkan pindai dari bagian {scanMeta.nextIndex + 1}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="imp-actions imp-summary t-14 tabular">
                <strong>{stats.total} soal ditemukan</strong>
                <span>TWK {stats.TWK}</span>
                <span>TIU {stats.TIU}</span>
                <span>TKP {stats.TKP}</span>
                {stats.ai > 0 && (
                  <span className="imp-inline">
                    <i className="imp-mark sm hatch" />
                    {stats.ai} kunci perkiraan AI
                  </span>
                )}
              </div>

              <label className="imp-field">
                <strong className="t-14">Nama paket di bank soal</strong>
                <input value={packetTitle} onChange={(e) => setPacketTitle(e.target.value)} />
                <span className="t-12 muted">Dipecah otomatis per subtes, maksimal 30 soal per paket.</span>
              </label>

              <div className="imp-between">
                <strong className="t-14 tabular">Dipilih {stats.picked} dari {stats.total}</strong>
                <div className="imp-actions">
                  <button type="button" className="text-link" onClick={() => toggleAll(true)}>Pilih semua</button>
                  <button type="button" className="text-link" onClick={() => toggleAll(false)}>Kosongkan</button>
                </div>
              </div>

              <div>
                {questions.map((q, i) => (
                  <label key={q.id} className={`imp-q ${selected[i] ? '' : 'off'}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(selected[i])}
                      onChange={() => setSelected((s) => ({ ...s, [i]: !s[i] }))}
                    />
                    <div>
                      <div className="imp-between">
                        <span className="t-14">
                          <strong>#{i + 1}</strong> {q.subtes}, {q.sub_materi}
                        </span>
                        {q.sumberHalaman && <span className="t-12 muted">hal. {q.sumberHalaman}</span>}
                      </div>
                      <p className="t-14 imp-stem">{q.question}</p>
                      <div className="imp-actions t-14">
                        <span>Kunci: {LETTERS[q.correctIndex]}, {q.options[q.correctIndex]}</span>
                        <span className="imp-inline t-12">
                          {q.jawabanSumber === 'ai' ? (
                            <>
                              <i className="imp-mark sm hatch" />
                              perkiraan AI
                            </>
                          ) : (
                            <>
                              <i className="imp-mark sm">
                                <Check size={10} />
                              </i>
                              dari buku
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}

          {phase === 'saved' && (
            <>
              <div className="imp-status">
                <i className="imp-mark">
                  <Check size={12} />
                </i>
                <p className="t-17 tabular">
                  {saveInfo?.added > 0
                    ? `${saveInfo.added} soal masuk ke bank soal offline dalam ${saveInfo.packets} paket.`
                    : 'Tidak ada soal baru yang ditambahkan.'}
                  {saveInfo?.skipped > 0 && ` ${saveInfo.skipped} soal dilewati karena sudah ada.`}
                </p>
              </div>
              <div className="imp-actions">
                <button type="button" className="btn btn-lime" onClick={closeThen(onOpenQuestionBank)}>
                  Buka bank soal CPNS
                </button>
                <button type="button" className="btn btn-outline-ink" onClick={onClose}>
                  Tutup
                </button>
              </div>
            </>
          )}
        </div>

        {phase === 'review' && (
          <footer className="imp-foot">
            <button
              type="button"
              className="btn btn-lime"
              disabled={stats.picked === 0 || saving}
              onClick={handleSave}
            >
              {saving ? 'Menyimpan...' : `Simpan ${stats.picked} soal ke bank soal`}
            </button>
            <button type="button" className="text-link" onClick={onClose}>
              Batal
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}