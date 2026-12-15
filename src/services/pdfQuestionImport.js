// src/services/pdfQuestionImport.js
import * as pdfjsLib from 'pdfjs-dist';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from '../db/database';

const MODEL = 'gemini-3.5-flash-lite';
const MAX_CHARS_PER_CHUNK = 9000;
const PACKET_SIZE = 30;

/* ------------------------------------------------------------------ */
/* 1. Ekstrak teks PDF per halaman                                     */
/* ------------------------------------------------------------------ */
export async function extractPdfPages(fileData, onProgress) {
  const buffer =
    fileData instanceof ArrayBuffer ? fileData.slice(0) : await fileData.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];

  for (let p = 1; p <= doc.numPages; p++) {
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
    onProgress?.({ current: p, total: doc.numPages });
  }
  return pages;
}

/* ------------------------------------------------------------------ */
/* 2. Potong teks jadi chunk (1 segmen overlap agar soal tak terpotong) */
/* ------------------------------------------------------------------ */
export function buildChunks(pages, maxChars = MAX_CHARS_PER_CHUNK) {
  const segs = [];
  for (const { page, text } of pages) {
    const clean = (text || '').replace(/[ \t]+\n/g, '\n').trim();
    if (!clean) continue;
    const label = `[Hal. ${page}]\n`;
    if (clean.length <= maxChars) {
      segs.push(label + clean);
      continue;
    }
    let buf = '';
    for (const line of clean.split('\n')) {
      if (buf && (buf + line).length > maxChars) {
        segs.push(label + buf);
        buf = '';
      }
      buf += line + '\n';
    }
    if (buf.trim()) segs.push(label + buf);
  }

  const chunks = [];
  let cur = [];
  let len = 0;
  let fresh = 0;
  for (const s of segs) {
    if (cur.length && len + s.length > maxChars) {
      chunks.push(cur.join('\n\n'));
      const last = cur[cur.length - 1];
      cur = [last];
      len = last.length;
      fresh = 0;
    }
    cur.push(s);
    len += s.length;
    fresh += 1;
  }
  if (cur.length && fresh > 0) chunks.push(cur.join('\n\n'));
  return chunks;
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
7. "pembahasan": salin pembahasan dari buku jika ada; jika tidak, tulis pembahasan singkat 1–3 kalimat.
8. "halaman": nomor dari penanda [Hal. N] terdekat.
9. Jika tidak ada soal sama sekali di teks ini (misal hanya materi/teori), kembalikan {"questions": []}.

TEKS:
"""
${chunkText}
"""`;
}

async function callGemini(ai, chunkText) {
  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: buildImportPrompt(chunkText),
        config: {
          responseMimeType: 'application/json',
          responseSchema: IMPORT_SCHEMA,
          temperature: 0.2,
        },
      });
      const parsed = JSON.parse(response.text || '{"questions":[]}');
      return Array.isArray(parsed?.questions) ? parsed.questions : [];
    } catch (err) {
      const msg = String(err?.message || err);
      const temporary = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED/.test(msg);
      const isParse = err instanceof SyntaxError;
      if ((!temporary && !isParse) || attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** (attempt - 1)));
    }
  }
  return [];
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
  pages,
  onProgress,
  shouldCancel,
}) {
  const ai = new GoogleGenAI({ apiKey });
  const chunks = buildChunks(pages);
  const seen = new Set();
  const questions = [];

  for (let i = 0; i < chunks.length; i++) {
    if (shouldCancel?.()) break;
    onProgress?.({
      current: i,
      total: chunks.length,
      found: questions.length,
      percent: Math.round((i / chunks.length) * 100),
    });

    const raws = await callGemini(ai, chunks[i]);
    for (const raw of raws) {
      const q = normalizeQuestion(raw, { bookId, bookTitle });
      if (!q) continue;
      const key = questionKey(q.question);
      if (seen.has(key)) continue; // dedupe akibat overlap antar chunk
      seen.add(key);
      questions.push(q);
    }
  }

  onProgress?.({
    current: chunks.length,
    total: chunks.length,
    found: questions.length,
    percent: 100,
  });
  return { questions, totalChunks: chunks.length };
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