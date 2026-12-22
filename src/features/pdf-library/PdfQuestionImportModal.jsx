// src/features/pdf-library/PdfQuestionImportModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { extractPdfPages, extractQuestionsFromPages, saveQuestionsToBank } from '../../services/pdfQuestionImport';
import { getPdfFileData } from '../../db/database';
import './importModal.css';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function PdfQuestionImportModal({ open, book, apiKey, onClose, onOpenSettings, onOpenQuestionBank }) {
  const [phase, setPhase] = useState('scanning'); // scanning | analyzing | review | saved | error
  const [progress, setProgress] = useState({ label: '', percent: 0, found: 0 });
  const [questions, setQuestions] = useState([]);
  const [selected, setSelected] = useState({});
  const [error, setError] = useState(null);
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
            setProgress({ label: `Membaca teks halaman ${current} dari ${total}`, percent: Math.round((current / total) * 20), found: 0 });
          });
        }
        if (token.cancelled) return;

        const chars = pages.reduce((s, p) => s + (p.text || '').trim().length, 0);
        if (chars < pages.length * 30) {
          throw new Error('Hampir tidak ada teks yang terbaca. PDF ini kemungkinan hasil scan (gambar) sehingga butuh OCR, dan itu belum didukung.');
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
            setProgress({ label: `Menganalisis bagian ${Math.min(current + 1, total)} dari ${total}`, percent: 20 + Math.round(percent * 0.8), found });
          },
        });
        if (token.cancelled) return;
        if (res.questions.length === 0) {
          throw new Error('Tidak ditemukan soal pilihan ganda di file ini. Pastikan e-book berisi soal beserta opsi A–E dalam bentuk teks.');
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

    return () => { token.cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bookId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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

  const closeThen = (next) => () => { onClose(); next?.(); };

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
                {Array.from({ length: 20 }, (_, i) => <i key={i} className={i < Math.floor(progress.percent / 5) ? 'on' : ''} />)}
              </div>
              <p className="t-17 tabular">Soal ditemukan: {progress.found}</p>
              <p className="t-14 muted">E-book tebal bisa memakan beberapa menit. Jangan tutup tab selama proses berjalan.</p>
              {phase === 'analyzing' && (
                <button type="button" className="btn btn-outline-ink imp-fit" onClick={() => { tokenRef.current.stop = true; }}>
                  Hentikan dan pakai hasil sejauh ini
                </button>
              )}
            </>
          )}

          {phase === 'error' && (
            <>
              <div className="imp-status" role="alert">
                <i className="imp-mark hatch" />
                <p className="t-17">{error?.message}</p>
              </div>
              <div className="imp-actions">
                <button type="button" className="btn btn-outline-ink" onClick={onClose}>Tutup</button>
                {error?.noKey && <button type="button" className="btn btn-lime" onClick={closeThen(onOpenSettings)}>Atur API key</button>}
              </div>
            </>
          )}

          {phase === 'review' && (
            <>
              <div className="imp-actions imp-summary t-14 tabular">
                <strong>{stats.total} soal ditemukan</strong>
                <span>TWK {stats.TWK}</span>
                <span>TIU {stats.TIU}</span>
                <span>TKP {stats.TKP}</span>
                {stats.ai > 0 && <span className="imp-inline"><i className="imp-mark sm hatch" />{stats.ai} kunci perkiraan AI</span>}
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
                    <input type="checkbox" checked={Boolean(selected[i])} onChange={() => setSelected((s) => ({ ...s, [i]: !s[i] }))} />
                    <div>
                      <div className="imp-between">
                        <span className="t-14"><strong>#{i + 1}</strong> {q.subtes}, {q.sub_materi}</span>
                        {q.sumberHalaman && <span className="t-12 muted">hal. {q.sumberHalaman}</span>}
                      </div>
                      <p className="t-14 imp-stem">{q.question}</p>
                      <div className="imp-actions t-14">
                        <span>Kunci: {LETTERS[q.correctIndex]}, {q.options[q.correctIndex]}</span>
                        <span className="imp-inline t-12">
                          {q.jawabanSumber === 'ai'
                            ? <><i className="imp-mark sm hatch" />perkiraan AI</>
                            : <><i className="imp-mark sm"><Check size={10} /></i>dari buku</>}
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
                <i className="imp-mark"><Check size={12} /></i>
                <p className="t-17 tabular">
                  {saveInfo?.added > 0
                    ? `${saveInfo.added} soal masuk ke bank soal dalam ${saveInfo.packets} paket.`
                    : 'Tidak ada soal baru yang ditambahkan.'}
                  {saveInfo?.skipped > 0 && ` ${saveInfo.skipped} soal dilewati karena sudah ada.`}
                </p>
              </div>
              <div className="imp-actions">
                <button type="button" className="btn btn-lime" onClick={closeThen(onOpenQuestionBank)}>Buka bank soal CPNS</button>
                <button type="button" className="btn btn-outline-ink" onClick={onClose}>Tutup</button>
              </div>
            </>
          )}
        </div>

        {phase === 'review' && (
          <footer className="imp-foot">
            <button type="button" className="btn btn-lime" disabled={stats.picked === 0 || saving} onClick={handleSave}>
              {saving ? 'Menyimpan...' : `Simpan ${stats.picked} soal ke bank soal`}
            </button>
            <button type="button" className="text-link" onClick={onClose}>Batal</button>
          </footer>
        )}
      </section>
    </div>
  );
}