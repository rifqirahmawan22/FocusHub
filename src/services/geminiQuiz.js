import { GoogleGenAI, Type } from '@google/genai';
import { SKD_CURRICULUM, CPNS_MENTORS } from '../features/cpns-quiz/skdCurriculum';
import { sanitizeSvgMarkup } from '../utils/svgUtils';

export { sanitizeSvgMarkup };

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
];

function getModelOrder(subtes) {
  // Untuk TIU (hitungan, logika, SVG figural), dahulukan model reguler agar lebih akurat
  if (subtes === 'TIU') {
    return [
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3-flash-preview',
    ];
  }
  return MODEL_CANDIDATES;
}

const QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    subtes: {
      type: Type.STRING,
      enum: ['TWK', 'TIU', 'TKP'],
      description: 'TWK, TIU, atau TKP',
    },
    sub_materi: {
      type: Type.STRING,
      description:
        'Nama sub-materi resmi SKD sesuai ketentuan (misal: Nasionalisme, Empat Konsensus Kebangsaan, Penalaran Induktif, Perbandingan Kuantitatif, Anti Radikalisme)',
    },
    referensi: {
      type: Type.STRING,
      description:
        'Label referensi pola soal & gaya mentor, misal: "📌 Modifikasi Pola SKD CPNS • Gaya: Privat Al Faiz"',
    },
    question: {
      type: Type.STRING,
      description: 'Teks soal studi kasus / analitis / numerik / figural dalam Bahasa Indonesia baku',
    },
    svg_soal: {
      type: Type.STRING,
      description:
        'Khusus soal Kemampuan Figural: string <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120">...</svg> yang valid. Kosongkan ("") jika bukan soal figural.',
    },
    coretan_verifikasi: {
      type: Type.STRING,
      description:
        'Wajib diisi SINGKAT (2-4 kalimat) SEBELUM menulis options & correctIndex: selesaikan perhitungan/logika/koordinat SVG (TIU), identifikasi kata kunci konsep (TWK), atau petakan gradasi perilaku poin 5 hingga 1 (TKP).',
    },
    options: {
      type: Type.ARRAY,
      description: 'Tepat 5 pilihan jawaban teks (A-E) tanpa prefix huruf A./B./dst.',
      items: { type: Type.STRING },
    },
    opsi_svg: {
      type: Type.ARRAY,
      description:
        'Khusus soal Kemampuan Figural: array tepat 5 string <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">...</svg> untuk opsi A-E. Kosongkan ([]) jika bukan figural.',
      items: { type: Type.STRING },
    },
    correctIndex: {
      type: Type.INTEGER,
      description: 'Indeks jawaban benar/terbaik (poin 5) dari 0 sampai 4.',
    },
    tkpScores: {
      type: Type.ARRAY,
      description:
        'Khusus TKP: array tepat 5 integer berisi permutasi unik 1..5 untuk opsi A..E (misal [3, 5, 2, 4, 1]). Kosongkan ([]) untuk TWK/TIU.',
      items: { type: Type.INTEGER },
    },
    pembahasan: {
      type: Type.STRING,
      description:
        'Pembahasan langkah demi langkah yang konsisten dengan coretan_verifikasi & correctIndex, analisis eliminasi pengecoh, serta bagian "Cara Cepat / Trik Pengerjaan:" di akhir.',
    },
  },
  required: [
    'subtes',
    'sub_materi',
    'referensi',
    'question',
    'coretan_verifikasi',
    'options',
    'correctIndex',
    'pembahasan',
  ],
};

const BATCH_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: QUESTION_SCHEMA,
    },
  },
  required: ['questions'],
};

function fixCorruptedLatex(value) {
  if (typeof value !== 'string' || !value.includes('$')) return value;
  return value.replace(/\$([^$]+)\$/g, (match, inner) => {
    const fixed = inner
      .replace(/\u000Crac/g, '\\frac')
      .replace(/\u0009imes/g, '\\times')
      .replace(/\u0009ext/g, '\\text')
      .replace(/\u0009heta/g, '\\theta')
      .replace(/\u0008inom/g, '\\binom')
      .replace(/\u000Dightarrow/g, '\\rightarrow')
      .replace(/\u000Aeq\b/g, '\\neq')
      .replace(
        /\\\\(frac|sqrt|times|div|leq|geq|neq|cdot|pm|pi|text|binom|rightarrow|alpha|beta)\b/g,
        '\\$1'
      );
    return `$${fixed}$`;
  });
}

function cleanOptionText(opt, idx) {
  const fallbackLabels = ['A', 'B', 'C', 'D', 'E'];
  if (typeof opt !== 'string') return fallbackLabels[idx] || String(idx + 1);
  const stripped = opt.trim().replace(/^[A-E]\s*[.)]\s+(?=\S)/i, '');
  return fixCorruptedLatex(stripped || opt.trim() || fallbackLabels[idx]);
}

function normalizeTkpScores(rawScores, fallbackCorrectIndex = 0) {
  const safeIdx =
    typeof fallbackCorrectIndex === 'number' &&
    fallbackCorrectIndex >= 0 &&
    fallbackCorrectIndex <= 4
      ? fallbackCorrectIndex
      : 0;

  if (Array.isArray(rawScores) && rawScores.length === 5) {
    const nums = rawScores.map((n) => Math.round(Number(n)));
    const isValidPermutation =
      nums.every((n) => Number.isInteger(n) && n >= 1 && n <= 5) &&
      new Set(nums).size === 5;
    if (isValidPermutation) return nums;

    // Jika ada angka kembar/di luar 1..5, rapikan menjadi permutasi unik sambil menjaga urutan relatif
    const indexed = nums.map((val, idx) => ({
      idx,
      val: Number.isFinite(val) ? val : 0,
      isBest: idx === safeIdx,
    }));
    indexed.sort((a, b) => {
      if (a.isBest !== b.isBest) return a.isBest ? -1 : 1;
      return b.val - a.val;
    });
    const repaired = [1, 1, 1, 1, 1];
    indexed.forEach((item, rank) => {
      repaired[item.idx] = 5 - rank;
    });
    return repaired;
  }

  const fallback = [];
  let nextScore = 4;
  for (let i = 0; i < 5; i++) {
    fallback.push(i === safeIdx ? 5 : nextScore--);
  }
  return fallback;
}

function summarizeQuestionStem(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\s+/g, ' ').trim().slice(0, 90);
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Proses pembuatan soal dibatalkan.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Proses pembuatan soal dibatalkan.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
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
    throw new SyntaxError('JSON tidak valid dari respons Gemini.');
  }
}

function shouldRetryError(err) {
  const status = Number(err?.status || err?.code || 0);
  if ([400, 401, 403].includes(status)) return false;
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;

  const errMsg = String(err?.message || err).toUpperCase();
  if (
    errMsg.includes('API_KEY') ||
    errMsg.includes('API KEY') ||
    errMsg.includes('INVALID_ARGUMENT') ||
    errMsg.includes('DIBATALKAN')
  ) {
    return false;
  }

  return (
    err instanceof SyntaxError ||
    errMsg.includes('TIMEOUT') ||
    errMsg.includes('503') ||
    errMsg.includes('429') ||
    errMsg.includes('404') ||
    errMsg.includes('500') ||
    errMsg.includes('502') ||
    errMsg.includes('504') ||
    errMsg.includes('UNAVAILABLE') ||
    errMsg.includes('NOT_FOUND') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.includes('OVERLOADED') ||
    errMsg.includes('DEADLINE_EXCEEDED') ||
    errMsg.includes('INTERNAL') ||
    errMsg.includes('FAILED TO FETCH') ||
    errMsg.includes('RESPONS KOSONG') ||
    errMsg.includes('TIDAK SESUAI SCHEMA') ||
    errMsg.includes('FIGURAL TIDAK LENGKAP')
  );
}

// Kisi-kisi resmi berdasarkan Ketentuan Seleksi Kompetensi Dasar (jdih.menpan.go.id)
const OFFICIAL_SKD_BLUEPRINT = {
  TWK: `
REFERENSI MATERI RESMI TWK (Tujuan: menilai penguasaan pengetahuan dan kemampuan mengimplementasikan):
1) Nasionalisme: mengukur kemampuan memahami, menghayati, dan mengaktualisasikan nilai-nilai nasionalisme yang diwujudkan melalui sikap cinta tanah air, kesadaran berbangsa dan bernegara, penghargaan terhadap keberagaman, serta komitmen menjaga persatuan dan kesatuan bangsa dalam rangka mewujudkan cita-cita dan tujuan nasional dengan tetap mempertahankan identitas nasional.
2) Integritas: mengukur kemampuan memahami dan menerapkan nilai-nilai integritas yang tercermin dalam keselarasan antara pikiran, perkataan, sikap, dan tindakan berdasarkan prinsip kejujuran, tanggung jawab, konsistensi, keteguhan moral, serta komitmen terhadap kepentingan bangsa dan negara.
3) Bela Negara: mengukur kemampuan memahami dan mengaktualisasikan nilai-nilai dasar bela negara melalui kecintaan kepada tanah air, kesadaran berbangsa dan bernegara, kesetiaan kepada Pancasila sebagai ideologi negara, kerelaan berkorban untuk bangsa dan negara, serta kemampuan awal bela negara sesuai dengan peran, tanggung jawab, dan ketentuan peraturan perundang-undangan guna menjaga kedaulatan negara, keutuhan wilayah, dan keselamatan bangsa.
4) Empat Konsensus Kebangsaan: mengukur kemampuan memahami, menganalisis, dan menerapkan nilai-nilai yang terkandung dalam Pancasila (dasar & ideologi negara), UUD NRI Tahun 1945 (hukum dasar tertulis), NKRI (bentuk negara), serta Bhinneka Tunggal Ika (semboyan persatuan dalam keberagaman) sebagai landasan kehidupan bermasyarakat, berbangsa, dan bernegara.
5) Bahasa Indonesia: menilai pengetahuan tentang bahasa (kebahasaan) dan kemampuan menggunakan bahasa (berbahasa) Indonesia sebagai bahasa nasional dan bahasa negara dengan baik dan/atau benar untuk memahami, menggunakan, mengevaluasi, dan merefleksi informasi (variasikan antara ide pokok/simpulan paragraf, kalimat efektif, ejaan & tanda baca EYD V, kata baku, dan konjungsi/koherensi).

KALIBRASI GAYA MENTOR TWK (Dhedy R Ghazaly, Privat Al Faiz, Viracun):
- WAJIB berbentuk studi kasus implementatif/analitis atau wacana singkat (JANGAN buat soal hafalan tahun sejarah atau bunyi pasal mentah).
- Buat opsi pengecoh yang menguji batas tipis antar konsep (misal cinta tanah air vs nasionalisme vs patriotisme vs bela negara, atau integritas vs profesionalisme).
- Di pembahasan, sebutkan kata kunci kasus dan alasan konkret mengapa 4 opsi lainnya salah.`,

  TIU: `
REFERENSI MATERI RESMI TIU (Tujuan: menilai penguasaan pengetahuan dan kemampuan mengimplementasikan):
1) Kemampuan Verbal:
   a) Silogisme: bernalar deduktif menghubungkan premis (Modus Ponens, Modus Tollens, Silogisme Hipotetis/Disjungtif, ekuivalensi kontraposisi, kuantor Semua-Sebagian) tanpa menambah asumsi di luar informasi soal.
   b) Penalaran Induktif: mengidentifikasi pola hubungan, tren, atau prinsip umum dari serangkaian informasi terpisah untuk merumuskan generalisasi/perkiraan yang paling berpeluang benar.
   c) Analitis: mengurai informasi kompleks, memetakan syarat & batasan (urutan posisi, jadwal, penempatan tim) untuk menentukan keputusan yang valid dan tunggal.
2) Kemampuan Numerik:
   a) Berhitung: hitung cepat, manipulasi pecahan/desimal/persen, eksponen, akar, atau pendekatan nilai.
   b) Deret Angka: pola larik, bertingkat, Fibonacci, atau operasi kombinasi yang konsisten dan unik.
   c) Perbandingan Kuantitatif: hubungan P dan Q (wajib uji kasus batas bilangan negatif, nol, dan pecahan jika relevan; pastikan tepat 1 kesimpulan mutlak).
   d) Soal Cerita: kecepatan/jarak/waktu, perbandingan senilai/berbalik nilai, aritmetika sosial, pekerjaan bersama, peluang/kombinasi.
3) Kemampuan Figural:
   a) Serial: pola gambar berurutan (rotasi, pencerminan, penambahan/pengurangan elemen, perpindahan posisi, perubahan arsiran).
   b) Analogi: perbandingan hubungan dua gambar lalu terapkan pada pasangan kedua.
   c) Penalaran Matriks: pola baris dan kolom pada matriks 3x3 untuk menentukan sel yang hilang.

KALIBRASI GAYA MENTOR TIU (Privat Al Faiz, Sang Tutor, Viracun):
- Modifikasi struktur soal SKD CPNS (ubah angka & konteks cerita agar segar dengan tingkat kesulitan HOTS).
- WAJIB hitung ulang di "coretan_verifikasi" sebelum menuliskan "options" dan "correctIndex", dan pastikan HANYA ada 1 jawaban yang secara matematis/logis pasti benar dan tercantum tepat di dalam options.
- Di pembahasan, WAJIB sertakan "Cara Cepat / Trik Pengerjaan:" (pemisalan angka, eliminasi opsi mustahil, atau rumus cepat).`,

  TKP: `
REFERENSI MATERI RESMI TKP (Tujuan: menilai penguasaan pengetahuan dan kemampuan mengimplementasikan):
1) Pelayanan Publik: pelayanan terbaik sesuai tugas dengan sikap ramah, cekatan, tanpa pamrih, solutif, serta perbaikan layanan berkesinambungan.
2) Jejaring Kerja: membangun dan memelihara kolaborasi internal dan eksternal yang mendorong peran aktif berbagai pihak demi tujuan organisasi.
3) Sosial Budaya: hubungan sosial positif berdasarkan penghargaan terhadap keragaman latar belakang sosial budaya untuk mewujudkan komunitas harmonis dan terintegrasi.
4) Adaptasi terhadap Perkembangan TIK: menerima dan memanfaatkan TIK secara bijak, efektif, dan tetap mematuhi etika/keamanan data guna mempermudah pekerjaan.
5) Profesionalisme: menampilkan keahlian, akuntabilitas, integritas, manajemen prioritas, dan komitmen penuh terhadap tugas & organisasi.
6) Anti Radikalisme: bersikap bijak, menolak kekerasan dan pemaksaan kehendak atas keyakinan pribadi (agama, politik, aliran), serta menghormati perbedaan ideologi yang tidak bertentangan dengan Pancasila/NKRI.

KALIBRASI MATERI/GAYA MENTOR TKP (Fandi AP, Privat Al Faiz, Viracun):
- Buat dilema situasional dunia kerja ASN yang realistis (kelima opsi terdengar sopan/masuk akal, hindari opsi yang terlalu kasar atau jelas-jelas jahat).
- Gunakan gradasi perilaku yang jelas:
  - Poin 5: solutif + tuntas + proaktif/kolaboratif + sesuai SOP/etika.
  - Poin 4: sesuai SOP/benar namun kurang proaktif atau belum tuntas.
  - Poin 3: normatif/pasif/cenderung melimpahkan tanggung jawab.
  - Poin 2: kurang tepat sasaran/terlalu reaktif/kurang koordinasi.
  - Poin 1: defensif/menghindari tugas/menutup diri terhadap solusi atau melanggar etika ringan.
- Di pembahasan, sebutkan indikator kata kunci aspek TKP dan alasan rincian skor 5, 4, 3, 2, 1 untuk tiap opsi.`,
};

function buildSubtesPrompt({
  subtes,
  subMateri,
  count,
  includeFigural = false,
  figuralOnly = false,
  avoidTopics = [],
}) {
  const syllabusList = SKD_CURRICULUM[subtes] || [];
  const mentors = CPNS_MENTORS[subtes] || ['Privat Al Faiz', 'Viracun'];
  const blueprintText = OFFICIAL_SKD_BLUEPRINT[subtes] || '';

  let subMateriInstruction = '';
  if (subMateri && subMateri !== 'ALL') {
    subMateriInstruction = `Fokus KHUSUS pada sub-materi: "${subMateri}".`;
  } else if (subtes === 'TIU' && !includeFigural && !figuralOnly) {
    subMateriInstruction =
      'Sebar soal secara merata pada Kemampuan Verbal dan Kemampuan Numerik (jangan masukkan soal Figural pada batch ini).';
  } else {
    subMateriInstruction = `Sebar soal secara merata mencakup seluruh cakupan sub-materi resmi ${subtes}${
      syllabusList.length ? ` (${syllabusList.map((s) => s?.label).filter(Boolean).join(', ')})` : ''
    }.`;
  }

  let formatRules = '';
  if (subtes === 'TWK') {
    formatRules = `- Isi tkpScores dengan [], svg_soal dengan "", dan opsi_svg dengan [].`;
  } else if (subtes === 'TIU') {
    const svgSpecs = `
- Aturan SVG untuk SETIAP soal Kemampuan Figural:
  - WAJIB isi "svg_soal" dengan string SVG valid ber-atribut xmlns="[http://www.w3.org/2000/svg](http://www.w3.org/2000/svg)" viewBox="0 0 320 120" dan penutup </svg>.
  - Untuk Serial/Analogi: gambar 3-4 panel persegi sejajar rapi dengan garis tepi tipis dan panel terakhir berisi tanda "?". Untuk Matriks: gambar grid 3x3 rapi dan pusatkan di viewBox="0 0 320 120" dengan satu sel berisi "?".
  - Gunakan hanya bentuk geometris jelas (circle, rect, polygon, line, path) dengan palet kontras (#1B4D3E, #802913, #191D18, #E5E7EB, none). Jangan gunakan <image>, <script>, <use>, href, atau atribut event on*.
  - WAJIB isi "opsi_svg" dengan tepat 5 string SVG valid ber-atribut xmlns="[http://www.w3.org/2000/svg](http://www.w3.org/2000/svg)" viewBox="0 0 80 80" (1 panel per opsi A-E) dan isi "options" dengan ["Gambar A", "Gambar B", "Gambar C", "Gambar D", "Gambar E"].
  - Pastikan di "coretan_verifikasi" kamu mendeskripsikan aturan rotasi/jumlah sisi/arsiran tiap opsi sehingga tepat 1 opsi benar dan 4 opsi pengecoh berbeda secara jelas.`;

    if (figuralOnly) {
      formatRules = `- WAJIB buat SEMUA (${count} soal) bertipe Kemampuan Figural (bagi merata antara Serial, Analogi, dan Penalaran Matriks).${svgSpecs}\n- Isi tkpScores dengan [].`;
    } else if (includeFigural) {
      const figuralTarget = Math.max(1, Math.min(3, Math.round(count * 0.25)));
      formatRules = `- Sertakan tepat ${figuralTarget} soal Kemampuan Figural (Serial / Analogi / Penalaran Matriks) dan sisanya (${count - figuralTarget} soal) Kemampuan Verbal & Numerik.\n- Untuk soal non-figural: isi svg_soal dengan "" dan opsi_svg dengan [].${svgSpecs}\n- Isi tkpScores dengan [].`;
    } else {
      formatRules = `- Batch ini KHUSUS non-figural: isi svg_soal dengan "" dan opsi_svg dengan [].\n- Isi tkpScores dengan [].`;
    }
  } else if (subtes === 'TKP') {
    formatRules = `
- WAJIB isi "tkpScores" dengan tepat 5 angka unik (permutasi dari [1, 2, 3, 4, 5]), dan "correctIndex" HARUS indeks opsi bernilai 5.
- Isi svg_soal dengan "" dan opsi_svg dengan [].`;
  }

  const avoidSection =
    avoidTopics.length > 0
      ? `\nHINDARI DUPLIKASI KONTEKS/KASUS/ANGKA dengan soal yang sudah dibuat sebelumnya:\n${avoidTopics
          .slice(-15)
          .map((t, i) => `- ${i + 1}. ${t}`)
          .join('\n')}\n`
      : '';

  return `Anda adalah tim penyusun soal latihan SKD CPNS tingkat HOTS & tentor bimbingan CPNS (${mentors.join(', ')}).
Buat tepat ${count} soal untuk subtes ${subtes}.
${subMateriInstruction}
${avoidSection}
${blueprintText}

ATURAN FORMAT & ANTI-BIAS:
${formatRules}
1. Semua teks menggunakan Bahasa Indonesia baku sesuai EYD V.
2. Pada field "referensi", tulis asal pola modifikasi & gaya tentor, contoh: "📌 Modifikasi Pola SKD CPNS • Gaya: Privat Al Faiz", "📌 Simulasi HOTS SKD 2026 • Gaya: Dhedy R Ghazaly", "📌 Modifikasi Pola SKD CPNS • Gaya: Fandi AP", atau "📌 Simulasi HOTS SKD 2026 • Gaya: Sang Tutor".
3. Sebar posisi "correctIndex" secara merata di seluruh indeks 0, 1, 2, 3, 4 (hindari menumpuk jawaban benar di A/B/C saja). Samakan rata-rata panjang kalimat dan tingkat detail opsi A–E agar jawaban benar tidak mudah ditebak. DILARANG membuat opsi seperti "Semua jawaban benar", "Semua salah", atau "A dan B benar".
4. Pada field "coretan_verifikasi", tulis verifikasi singkat SEBELUM menyusun options/correctIndex.
5. Pada field "pembahasan", pastikan konsisten 100% dengan "options" dan "correctIndex" (sebut isi opsi agar tidak rancu), lalu akhiri dengan baris baru: "Cara Cepat / Trik Pengerjaan: ...".
6. Kembalikan tepat ${count} soal dalam format JSON valid sesuai schema.
7. NOTASI MATEMATIKA: tulis semua rumus/simbol (pecahan, akar, pangkat, ×, ÷, persamaan) dalam LaTeX yang dibungkus tanda dolar, contoh hasil akhir yang dibaca pengguna: $\\frac{3}{8}$, $\\sqrt{112}$, $2024^{2}$, $12 \\times 5$. Di dalam JSON string pastikan backslash ter-escape benar menjadi satu perintah LaTeX saat di-parse (contoh nilai JSON: "Hitung $\\\\frac{3}{8} \\\\times 16$"). Berlaku untuk field question, options, dan pembahasan. Teks biasa jangan dibungkus $.`;
}

async function generateBatch({
  ai,
  subtes,
  subMateri,
  count,
  includeFigural = false,
  figuralOnly = false,
  avoidTopics = [],
  signal,
}) {
  const prompt = buildSubtesPrompt({
    subtes,
    subMateri,
    count,
    includeFigural,
    figuralOnly,
    avoidTopics,
  });
  const modelOrder = getModelOrder(subtes);
  const temperature = subtes === 'TIU' ? 0.35 : 0.7;
  const timeoutMs = figuralOnly ? 60000 : 45000;
  const maxRounds = 2;
  let lastError = null;

  for (let round = 1; round <= maxRounds; round++) {
    for (const modelName of modelOrder) {
      if (signal?.aborted) {
        throw new Error('Proses pembuatan soal dibatalkan.');
      }
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: BATCH_RESPONSE_SCHEMA,
              temperature,
              maxOutputTokens: 8192,
            },
          }),
          timeoutMs,
          `Model ${modelName}`
        );

        if (signal?.aborted) {
          throw new Error('Proses pembuatan soal dibatalkan.');
        }

        const finishReason = response?.candidates?.[0]?.finishReason;
        if (finishReason === 'SAFETY') {
          throw new Error(`Respons diblokir filter keamanan pada ${modelName}.`);
        }

        const rawText = response?.text;
        if (!rawText) {
          throw new Error(
            `Respons kosong dari ${modelName} pada batch ${subtes} (${finishReason || 'unknown'}).`
          );
        }

        const parsed = safeExtractJson(rawText);
        if (!Array.isArray(parsed?.questions) || parsed.questions.length === 0) {
          throw new Error(`Format soal ${subtes} tidak sesuai schema.`);
        }

        const normalizedItems = [];
        for (let idx = 0; idx < parsed.questions.length; idx++) {
          const q = parsed.questions[idx];
          if (!q || typeof q.question !== 'string' || !q.question.trim()) continue;
          if (!Array.isArray(q.options) || q.options.length !== 5) continue;
          if (q.options.some((opt) => typeof opt !== 'string' || !opt.trim())) continue;

          const normalizedSubtes = ['TWK', 'TIU', 'TKP'].includes(q.subtes) ? q.subtes : subtes;
          const cleanedOptions = q.options.slice(0, 5).map(cleanOptionText);

          let correctIdx =
            typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 4
              ? q.correctIndex
              : 0;

          let tkpScores;
          if (normalizedSubtes === 'TKP') {
            tkpScores = normalizeTkpScores(q.tkpScores, correctIdx);
            correctIdx = tkpScores.indexOf(5);
          }

          const cleanSvgSoal = sanitizeSvgMarkup(q.svg_soal, '0 0 320 120');
          const cleanOpsiSvg = Array.isArray(q.opsi_svg)
            ? q.opsi_svg.slice(0, 5).map((svg) => sanitizeSvgMarkup(svg, '0 0 80 80'))
            : [];
          const hasCompleteFigural =
            Boolean(cleanSvgSoal) &&
            cleanOpsiSvg.length === 5 &&
            cleanOpsiSvg.every(Boolean);

          const looksLikeFigural =
            figuralOnly ||
            Boolean(q.svg_soal?.trim()) ||
            cleanedOptions.every((opt) => /^Gambar\s+[A-E]$/i.test(opt));

          if (looksLikeFigural && !hasCompleteFigural) {
            // Lewati soal figural yang SVG-nya terpotong/tidak lengkap agar tidak memunculkan soal buntu
            continue;
          }

          const cleanQuestion = fixCorruptedLatex(q.question.trim());
          const cleanPembahasan = fixCorruptedLatex(
            (q.pembahasan || 'Pembahasan belum tersedia.').trim()
          );

          normalizedItems.push({
            id: `${normalizedSubtes.toLowerCase()}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 6)}-${idx}`,
            subtes: normalizedSubtes,
            category: normalizedSubtes,
            sub_materi:
              q.sub_materi || (subMateri && subMateri !== 'ALL' ? subMateri : normalizedSubtes),
            referensi:
              q.referensi ||
              `📌 Modifikasi Pola SKD CPNS • Gaya: ${CPNS_MENTORS[normalizedSubtes]?.[0] || 'Privat Al Faiz'}`,
            question: cleanQuestion,
            svg_soal: hasCompleteFigural ? cleanSvgSoal : '',
            options: cleanedOptions,
            opsi_svg: hasCompleteFigural ? cleanOpsiSvg : [],
            correctIndex: correctIdx,
            tkpScores,
            pembahasan: cleanPembahasan,
            explanation: cleanPembahasan,
          });
        }

        if (normalizedItems.length === 0) {
          throw new Error(
            figuralOnly
              ? `SVG figural tidak lengkap dari ${modelName}.`
              : `Format soal ${subtes} tidak sesuai schema.`
          );
        }

        return normalizedItems.slice(0, count);
      } catch (err) {
        lastError = err;
        if (signal?.aborted) {
          throw new Error('Proses pembuatan soal dibatalkan.');
        }
        if (!shouldRetryError(err)) {
          throw err;
        }
      }
    }

    if (round < maxRounds) {
      const backoffMs = 2000 * round + Math.floor(Math.random() * 800);
      await delay(backoffMs, signal);
    }
  }

  throw new Error(
    `Server Gemini gagal merespons di semua model (${String(
      lastError?.message || '503/trafik tinggi'
    )}). Tunggu sekitar 1 menit lalu coba klik Generate kembali.`
  );
}

async function fetchBatchWithTopUp({
  ai,
  subtes,
  subMateri,
  count,
  includeFigural = false,
  figuralOnly = false,
  avoidTopics = [],
  signal,
}) {
  const collected = [];
  const localAvoid = [...avoidTopics];

  for (let attempt = 0; attempt < 2 && collected.length < count; attempt++) {
    const needed = count - collected.length;
    try {
      const batch = await generateBatch({
        ai,
        subtes,
        subMateri,
        count: needed,
        includeFigural: includeFigural && attempt === 0,
        figuralOnly,
        avoidTopics: localAvoid,
        signal,
      });

      for (const item of batch) {
        if (collected.length >= count) break;
        collected.push(item);
        localAvoid.push(summarizeQuestionStem(item.question));
      }
    } catch (err) {
      // Pertahankan soal valid yang sudah terkumpul bila top-up gagal
      if (collected.length > 0 && !signal?.aborted) {
        break;
      }
      throw err;
    }

    if (collected.length < count && attempt === 0) {
      await delay(600, signal);
    }
  }

  return collected;
}

function validateApiKey(apiKey) {
  const trimmed = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmed) {
    throw new Error(
      'Gemini API Key belum diatur. Tambahkan VITE_GEMINI_API_KEY di file .env atau masukkan lewat menu Pengaturan.'
    );
  }
  return trimmed;
}

function buildDrillPlan({ subtes, subMateri, total }) {
  const subMateriLower = (subMateri || '').toLowerCase();
  const isFiguralOnly =
    subtes === 'TIU' &&
    subMateri !== 'ALL' &&
    subMateriLower.includes('figural') &&
    !subMateriLower.includes('verbal') &&
    !subMateriLower.includes('numerik');
  const isTiuMixed = subtes === 'TIU' && subMateri === 'ALL';

  const plan = [];
  const pushChunks = (count, chunkSize, opts) => {
    let rem = count;
    while (rem > 0) {
      const c = Math.min(chunkSize, rem);
      plan.push({ count: c, ...opts });
      rem -= c;
    }
  };

  if (isFiguralOnly) {
    pushChunks(total, 2, { subtes, subMateri, figuralOnly: true, includeFigural: true });
  } else if (isTiuMixed && total >= 5) {
    const figuralCount = Math.max(1, Math.min(6, Math.round(total * 0.2)));
    const nonFiguralCount = total - figuralCount;
    pushChunks(nonFiguralCount, 5, { subtes, subMateri, figuralOnly: false, includeFigural: false });
    pushChunks(figuralCount, 2, {
      subtes,
      subMateri: 'Kemampuan Figural: Serial, Analogi, dan Penalaran Matriks',
      figuralOnly: true,
      includeFigural: true,
    });
  } else {
    pushChunks(total, 5, { subtes, subMateri, figuralOnly: false, includeFigural: false });
  }

  return plan;
}

export async function generateSubtesDrill({
  apiKey,
  subtes = 'TWK',
  subMateri = 'ALL',
  count = 10,
  onProgress,
  signal,
}) {
  const safeKey = validateApiKey(apiKey);
  const ai = new GoogleGenAI({ apiKey: safeKey });
  const safeCount = Math.max(1, Number(count) || 10);
  const plan = buildDrillPlan({ subtes, subMateri, total: safeCount });
  const allQuestions = [];

  try {
    for (let i = 0; i < plan.length; i++) {
      if (signal?.aborted) {
        throw new Error('Proses pembuatan soal dibatalkan.');
      }
      if (i > 0) {
        await delay(500, signal);
      }

      const step = plan[i];
      const batchStartPct = Math.round((allQuestions.length / safeCount) * 100);
      const batchEndPct = Math.min(
        99,
        Math.round(((allQuestions.length + step.count) / safeCount) * 100)
      );

      onProgress?.({
        stageLabel: step.figuralOnly
          ? `Menyusun soal Figural SVG (${i + 1}/${plan.length})...`
          : `Menyusun ${subtes} bagian ${i + 1}/${plan.length}...`,
        generatedCount: allQuestions.length,
        totalCount: safeCount,
        percent: batchStartPct,
        batchStartPct,
        batchEndPct,
        currentBatch: i + 1,
        totalBatches: plan.length,
      });

      const batch = await fetchBatchWithTopUp({
        ai,
        subtes: step.subtes,
        subMateri: step.subMateri,
        count: step.count,
        includeFigural: step.includeFigural,
        figuralOnly: step.figuralOnly,
        avoidTopics: allQuestions.map((q) => summarizeQuestionStem(q.question)),
        signal,
      });
      allQuestions.push(...batch);
    }
  } catch (err) {
    if (err && typeof err === 'object') {
      err.partialQuestions = allQuestions;
    }
    throw err;
  }

  if (allQuestions.length === 0) {
    throw new Error('Tidak ada soal valid yang berhasil dibuat. Silakan coba kembali.');
  }

  onProgress?.({
    stageLabel: 'Soal siap! Membuka layar ujian CAT...',
    generatedCount: allQuestions.length,
    totalCount: allQuestions.length,
    percent: 100,
    batchStartPct: 100,
    batchEndPct: 100,
    currentBatch: plan.length,
    totalBatches: plan.length,
  });

  return {
    title: `Latihan ${subtes}${subMateri !== 'ALL' ? ` — ${subMateri}` : ''} (${allQuestions.length} Soal)`,
    questions: allQuestions,
  };
}

export async function generateTryoutAkbar110({ apiKey, onProgress, signal }) {
  const safeKey = validateApiKey(apiKey);
  const ai = new GoogleGenAI({ apiKey: safeKey });

  // 30 TWK + 35 TIU + 45 TKP = 110 Soal (14 batch ringan: Figural dibagi 2×3 agar SVG tidak terpotong)
  const plan = [
    {
      subtes: 'TWK',
      subMateri: 'Nasionalisme (5 soal) dan Integritas (5 soal)',
      count: 10,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TWK (1/3 — Nasionalisme & Integritas)...',
    },
    {
      subtes: 'TWK',
      subMateri: 'Bela Negara (5 soal) dan Empat Konsensus Kebangsaan (5 soal)',
      count: 10,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TWK (2/3 — Bela Negara & 4 Konsensus)...',
    },
    {
      subtes: 'TWK',
      subMateri:
        'Bahasa Indonesia (6 soal) dan studi kasus gabungan TWK: Nasionalisme, Integritas, Bela Negara, Empat Konsensus (4 soal)',
      count: 10,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TWK (3/3 — Bahasa Indonesia & Kasus)...',
    },
    {
      subtes: 'TIU',
      subMateri:
        'Kemampuan Verbal: Silogisme (4 soal), Penalaran Induktif (3 soal), dan Analitis (4 soal)',
      count: 11,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TIU Verbal (1/5)...',
    },
    {
      subtes: 'TIU',
      subMateri: 'Kemampuan Numerik: Berhitung (4 soal) dan Deret Angka (5 soal)',
      count: 9,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TIU Numerik — Berhitung & Deret (2/5)...',
    },
    {
      subtes: 'TIU',
      subMateri:
        'Kemampuan Numerik: Perbandingan Kuantitatif (4 soal) dan Soal Cerita (5 soal)',
      count: 9,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TIU Numerik — Perbandingan & Cerita (3/5)...',
    },
    {
      subtes: 'TIU',
      subMateri: 'Kemampuan Figural: Serial (2 soal) dan Analogi (1 soal)',
      count: 3,
      includeFigural: true,
      figuralOnly: true,
      label: 'Menyusun TIU Figural SVG (4/5)...',
    },
    {
      subtes: 'TIU',
      subMateri: 'Kemampuan Figural: Analogi (1 soal) dan Penalaran Matriks (2 soal)',
      count: 3,
      includeFigural: true,
      figuralOnly: true,
      label: 'Menyusun TIU Figural SVG (5/5)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Pelayanan Publik',
      count: 8,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (1/6 — Pelayanan Publik)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Jejaring Kerja',
      count: 8,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (2/6 — Jejaring Kerja)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Sosial Budaya',
      count: 7,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (3/6 — Sosial Budaya)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Adaptasi terhadap Perkembangan TIK',
      count: 7,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (4/6 — Adaptasi TIK)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Profesionalisme',
      count: 8,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (5/6 — Profesionalisme)...',
    },
    {
      subtes: 'TKP',
      subMateri: 'Anti Radikalisme',
      count: 7,
      includeFigural: false,
      figuralOnly: false,
      label: 'Menyusun TKP (6/6 — Anti Radikalisme)...',
    },
  ];

  const allQuestions = [];
  const totalCount = 110;

  try {
    for (let i = 0; i < plan.length; i++) {
      if (signal?.aborted) {
        throw new Error('Proses pembuatan soal dibatalkan.');
      }
      if (i > 0) {
        await delay(700, signal);
      }

      const step = plan[i];
      const batchStartPct = Math.round((allQuestions.length / totalCount) * 100);
      const batchEndPct = Math.min(
        99,
        Math.round(((allQuestions.length + step.count) / totalCount) * 100)
      );

      onProgress?.({
        stageLabel: step.label,
        generatedCount: allQuestions.length,
        totalCount,
        percent: batchStartPct,
        batchStartPct,
        batchEndPct,
        currentBatch: i + 1,
        totalBatches: plan.length,
      });

      const avoidTopics = allQuestions
        .filter((q) => q.subtes === step.subtes)
        .map((q) => summarizeQuestionStem(q.question));

      const batch = await fetchBatchWithTopUp({
        ai,
        subtes: step.subtes,
        subMateri: step.subMateri,
        count: step.count,
        includeFigural: step.includeFigural,
        figuralOnly: step.figuralOnly,
        avoidTopics,
        signal,
      });
      allQuestions.push(...batch);
    }
  } catch (err) {
    // Lampirkan progres sementara jika gagal di tengah jalan tanpa merusak perilaku throw
    if (err && typeof err === 'object') {
      err.partialQuestions = allQuestions;
    }
    throw err;
  }

  if (allQuestions.length === 0) {
    throw new Error('Tidak ada soal valid yang berhasil dibuat. Silakan coba kembali.');
  }

  onProgress?.({
    stageLabel: '110 Soal SKD siap! Membuka layar ujian CAT...',
    generatedCount: allQuestions.length,
    totalCount: allQuestions.length,
    percent: 100,
    batchStartPct: 100,
    batchEndPct: 100,
    currentBatch: plan.length,
    totalBatches: plan.length,
  });

  return {
    title: `Try Out Akbar SKD 110 Soal (${new Date().toLocaleDateString('id-ID')})`,
    questions: allQuestions,
  };
}

export async function generateCpnsQuizWithGemini({
  apiKey,
  category = 'TWK',
  count = 10,
}) {
  const subtes = ['TWK', 'TIU', 'TKP'].includes(category) ? category : 'TWK';
  return generateSubtesDrill({ apiKey, subtes, subMateri: 'ALL', count });
}