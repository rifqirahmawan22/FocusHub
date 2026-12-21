import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';
import {
  Upload,
  BookOpen,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  StickyNote,
  Trash2,
  Plus,
  BookmarkCheck,
  Sun,
  Moon,
  FileCode2,
  Eye,
  ScanSearch,
} from 'lucide-react';
import { Card, Badge, ProgressBar } from '../../components/ui/Primitives';
import { db, addPdfBook, deletePdfBook, getPdfFileData } from '../../db/database';
import { formatBytes, formatRelativeDays } from '../../utils/dateUtils';
import PdfQuestionImportModal from './PdfQuestionImportModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function renderInlineMarkdown(text) {
  const parts = [];
  let remaining = text;
  let key = 0;

  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/;
  while (remaining.length > 0) {
    const match = remaining.match(tokenRegex);
    if (!match) {
      parts.push(remaining);
      break;
    }
    if (match.index > 0) {
      parts.push(remaining.slice(0, match.index));
    }
    const token = match[0];
    if (token.startsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-primary border border-outline-variant"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**')) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    }
    remaining = remaining.slice(match.index + token.length);
  }
  return parts;
}

function MarkdownContent({ content = '' }) {
  const lines = content.split(/\r?\n/);
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      elements.push(
        <pre
          key={`code-${i}`}
          className="my-3 overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-low p-3.5 font-mono text-xs text-on-surface"
        >
          {lang && (
            <div className="mb-1.5 text-[10px] uppercase tracking-wider text-on-surface-variant">
              {lang}
            </div>
          )}
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i++;
      continue;
    }

    if (/^###\s+/.test(line)) {
      elements.push(
        <h3 key={i} className="mt-5 mb-2 font-headline text-lg font-semibold text-on-surface">
          {renderInlineMarkdown(line.replace(/^###\s+/, ''))}
        </h3>
      );
    } else if (/^##\s+/.test(line)) {
      elements.push(
        <h2
          key={i}
          className="mt-6 mb-2.5 border-b border-outline-variant pb-1.5 font-headline text-xl font-semibold text-on-surface"
        >
          {renderInlineMarkdown(line.replace(/^##\s+/, ''))}
        </h2>
      );
    } else if (/^#\s+/.test(line)) {
      elements.push(
        <h1 key={i} className="mt-2 mb-3 font-headline text-2xl font-semibold text-primary">
          {renderInlineMarkdown(line.replace(/^#\s+/, ''))}
        </h1>
      );
    } else if (/^---+$/.test(line.trim())) {
      elements.push(<hr key={i} className="my-4 border-outline-variant" />);
    } else if (/^>\s+/.test(line)) {
      elements.push(
        <blockquote
          key={i}
          className="my-2 border-l-4 border-primary bg-primary-container/30 px-3.5 py-2 text-sm italic text-on-surface"
        >
          {renderInlineMarkdown(line.replace(/^>\s+/, ''))}
        </blockquote>
      );
    } else if (/^[-*]\s+/.test(line.trim())) {
      const listItems = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="my-2 list-disc pl-5 space-y-1 text-sm text-on-surface">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    } else if (/^\d+\.\s+/.test(line.trim())) {
      const listItems = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-2 list-decimal pl-5 space-y-1 text-sm text-on-surface">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    } else if (line.trim() === '') {
      elements.push(<div key={i} className="h-2" />);
    } else {
      elements.push(
        <p key={i} className="text-sm leading-relaxed text-on-surface">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
    i++;
  }

  return <div className="space-y-1">{elements}</div>;
}

export default function PdfLibraryView({
  pdfBooks = [], pdfNotes = [], requestedBookId, onClearRequestedBook,
  readTargetPages = 0, apiKey, onOpenSettings, onOpenQuestionBank,
}) {
  const [activeBookId, setActiveBookId] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [showNotes, setShowNotes] = useState(true);
  const [readerDarkBg, setReaderDarkBg] = useState(false);
  const [showRawMarkdown, setShowRawMarkdown] = useState(false);
  const [pageInput, setPageInput] = useState('1');
  const [noteText, setNoteText] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [renderError, setRenderError] = useState(null);
  const [initialPageOnOpen, setInitialPageOnOpen] = useState(1);

  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);

  const activeBook = pdfBooks.find((b) => b.id === activeBookId) || null;

  useEffect(() => {
    if (!requestedBookId) return;
    const found = pdfBooks.find((b) => b.id === requestedBookId);
    if (found) setActiveBookId(found.id);
    onClearRequestedBook?.();
  }, [requestedBookId, pdfBooks, onClearRequestedBook]);

  useEffect(() => {
    let cancelled = false;
    setPdfDoc(null);
    setRenderError(null);

    if (!activeBook || activeBook.fileType === 'markdown') return undefined;

 (async () => {
    try {
      const data = await getPdfFileData(activeBook.id);
      if (!data) throw new Error('berkas PDF tidak ditemukan di penyimpanan');
      const buffer = data instanceof ArrayBuffer ? data.slice(0) : await data.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer });
      const doc = await loadingTask.promise;
      if (cancelled) return;

      setPdfDoc(doc);
      setTotalPages(doc.numPages);
      const startPage = Math.min(Math.max(1, activeBook.currentPage || 1), doc.numPages);
      setCurrentPage(startPage);
      setInitialPageOnOpen(startPage);
      setPageInput(String(startPage));

      if (!activeBook.totalPages || activeBook.totalPages !== doc.numPages) {
        await db.pdfBooks.update(activeBook.id, { totalPages: doc.numPages });
      }
    } catch (err) {
      if (!cancelled) {
        setRenderError('Gagal memuat file PDF: ' + (err.message || 'Unknown error'));
      }
    }
  })();

  return () => {
    cancelled = true;
  };
}, [activeBookId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    (async () => {
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;

        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const task = page.render({ canvasContext: context, transform, viewport });
        renderTaskRef.current = task;
        await task.promise;

        if (!cancelled && activeBookId) {
          await db.pdfBooks.update(activeBookId, {
            currentPage,
            lastReadAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          setRenderError('Gagal merender halaman PDF.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, scale, activeBookId]);

  const goToPage = useCallback(
    (target) => {
      const num = Math.min(Math.max(1, target), totalPages || 1);
      setCurrentPage(num);
      setPageInput(String(num));
    },
    [totalPages]
  );

  const handleFileUpload = async (files) => {
    const file = files?.[0];
    if (!file) return;
    const isMarkdown =
      /\.(md|markdown|txt)$/i.test(file.name) ||
      file.type === 'text/markdown' ||
      file.type === 'text/plain';
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    if (!isMarkdown && !isPdf) {
      alert('Format file harus berupa .pdf atau .md (Markdown).');
      return;
    }

    setIsUploading(true);
    try {
      if (isMarkdown) {
        const text = await file.text();
        const newId = await db.pdfBooks.add({
          title: file.name.replace(/\.(md|markdown|txt)$/i, ''),
          fileName: file.name,
          fileType: 'markdown',
          fileSize: file.size,
          totalPages: 1,
          currentPage: 1,
          markdownText: text,
          createdAt: new Date().toISOString(),
          lastReadAt: new Date().toISOString(),
        });
        setShowRawMarkdown(false);
        setActiveBookId(newId);
        if (autoScan) setImportBookId(newId); 
      } else {
        const arrayBuffer = await file.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
        const newId = await addPdfBook(
          {
            title: file.name.replace(/\.pdf$/i, ''),
            fileName: file.name,
            fileType: 'pdf',
            fileSize: file.size,
            totalPages: doc.numPages,
            currentPage: 1,
            createdAt: new Date().toISOString(),
            lastReadAt: new Date().toISOString(),
          },
          arrayBuffer
        );
        setActiveBookId(newId);
        if (autoScan) setImportBookId(newId);
      }
    } catch (err) {
      alert('Gagal membaca file: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteBook = async (id, e) => {
    e.stopPropagation();
    await deletePdfBook(id);
    if (activeBookId === id) {
      setActiveBookId(null);
      setPdfDoc(null);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || !activeBookId) return;
    await db.pdfNotes.add({
      bookId: activeBookId,
      page: currentPage,
      text: noteText.trim(),
      createdAt: new Date().toISOString(),
    });
    setNoteText('');
  };

  const bookNotes = pdfNotes
    .filter((n) => n.bookId === activeBookId)
    .sort((a, b) => a.page - b.page || new Date(b.createdAt) - new Date(a.createdAt));
  
  const [autoScan, setAutoScan] = useState(true);

  const [importBookId, setImportBookId] = useState(null);
  const importBook = pdfBooks.find((b) => b.id === importBookId) || null;

  const importModal = importBook && (
    <PdfQuestionImportModal
      open
      book={importBook}
      apiKey={apiKey}
      onClose={() => setImportBookId(null)}
      onOpenSettings={onOpenSettings}
      onOpenQuestionBank={onOpenQuestionBank}
    />
  );

  if (activeBook) {
    const isMarkdownBook = activeBook.fileType === 'markdown';
    const pagesAdvanced = Math.max(0, currentPage - initialPageOnOpen);

    return (
      <div className="flex flex-col h-[calc(100vh-8.5rem)] space-y-3">
        <Card className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveBookId(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Library
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-on-surface truncate">{activeBook.title}</h2>
              <div className="flex items-center gap-2 text-[11px] text-primary font-medium">
                <BookmarkCheck className="h-3 w-3" />
                <span>Auto-bookmark aktif (Hal. {currentPage})</span>
                {readTargetPages > 0 && (
                  <Badge variant="success">
                    Target Fokus: {Math.min(pagesAdvanced, readTargetPages)}/{readTargetPages} hal
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isMarkdownBook ? (
              <button
                type="button"
                onClick={() => setShowRawMarkdown((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface"
              >
                {showRawMarkdown ? (
                  <>
                    <Eye className="h-3.5 w-3.5 text-primary" />
                    Rendered View
                  </>
                ) : (
                  <>
                    <FileCode2 className="h-3.5 w-3.5 text-primary" />
                    Raw Source
                  </>
                )}
              </button>
            ) : (
              <>
                <div className="flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-low px-2 py-1">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className="rounded p-1 text-on-surface hover:bg-surface disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      goToPage(Number(pageInput) || 1);
                    }}
                    className="flex items-center gap-1 text-xs font-mono"
                  >
                    <input
                      type="text"
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      className="w-10 rounded bg-surface-container border border-outline-variant px-1.5 py-0.5 text-center text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <span className="text-on-surface-variant">/ {totalPages || '?'}</span>
                  </form>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className="rounded p-1 text-on-surface hover:bg-surface disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-low px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
                    className="rounded p-1 text-on-surface hover:bg-surface"
                    title="Perkecil"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-12 text-center font-mono text-xs text-on-surface">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))}
                    className="rounded p-1 text-on-surface hover:bg-surface"
                    title="Perbesar"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setReaderDarkBg((v) => !v)}
                  className="rounded-lg border border-outline-variant bg-surface-container-low p-2 text-on-surface hover:bg-surface"
                  title="Ubah latar area baca"
                >
                  {readerDarkBg ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                showNotes
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline-variant bg-surface-container-low text-on-surface'
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
              Catatan ({bookNotes.length})
            </button>
          </div>
        </Card>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {isMarkdownBook ? (
            <div
              className={`${
                showNotes ? 'lg:col-span-8' : 'lg:col-span-12'
              } rounded-xl border border-outline-variant bg-surface-container overflow-auto p-6 lg:p-8`}
            >
              {showRawMarkdown ? (
                <pre className="font-mono text-xs leading-relaxed text-on-surface whitespace-pre-wrap">
                  {activeBook.markdownText || ''}
                </pre>
              ) : (
                <div className="max-w-3xl mx-auto">
                  <MarkdownContent content={activeBook.markdownText || ''} />
                </div>
              )}
            </div>
          ) : (
            <div
              className={`${
                showNotes ? 'lg:col-span-8' : 'lg:col-span-12'
              } rounded-xl border border-outline-variant overflow-auto flex justify-center p-4 lg:p-6 ${
                readerDarkBg ? 'bg-neutral-900' : 'bg-surface-container-low'
              }`}
            >
              {renderError ? (
                <div className="self-center text-xs text-error">{renderError}</div>
              ) : (
                <canvas ref={canvasRef} className="shadow-xl rounded h-fit" />
              )}
            </div>
          )}

          {showNotes && (
            <Card className="lg:col-span-4 flex flex-col min-h-0 p-4">
              <div className="flex items-center justify-between border-b border-outline-variant pb-3">
                <div className="flex items-center gap-2">
                  <StickyNote className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold text-on-surface">Quick Notes</h3>
                </div>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  Pin di Hal. {currentPage}
                </span>
              </div>

              <form onSubmit={handleAddNote} className="mt-3 space-y-2">
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={`Tulis rangkuman atau rumus penting dari halaman ${currentPage}...`}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low p-2.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 py-2 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Simpan Catatan (Hal. {currentPage})
                </button>
              </form>

              <div className="mt-4 flex-1 overflow-y-auto space-y-2.5 pr-1">
                {bookNotes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-on-surface-variant">
                    Belum ada catatan untuk buku ini.
                  </div>
                ) : (
                  bookNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-outline-variant bg-surface-container-low/60 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => goToPage(note.page)}
                          className="rounded bg-primary-container px-2 py-0.5 font-mono text-[11px] font-bold text-on-primary-container hover:opacity-80"
                        >
                          Hal. {note.page}
                        </button>
                        <button
                          type="button"
                          onClick={() => db.pdfNotes.delete(note.id)}
                          className="text-on-surface-variant hover:text-error"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-on-surface whitespace-pre-line leading-relaxed">
                        {note.text}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}
        </div>
         {importModal}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          handleFileUpload(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDraggingFile
            ? 'border-primary bg-primary-container/30'
            : 'border-outline bg-surface-container-low hover:border-primary'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-warning-container text-on-warning-container">
          <Upload className="h-6 w-6" />
        </div>
        <h2 className="mt-3 font-headline text-xl font-semibold text-on-surface">
          Unggah Modul CPNS atau E-Book QA (.pdf / .md)
        </h2>
        <p className="mt-1 text-xs text-on-surface-variant">
          Mendukung file <strong>PDF</strong> maupun <strong>Markdown (.md)</strong>. Disimpan
          langsung di IndexedDB browser Anda (100% privat &amp; offline).
        </p>

        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary text-on-primary hover:opacity-90 px-5 py-2.5 text-xs font-bold">
          <Plus className="h-4 w-4" />
          <span>{isUploading ? 'Memproses File...' : 'Pilih File PDF / Markdown'}</span>
          <input
            type="file"
            accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
            onChange={(e) => {
              handleFileUpload(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
        <label className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-on-surface cursor-pointer">
          <input type="checkbox" checked={autoScan} onChange={(e) => setAutoScan(e.target.checked)} className="h-4 w-4 accent-primary" />
        Ini e-book soal CPNS — scan & masukkan ke Bank Soal otomatis
        </label>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-headline text-lg font-semibold text-on-surface">
            Koleksi PDF Tersimpan ({pdfBooks.length})
          </h3>
        </div>

        {pdfBooks.length === 0 ? (
          <Card className="p-10 text-center text-xs text-on-surface-variant">
            Belum ada e-book di Library. Tarik file PDF ke kotak di atas untuk mulai membaca
            dengan fitur auto-bookmark &amp; catatan samping.
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pdfBooks.map((book) => {
              const progress =
                book.totalPages > 0
                  ? Math.round(((book.currentPage || 1) / book.totalPages) * 100)
                  : 0;
              return (
                <Card
                  key={book.id}
                  onClick={() => setActiveBookId(book.id)}
                  className="p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning-container text-on-warning-container">
                          {book.fileType === 'markdown' ? (
                            <FileCode2 className="h-5 w-5" />
                          ) : (
                            <BookOpen className="h-5 w-5" />
                          )}
                        </div>
                        <Badge variant={book.fileType === 'markdown' ? 'primary' : 'warning'}>
                          {book.fileType === 'markdown' ? 'MD' : 'PDF'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setImportBookId(book.id);
                          }}
                          className="rounded-lg p-1.5 text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container"
                          title="Scan soal CPNS ke Bank Soal"
                        >
                          <ScanSearch className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteBook(book.id, e)}
                          className="rounded-lg p-1.5 text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
                          title="Hapus E-Book"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <h4 className="mt-3 text-sm font-bold text-on-surface line-clamp-2">
                      {book.title}
                    </h4>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-on-surface-variant">
                      <span>{formatBytes(book.fileSize)}</span>
                      <span>•</span>
                      <span>Dibaca {formatRelativeDays(book.lastReadAt || book.createdAt)}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-primary font-bold">
                        Hal. {book.currentPage || 1} / {book.totalPages || '?'}
                      </span>
                      <span className="text-on-surface-variant">{progress}%</span>
                    </div>
                    <ProgressBar value={progress} colorClass="bg-primary" />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      {importModal}
    </div>
  );
}
