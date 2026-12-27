// src/services/pdfQuestionImport.js
import * as pdfjsLib from 'pdfjs-dist';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from '../db/database';

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
];
const MAX_CHARS_PER_CHUNK = 5500;
const OVERLAP_CHARS = 1000;
const CHUNK_DELAY_MS = 800;
const REQUEST_TIMEOUT_MS = 50000;
const MAX_CONSECUTIVE_FAILURES = 3;
const PACKET_SIZE = 30;

/* ------------------------------------------------------------------ */
/* Helper waktu, pembatalan, JSON, error                               */
/* ------------------------------------------------------------------ */
function delayWithCancel(ms, shouldCancel) {
  return new Promise((resolve) => {
    const start = Date.now();
    const step = () => {
      if (shouldCancel?.()) {
        resolve(false);
        return;
      }
      const left = ms - (Date.now() - start);
      if (left <= 0) {
        resolve(true);
        return;
      }
      setTimeout(step, Math.min(200, left));
    };
    step();
  });
}

function withTimeout(promise, ms, label = 'Permintaan Gemini') {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timeout setelah ${Math.round(ms / 1000)} detik.`)),
      ms
    );
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function safeExtractJson(rawText) {
  if (typeof rawText !== 'string') {
    throw new SyntaxError('Respons bukan teks.');
  }
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new SyntaxError('JSON tidak valid atau terpotong.');
  }
}

function isFatalAuthError(err) {
  const status = Number(err?.status || err?.code || 0);
  if ([400, 401, 403].includes(status)) return true;
  const msg = String(err?.message || err).toUpperCase();
  return (
    msg.includes('API_KEY') ||
    msg.includes('API KEY') ||
    msg.includes('INVALID_ARGUMENT')
  );
}

function isRetryableError(err) {
  const status = Number(err?.status || err?.code || 0);
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || err).toUpperCase();
  return (
    msg.includes('TIMEOUT') ||
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVERLOADED') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('INTERNAL') ||
    msg.includes('FAILED TO FETCH') ||
    msg.includes('RESPONS KOSONG')
  );
}

function makeCancelError() {
  const err = new Error('Proses pemindaian dihentikan.');
  err.isCancelled = true;
  return err;
}

/* ------------------------------------------------------------------ */
/* 1. Ekstrak teks PDF per halaman (aman untuk PDF tebal)              */
/* ------------------------------------------------------------------ */
export async function extractPdfPages(fileData, onProgress) {
  const buffer =
    fileData instanceof ArrayBuffer ? fileData.slice(0) : await fileData.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];

  try {
    for (let p = 1; p <= doc.numPages; p++) {
      try {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        let text = '';
        let lastY = null;

        for (const item of content.items) {
          if (typeof item.str !== 'string') continue;
          const y = item.transform?.[5] ?? 0;
          if (lastY !== null && Math.abs(y - lastY) > 2) {
            text += '\n';
          } else if (text && !/\s$/.test(text) && !/^\s/.test(item.str)) {
            text += ' ';
          }
          text += item.str;
          lastY = y;
        }

        pages.push({ page: p, text });
        page.cleanup();
      } catch (pageErr) {
        console.warn(`[PDF Import] Gagal membaca halaman ${p}:`, pageErr);
        pages.push({ page: p, text: '' });
      }
      onProgress?.({ current: p, total: doc.numPages });
      if (p % 10 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  } finally {
    if (typeof doc.destroy === 'function') {
      await doc.destroy();
    }
  }
  return pages;
}

/* ------------------------------------------------------------------ */
/* 2. Potong teks jadi chunk ringan dengan overlap ekor (~1000 char)   */
/* ------------------------------------------------------------------ */
function takeTailOverlap(text, pageNum, maxLen = OVERLAP_CHARS) {
  if (!text) return '';
  const tail = text.slice(-maxLen);
  const nl = tail.indexOf('\n');
  const clean = nl > 0 && nl < maxLen / 2 ? tail.slice(nl + 1).trim() : tail.trim();
  return clean ? `[Lanjutan Hal. ${pageNum}]\n${clean}` : '';
}

function sliceLongText(text, limit) {
  const parts = [];
  let buf = '';
  for (const line of text.split('\n')) {
    if (line.length > limit) {
      if (buf.trim()) {
        parts.push(buf.trim());
        buf = '';
      }
      for (let i = 0; i < line.length; i += limit) {
        parts.push(line.slice(i, i + limit));
      }
      continue;
    }
    if (buf && buf.length + line.length + 1 > limit) {
      parts.push(buf.trim());
      buf = line;
    } else {
      buf = buf ? `${buf}\n${line}` : line;
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

export function buildChunks(pages, maxChars = MAX_CHARS_PER_CHUNK) {
  const segLimit = Math.max(1200, maxChars - 200);
  const segs = [];

  for (const { page, text } of pages) {
    const clean = (text || '').replace(/[ \t]+\n/g, '\n').trim();
    if (!clean) continue;
    if (clean.length <= segLimit) {
      segs.push({ page, text: clean });
    } else {
      for (const piece of sliceLongText(clean, segLimit)) {
        segs.push({ page, text: piece });
      }
    }
  }

  const chunks = [];
  let curText = '';
  let curPages = [];

  for (const seg of segs) {
    const block = `[Hal. ${seg.page}]\n${seg.text}`;
    if (curText && curText.length + block.length + 2 > maxChars) {
      const lastPage = curPages[curPages.length - 1];
      chunks.push({
        text: curText,
        pageStart: curPages[0],
        pageEnd: lastPage,
      });
      const overlap = takeTailOverlap(curText, lastPage, OVERLAP_CHARS);
      curText = overlap ? `${overlap}\n\n${block}` : block;
      curPages = [seg.page];
    } else {
      curText = curText ? `${curText}\n\n${block}` : block;
      curPages.push(seg.page);
    }
  }

  if (curText.trim()) {
    chunks.push({
      text: curText,
      pageStart: curPages[0],
      pageEnd: curPages[curPages.length - 1],
    });
  }

  return chunks;
}

function splitTextInHalf(text) {
  const mid = Math.floor(text.length / 2);
  let cut = text.indexOf('\n\n', mid - 300);
  if (cut === -1 || cut > mid + 500) {
    cut = text.indexOf('\n', mid);
  }
  if (cut === -1 || cut <= 0 || cut >= text.length - 1) {
    cut = mid;
  }
  const left = text.slice(0, cut).trim();
  const right = text.slice(cut).trim();
  return [left, right].filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* 3. Gemini: teks mentah -> soal terstruktur                           */
/* ------------------------------------------------------------------ */
const IMPORT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subtes: { type: Type.STRING, description: 'TWK, TIU, atau TKP' },
          sub_materi: { type: Type.STRING, description: 'Sub-materi, misal Silogisme, Deret Angka, Pelayanan Publik' },
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER, description: 'Indeks 0-based jawaban benar / poin tertinggi' },
          tkpScores: { type: Type.ARRAY, items: { type: Type.INTEGER } },
          pembahasan: { type: Type.STRING },
          jawaban_sumber: { type: Type.STRING, description: '"buku" jika kunci tertulis di teks, "ai" jika Anda menentukannya sendiri' },
          halaman: { type: Type.INTEGER },
        },
        required: ['subtes', 'question', 'options', 'correctIndex', 'jawaban_sumber'],
      },
    },
  },
  required: ['questions'],
};

function buildImportPrompt(chunkText) {
  return `Anda adalah asisten yang mengekstrak soal SKD CPNS dari teks hasil scan sebuah e-book (PDF).
Tugas: temukan SEMUA soal pilihan ganda yang ada di teks di bawah dan ubah menjadi JSON sesuai schema.

ATURAN:
1. Salin teks soal & opsi SEPERTI ASLINYA (boleh rapikan spasi/baris putus). JANGAN mengarang soal yang tidak ada di teks.
2. "options": 4–5 string, TANPA awalan huruf (A./B./(a) dst).
3. Abaikan soal yang terpotong (opsi tidak lengkap) atau yang bergantung pada gambar/tabel yang tidak ada di teks.
4. "subtes": TWK / TIU / TKP, tentukan dari isi soal atau judul bab.
5. "correctIndex" (0-based): pakai kunci jawaban/pembahasan jika ada di teks (jawaban_sumber="buku"). Jika tidak ada, tentukan sendiri dengan hati-hati (jawaban_sumber="ai").
6. TKP: jika buku mencantumkan skor tiap opsi, isi "tkpScores" (array sepanjang options, nilai 1–5) dan correctIndex = opsi bernilai 5. Jika tidak ada, kosongkan [] dan correctIndex = jawaban terbaik.
7. "pembahasan": salin pembahasan dari buku jika ada; jika tidak, tulis pembahasan singkat 1–2 kalimat.
8. "halaman": nomor dari penanda [Hal. N] atau [Lanjutan Hal. N] terdekat.
9. Jika tidak ada soal sama sekali di teks ini (misal hanya materi/teori), kembalikan {"questions": []}.

TEKS:
"""
${chunkText}
"""`;
}

async function callGeminiWithFallback(ai, chunkText, shouldCancel) {
  let lastError = null;

  for (let round = 1; round <= 2; round++) {
    for (const modelName of MODEL_CANDIDATES) {
      if (shouldCancel?.()) throw makeCancelError();
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: buildImportPrompt(chunkText),
            config: {
              responseMimeType: 'application/json',
              responseSchema: IMPORT_SCHEMA,
              temperature: 0.2,
              maxOutputTokens: 8192,
            },
          }),
          REQUEST_TIMEOUT_MS,
          `Model ${modelName}`
        );

        if (shouldCancel?.()) throw makeCancelError();

        const finishReason = response?.candidates?.[0]?.finishReason;
        if (finishReason === 'MAX_TOKENS') {
          const truncErr = new Error('Respons Gemini terpotong karena soal terlalu padat.');
          truncErr.isTruncated = true;
          throw truncErr;
        }
        if (finishReason === 'SAFETY') {
          return [];
        }

        const rawText = response?.text;
        if (!rawText) {
          throw new Error(`Respons kosong dari ${modelName}.`);
        }

        const parsed = safeExtractJson(rawText);
        return Array.isArray(parsed?.questions) ? parsed.questions : [];
      } catch (err) {
        if (err?.isCancelled || shouldCancel?.()) throw makeCancelError();
        if (isFatalAuthError(err)) {
          err.isFatal = true;
          throw err;
        }
        if (err?.isTruncated || err instanceof SyntaxError) {
          throw err;
        }
        lastError = err;
        if (!isRetryableError(err)) {
          throw err;
        }
      }
    }

    if (round < 2) {
      const isRateLimit = /429|RESOURCE_EXHAUSTED/i.test(String(lastError?.message || ''));
      const waitMs = isRateLimit ? 4000 : 2000;
      const ok = await delayWithCancel(waitMs, shouldCancel);
      if (!ok) throw makeCancelError();
    }
  }

  throw lastError || new Error('Semua model Gemini gagal merespons.');
}

async function processChunkWithSplit(ai, chunkText, shouldCancel, depth = 0) {
  try {
    return await callGeminiWithFallback(ai, chunkText, shouldCancel);
  } catch (err) {
    if (err?.isCancelled || err?.isFatal || shouldCancel?.()) throw err;
    const canSplit = (err?.isTruncated || err instanceof SyntaxError) && depth < 2 && chunkText.length > 1400;
    if (!canSplit) throw err;

    const halves = splitTextInHalf(chunkText);
    if (halves.length < 2) throw err;

    const collected = [];
    for (let i = 0; i < halves.length; i++) {
      if (i > 0) {
        const ok = await delayWithCancel(500, shouldCancel);
        if (!ok) throw makeCancelError();
      }
      const partRaws = await processChunkWithSplit(ai, halves[i], shouldCancel, depth + 1);
      collected.push(...partRaws);
    }
    return collected;
  }
}

export function questionKey(text = '') {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 100);
}

function normalizeQuestion(raw, { bookId, bookTitle }) {
  const subtes = ['TWK', 'TIU', 'TKP'].includes(String(raw.subtes).toUpperCase())
    ? String(raw.subtes).toUpperCase()
    : 'TWK';

  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((o) => String(o).replace(/^\s*\(?[A-Ea-e][.)]\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 5);

  const question = String(raw.question || '').trim();
  if (question.length < 10 || options.length < 4) return null;

  let correctIndex = Number.isInteger(raw.correctIndex) ? raw.correctIndex : -1;
  if (correctIndex < 0 || correctIndex >= options.length) return null;

  let tkpScores;
  if (
    subtes === 'TKP' &&
    Array.isArray(raw.tkpScores) &&
    raw.tkpScores.length === options.length
  ) {
    tkpScores = raw.tkpScores.map((n) => Math.min(5, Math.max(1, Number(n) || 1)));
    correctIndex = tkpScores.indexOf(Math.max(...tkpScores));
  }

  const fromBook = raw.jawaban_sumber === 'buku';
  const pembahasan = (raw.pembahasan || '').trim() || 'Pembahasan tidak tersedia di e-book.';
  const halaman = Number.isInteger(raw.halaman) ? raw.halaman : null;

  return {
    id: `pdf-${bookId}-${Math.random().toString(36).slice(2, 8)}`,
    subtes,
    category: subtes,
    sub_materi: raw.sub_materi || subtes,
    referensi: `📖 ${bookTitle}${halaman ? ` (hal. ${halaman})` : ''}${
      fromBook ? '' : ' • ⚠️ Kunci diperkirakan AI'
    }`,
    question,
    svg_soal: '',
    options,
    opsi_svg: [],
    correctIndex,
    tkpScores,
    pembahasan,
    explanation: pembahasan,
    jawabanSumber: fromBook ? 'buku' : 'ai',
    sumberHalaman: halaman,
  };
}

export async function extractQuestionsFromPages({
  apiKey,
  bookId,
  bookTitle,
  pages = [],
  chunks: providedChunks,
  startIndex = 0,
  initialQuestions = [],
  onProgress,
  shouldCancel,
}) {
  const ai = new GoogleGenAI({ apiKey });
  const chunks = Array.isArray(providedChunks) ? providedChunks : buildChunks(pages);
  const seen = new Set(initialQuestions.map((q) => questionKey(q.question)));
  const questions = [...initialQuestions];
  const failedChunks = [];
  let consecutiveFailures = 0;
  let stoppedByError = null;
  let nextIndex = startIndex;
  let cancelled = false;

  for (let i = startIndex; i < chunks.length; i++) {
    if (shouldCancel?.()) {
      cancelled = true;
      nextIndex = i;
      break;
    }

    if (i > startIndex) {
      const ok = await delayWithCancel(CHUNK_DELAY_MS, shouldCancel);
      if (!ok) {
        cancelled = true;
        nextIndex = i;
        break;
      }
    }

    const chunk = chunks[i];
    const pageLabel =
      chunk.pageStart && chunk.pageEnd
        ? chunk.pageStart === chunk.pageEnd
          ? `hal. ${chunk.pageStart}`
          : `hal. ${chunk.pageStart}–${chunk.pageEnd}`
        : '';

    onProgress?.({
      current: i,
      total: chunks.length,
      found: questions.length,
      failedCount: failedChunks.length,
      pageLabel,
      percent: chunks.length > 0 ? Math.round((i / chunks.length) * 100) : 0,
    });

    try {
      const raws = await processChunkWithSplit(ai, chunk.text, shouldCancel);
      for (const raw of raws) {
        const q = normalizeQuestion(raw, { bookId, bookTitle });
        if (!q) continue;
        const key = questionKey(q.question);
        if (seen.has(key)) continue;
        seen.add(key);
        questions.push(q);
      }
      consecutiveFailures = 0;
      nextIndex = i + 1;
    } catch (err) {
      if (err?.isCancelled || shouldCancel?.()) {
        cancelled = true;
        nextIndex = i;
        break;
      }

      if (err?.isFatal) {
        if (questions.length === 0) throw err;
        stoppedByError = err.message || 'Terjadi error autentikasi atau kuota API.';
        nextIndex = i;
        break;
      }

      failedChunks.push({
        index: i,
        pageStart: chunk.pageStart,
        pageEnd: chunk.pageEnd,
        message: err?.message || 'Gagal membaca bagian ini.',
      });
      consecutiveFailures += 1;
      nextIndex = i + 1;

      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        stoppedByError = `Gagal membaca ${consecutiveFailures} bagian berturut-turut (${err?.message || 'server sibuk atau timeout'}).`;
        nextIndex = i - consecutiveFailures + 1;
        break;
      }
    }
  }

  onProgress?.({
    current: nextIndex,
    total: chunks.length,
    found: questions.length,
    failedCount: failedChunks.length,
    pageLabel: '',
    percent: chunks.length > 0 ? Math.round((nextIndex / chunks.length) * 100) : 100,
  });

  return {
    chunks,
    questions,
    totalChunks: chunks.length,
    processedChunks: nextIndex,
    failedChunks,
    stoppedByError,
    nextIndex,
    cancelled,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Simpan ke Bank Soal (tabel db.quizzes)                            */
/* ------------------------------------------------------------------ */
export async function saveQuestionsToBank({ title, questions, bookId }) {
  const existing = await db.quizzes.toArray();
  const seen = new Set(
    existing.flatMap((q) => (q.questions || []).map((x) => questionKey(x.question)))
  );
  const fresh = questions.filter((q) => !seen.has(questionKey(q.question)));
  const skipped = questions.length - fresh.length;
  if (fresh.length === 0) return { added: 0, skipped, packets: 0 };

  const bySubtes = { TWK: [], TIU: [], TKP: [] };
  fresh.forEach((q) => bySubtes[q.subtes]?.push(q));

  let packets = 0;
  const now = new Date().toISOString();
  for (const [subtes, list] of Object.entries(bySubtes)) {
    for (let i = 0; i < list.length; i += PACKET_SIZE) {
      const part = list.slice(i, i + PACKET_SIZE);
      packets += 1;
      await db.quizzes.add({
        title: `${title} — ${subtes} #${Math.floor(i / PACKET_SIZE) + 1}`,
        category: subtes,
        source: 'pdf-import',
        sourceBookId: bookId,
        questionCount: part.length,
        questions: part,
        lastScore: null,
        lastAttemptAt: null,
        createdAt: now,
      });
    }
  }
  return { added: fresh.length, skipped, packets };
}