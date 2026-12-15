// Utilitas agar data soal dari sumber apa pun (AI, impor PDF, riwayat lama)
// selalu aman dibuka di mode ujian & evaluasi tanpa crash.

const SUBTES = ['TWK', 'TIU', 'TKP'];

export function safeParseJson(text, fallback) {
  if (typeof text !== 'string' || !text) return fallback;
  try {
    const value = JSON.parse(text);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function toSvgList(value) {
  return Array.isArray(value) &&
    value.length === 5 &&
    value.every((s) => typeof s === 'string' && s.trim())
    ? value
    : [];
}

function normalizeOne(raw, index) {
  if (!raw || typeof raw !== 'object') return null;

  const question = String(raw.question ?? '').trim();
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .slice(0, 5)
    .map((o) => String(o ?? '').trim());

  if (!question || options.filter(Boolean).length < 2) return null;

  const subtesRaw = String(raw.subtes || raw.category || '').toUpperCase();
  const subtes = SUBTES.includes(subtesRaw) ? subtesRaw : 'TWK';

  let correctIndex =
    Number.isInteger(raw.correctIndex) &&
    raw.correctIndex >= 0 &&
    raw.correctIndex < options.length
      ? raw.correctIndex
      : 0;

  let tkpScores;
  if (
    subtes === 'TKP' &&
    Array.isArray(raw.tkpScores) &&
    raw.tkpScores.length === options.length
  ) {
    tkpScores = raw.tkpScores.map((n) => Math.min(5, Math.max(1, Number(n) || 1)));
    correctIndex = tkpScores.indexOf(Math.max(...tkpScores));
  }

  const pembahasan = String(raw.pembahasan || raw.explanation || 'Pembahasan belum tersedia.');

  return {
    ...raw,
    id: raw.id ?? `q-${index}`,
    subtes,
    category: subtes,
    sub_materi: raw.sub_materi || raw.subtopic || subtes,
    question,
    options,
    correctIndex,
    tkpScores,
    svg_soal: typeof raw.svg_soal === 'string' ? raw.svg_soal : '',
    opsi_svg: toSvgList(raw.opsi_svg),
    pembahasan,
    explanation: pembahasan,
  };
}

/**
 * Memperbaiki/menyaring daftar soal.
 * - dropInvalid = true  : soal rusak dibuang (untuk sesi baru).
 * - dropInvalid = false : soal rusak diganti placeholder agar indeks jawaban
 *   tersimpan (riwayat) tetap sejajar dengan soal.
 */
export function sanitizeQuestions(list, { dropInvalid = true } = {}) {
  if (!Array.isArray(list)) return [];
  const out = [];
  list.forEach((raw, i) => {
    const q = normalizeOne(raw, i);
    if (q) {
      out.push(q);
    } else if (!dropInvalid) {
      out.push({
        id: `q-${i}`,
        subtes: 'TWK',
        category: 'TWK',
        sub_materi: '-',
        question: '(Soal tidak dapat dibaca)',
        options: ['-', '-'],
        correctIndex: -1,
        svg_soal: '',
        opsi_svg: [],
        pembahasan: '',
        explanation: '',
      });
    }
  });
  return out;
}