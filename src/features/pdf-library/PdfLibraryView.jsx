import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, addPdfBook, deletePdfBook, getPdfFileData } from '../../db/database';
import { formatBytes, formatRelativeDays, getDaysRemaining } from '../../utils/dateUtils';
import PdfQuestionImportModal from './PdfQuestionImportModal';
import './library.css';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function inline(text) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/).map((t, i) => {
    if (i % 2 === 0) return t;
    if (t[0] === '`') return <code key={i}>{t.slice(1, -1)}</code>;
    if (t.startsWith('**')) return <strong key={i}>{t.slice(2, -2)}</strong>;
    if (t[0] === '*') return <em key={i}>{t.slice(1, -1)}</em>;
    const m = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!m) return t;
    return <a key={i} href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a>;
  });
}

function Markdown({ content, fontSize }) {
  const lines = content.split(/\r?\n/);
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    if (line.trim().startsWith('```')) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      out.push(<pre key={key}><code>{code.join('\n')}</code></pre>);
      continue;
    }
    const list = [/^[-*]\s+/, /^\d+\.\s+/].find((re) => re.test(line.trim()));
    if (list && !/^---+$/.test(line.trim())) {
      const items = [];
      while (i < lines.length && list.test(lines[i].trim())) items.push(lines[i++].trim().replace(list, ''));
      const Tag = list.source.includes('d+') ? 'ol' : 'ul';
      out.push(<Tag key={key}>{items.map((t, n) => <li key={n}>{inline(t)}</li>)}</Tag>);
      continue;
    }
    const head = line.match(/^(#{1,3})\s+(.*)/);
    if (head) {
      const H = `h${head[1].length}`;
      out.push(<H key={key}>{inline(head[2])}</H>);
    } else if (/^---+$/.test(line.trim())) out.push(<hr key={key} />);
    else if (/^>\s+/.test(line)) out.push(<blockquote key={key}>{inline(line.replace(/^>\s+/, ''))}</blockquote>);
    else if (line.trim()) out.push(<p key={key}>{inline(line)}</p>);
    i++;
  }
  return (
    <article className="lib-md" style={fontSize ? { fontSize: `${fontSize}px` } : undefined}>
      {out}
    </article>
  );
}

export default function PdfLibraryView({
  pdfBooks = [], pdfNotes = [], requestedBookId, onClearRequestedBook,
  readTargetPages = 0, apiKey, onOpenSettings, onOpenQuestionBank, onTriggerFocus,
}) {
  const [bookId, setBookId] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [showNotes, setShowNotes] = useState(true);
  const [dark, setDark] = useState(false);
  const [raw, setRaw] = useState(false);
  const [pageInput, setPageInput] = useState('1');
  const [noteText, setNoteText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [startPage, setStartPage] = useState(1);
  const [autoScan, setAutoScan] = useState(true);
  const [importId, setImportId] = useState(null);
  const canvasRef = useRef(null);
  const taskRef = useRef(null);
  const fileRef = useRef(null);
  const targets = useLiveQuery(() => db.settings.get('targets'), [])?.value;

  const book = pdfBooks.find((b) => b.id === bookId) || null;
  const importBook = pdfBooks.find((b) => b.id === importId) || null;

  useEffect(() => {
    if (!requestedBookId) return;
    if (pdfBooks.some((b) => b.id === requestedBookId)) setBookId(requestedBookId);
    onClearRequestedBook?.();
  }, [requestedBookId, pdfBooks, onClearRequestedBook]);

  useEffect(() => {
    let cancelled = false;
    setPdfDoc(null);
    setError(null);
    setPage(1);
    setPageInput('1');
    setStartPage(1);
    setTotal(1);
    if (!book || book.fileType === 'markdown') return undefined;
    (async () => {
      try {
        const data = await getPdfFileData(book.id);
        if (!data) throw new Error('berkas PDF tidak ditemukan di penyimpanan');
        const buffer = data instanceof ArrayBuffer ? data.slice(0) : await data.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
        if (cancelled) return;
        const start = Math.min(Math.max(1, book.currentPage || 1), doc.numPages);
        setPdfDoc(doc);
        setTotal(doc.numPages);
        setPage(start);
        setStartPage(start);
        setPageInput(String(start));
        if (book.totalPages !== doc.numPages) await db.pdfBooks.update(book.id, { totalPages: doc.numPages });
      } catch (err) {
        if (!cancelled) setError('Gagal memuat file PDF: ' + (err.message || 'Unknown error'));
      }
    })();
    return () => { cancelled = true; };
  }, [book?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pdfDoc) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const pdfPage = await pdfDoc.getPage(page);
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const viewport = pdfPage.getViewport({ scale });
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        taskRef.current = pdfPage.render({
          canvasContext: canvas.getContext('2d'),
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null,
          viewport,
        });
        await taskRef.current.promise;
        if (!cancelled && bookId) {
          await db.pdfBooks.update(bookId, { currentPage: page, lastReadAt: new Date().toISOString() });
        }
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) setError('Gagal merender halaman PDF.');
      }
    })();
    return () => { cancelled = true; taskRef.current?.cancel(); };
  }, [pdfDoc, page, scale, bookId]);

  const goTo = useCallback((target) => {
    const n = Math.min(Math.max(1, target), total || 1);
    setPage(n);
    setPageInput(String(n));
  }, [total]);

  const upload = async (files) => {
    const file = files?.[0];
    if (!file) return;
    const isMd = /\.(md|markdown|txt)$/i.test(file.name) || file.type === 'text/markdown' || file.type === 'text/plain';
    if (!isMd && file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      window.alert('Format file harus berupa .pdf atau .md (Markdown).');
      return;
    }
    setUploading(true);
    try {
      const now = new Date().toISOString();
      const meta = {
        title: file.name.replace(/\.(pdf|md|markdown|txt)$/i, ''), fileName: file.name,
        fileSize: file.size, currentPage: 1, createdAt: now, lastReadAt: now,
      };
      let id;
      if (isMd) {
        id = await db.pdfBooks.add({ ...meta, fileType: 'markdown', totalPages: 1, markdownText: await file.text() });
        setRaw(false);
      } else {
        const buffer = await file.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
        const pageCount = doc.numPages;
        if (typeof doc.destroy === 'function') await doc.destroy();
        id = await addPdfBook({ ...meta, fileType: 'pdf', totalPages: pageCount }, buffer);
      }
      setBookId(id);
      if (autoScan) setImportId(id);
    } catch (err) {
      window.alert('Gagal membaca file: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const addNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || !bookId) return;
    await db.pdfNotes.add({ bookId, page, text: noteText.trim(), createdAt: new Date().toISOString() });
    setNoteText('');
  };

  const modal = importBook && (
    <PdfQuestionImportModal open book={importBook} apiKey={apiKey} onClose={() => setImportId(null)}
      onOpenSettings={onOpenSettings} onOpenQuestionBank={onOpenQuestionBank} />
  );

  if (book) {
    const isMd = book.fileType === 'markdown';
    const notes = pdfNotes.filter((n) => n.bookId === bookId)
      .sort((a, b) => a.page - b.page || new Date(b.createdAt) - new Date(a.createdAt));
    const read = Math.min(Math.max(0, page - startPage), readTargetPages);
    const mdFontSize = Math.max(12, Math.min(28, Math.round(17 * (scale / 1.25))));

    return (
      <div className="lib-reader-wrap">
        <div className="lib-row lib-head">
          <div>
            <button type="button" className="lib-back" onClick={() => setBookId(null)}>
              <span aria-hidden="true">‹</span>
              <span>Kembali ke perpustakaan</span>
            </button>
            <h1 className="t-28">{book.title}</h1>
            <span className="t-12 muted">
              {isMd ? 'Markdown, 1 halaman' : `Penanda otomatis aktif, halaman ${page} dari ${total}`}
            </span>
          </div>
          {readTargetPages > 0 && (
            <div className="lib-inline">
              <span className="t-14">{read} dari {readTargetPages} halaman target fokus</span>
              <span className="lib-segs">
                {Array.from({ length: readTargetPages }, (_, i) => <i key={i} className={i < read ? 'on' : ''} />)}
              </span>
            </div>
          )}
        </div>

        <div className="lib-row lib-controls">
          {isMd ? (
            <button type="button" className="text-link" onClick={() => setRaw((v) => !v)}>
              {raw ? 'Lihat tampilan' : 'Lihat sumber'}
            </button>
          ) : (
            <form className="lib-inline" onSubmit={(e) => { e.preventDefault(); goTo(Number(pageInput) || 1); }}>
              <button type="button" className="text-link" disabled={page <= 1} onClick={() => goTo(page - 1)}>Sebelumnya</button>
              <input className="lib-page" value={pageInput} onChange={(e) => setPageInput(e.target.value)} aria-label="Halaman saat ini" />
              <span className="t-12 muted">/ {total}</span>
              <button type="button" className="text-link" disabled={page >= total} onClick={() => goTo(page + 1)}>Selanjutnya</button>
            </form>
          )}
          <div className="lib-inline">
            <button type="button" className="lib-step" aria-label="Perkecil" onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}>−</button>
            <span className="t-12 tabular">{Math.round(scale * 100)}%</span>
            <button type="button" className="lib-step" aria-label="Perbesar" onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))}>+</button>
            <button type="button" className="t-14 muted lib-theme-btn" onClick={() => setDark((v) => !v)}>
              Latar: {dark ? 'gelap' : 'terang'}
            </button>
            <button type="button" className={`lib-tab ${showNotes ? 'on' : ''}`} aria-pressed={showNotes} onClick={() => setShowNotes((v) => !v)}>
              Catatan ({notes.length})
            </button>
          </div>
        </div>

        <div className={`lib-reader ${showNotes ? '' : 'wide'}`}>
          <div className={`lib-stage ${dark ? 'dark' : ''}`}>
            {isMd ? (
              <div className="lib-sheet lib-md-sheet">
                {raw ? (
                  <pre className="lib-raw" style={{ fontSize: `${Math.max(11, mdFontSize - 4)}px` }}>
                    {book.markdownText || ''}
                  </pre>
                ) : (
                  <Markdown content={book.markdownText || ''} fontSize={mdFontSize} />
                )}
              </div>
            ) : error ? (
              <p className="t-14">{error}</p>
            ) : (
              <canvas ref={canvasRef} className="lib-sheet" />
            )}
          </div>
          {showNotes && (
            <aside className="lib-notes">
              <div>
                <h2 className="t-28">Catatan</h2>
                <span className="t-12 muted">Disematkan di hal. {page}</span>
              </div>
              <form onSubmit={addNote}>
                <textarea rows={3} value={noteText} onChange={(e) => setNoteText(e.target.value)}
                  placeholder={`Tulis rangkuman atau rumus penting dari halaman ${page}`} aria-label="Tulis catatan" />
                <button type="submit" className="btn btn-lime">Simpan catatan, hal. {page}</button>
              </form>
              <div>
                {notes.length === 0 && <p className="t-14 muted">Belum ada catatan untuk buku ini.</p>}
                {notes.map((n) => (
                  <div key={n.id} className="lib-note">
                    <div className="lib-row">
                      <button type="button" className="text-link" onClick={() => goTo(n.page)}>Hal. {n.page}</button>
                      <button type="button" className="text-link muted" onClick={() => db.pdfNotes.delete(n.id)}>Hapus</button>
                    </div>
                    <p className="t-14">{n.text}</p>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>
        {modal}
      </div>
    );
  }

  const main = pdfBooks.filter((b) => b.fileType !== 'markdown' && b.totalPages > 0)
    .sort((a, b) => new Date(b.lastReadAt || b.createdAt) - new Date(a.lastReadAt || a.createdAt))[0];
  const days = getDaysRemaining(targets?.cpnsDate);
  const left = main ? main.totalPages - (main.currentPage || 1) : 0;
  const daily = left > 0 && days > 0 ? Math.ceil(left / days) : 0;
  const pick = () => fileRef.current?.click();

  return (
    <>
      <section className="hero-band cpns-hero cpns-fullbleed -mt-8">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="t-200 countdown-num">{days === null ? '--' : Math.max(0, days)}</div>
            <p className="t-17">hari menuju SKD</p>
          </div>
          <div className="hero-right">
            <h1 className="t-48">
              {pdfBooks.length === 0 ? 'Belum ada buku di perpustakaan'
                : daily ? `Baca ${daily} halaman sehari, buku utama tamat sebelum SKD` : 'Lanjutkan bacaanmu'}
            </h1>
            <p className="t-17">
              {pdfBooks.length === 0 ? 'Unggah modul CPNS atau e-book QA, lalu baca sedikit setiap hari.'
                : main ? `Sisa ${left} halaman di ${main.title}.` : 'Pilih catatan di koleksi untuk mulai membaca.'}
            </p>
            <div className="hero-actions">
              <button type="button" className="btn btn-lime" onClick={main ? () => setBookId(main.id) : pick}>{main ? 'Lanjut baca' : 'Pilih file'}</button>
              {onTriggerFocus && <button type="button" className="btn btn-outline-light" onClick={onTriggerFocus}>Mode fokus</button>}
            </div>
          </div>
        </div>
      </section>

      <div className="lib-main">
        <section className="cpns-sec-grid">
          <div className="cpns-sec-title"><h2 className="t-28">Koleksi</h2></div>
          <div className="cpns-sec-body">
            {pdfBooks.length === 0 ? <p className="t-14 muted">Buku yang Anda unggah akan muncul di sini beserta progres bacanya.</p> : (
              <div>
                <h3 className="t-28 lib-count">{pdfBooks.length} buku tersimpan</h3>
                {pdfBooks.map((b) => {
                  const md = b.fileType === 'markdown';
                  const pct = b.totalPages > 0 ? Math.round(((b.currentPage || 1) / b.totalPages) * 100) : 0;
                  return (
                    <article key={b.id} className="lib-row lib-book">
                      <div>
                        <span className="t-12 muted">{md ? 'Markdown' : 'PDF'}</span>
                        <h4 className="t-17">{b.title}</h4>
                        <span className="t-14 muted">{formatBytes(b.fileSize)}, dibaca {formatRelativeDays(b.lastReadAt || b.createdAt).toLowerCase()}</span>
                      </div>
                      <div className="lib-progress">
                        {!md && <div className="lib-segs">{Array.from({ length: 40 }, (_, i) => <i key={i} className={i < Math.round(pct * 0.4) ? 'on' : ''} />)}</div>}
                        <span className="t-14">{md ? 'Tampilan Markdown, 1 halaman' : `Hal. ${b.currentPage || 1} dari ${b.totalPages || '?'}, ${pct}%`}</span>
                        <div className="lib-inline">
                          <button type="button" className="text-link" onClick={() => setBookId(b.id)}>Lanjut baca</button>
                          <button type="button" className="text-link" onClick={() => setImportId(b.id)}>Pindai soal CPNS</button>
                          <button type="button" className="text-link muted" onClick={() => deletePdfBook(b.id)}>Hapus</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="cpns-sec-grid">
          <div className="cpns-sec-title"><h2 className="t-28">Tambah buku</h2></div>
          <div className="cpns-sec-body">
            <div className="lib-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}>
              <p className="t-17">Seret file PDF atau Markdown ke sini</p>
              <p className="t-14 muted">Format .pdf, .md, dan .txt. File tersimpan di browser Anda.</p>
              <button type="button" className="btn btn-outline-ink btn-sm" onClick={pick} disabled={uploading}>{uploading ? 'Memproses file...' : 'Pilih file'}</button>
            </div>
            <label className="lib-check">
              <input type="checkbox" checked={autoScan} onChange={(e) => setAutoScan(e.target.checked)} />
              <span>
                <strong className="t-14">Ini e-book soal CPNS, pindai dan masukkan ke bank soal otomatis</strong>
                <span className="t-12 muted">Fitur pindai mengirim teks halaman ke Gemini untuk dibaca. File aslinya tidak ikut terkirim.</span>
              </span>
            </label>
          </div>
        </section>
      </div>

      <input ref={fileRef} type="file" hidden accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
        onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      {modal}
    </>
  );
}