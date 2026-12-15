import { GoogleGenAI, Type } from '@google/genai';
import { SKD_CURRICULUM, CPNS_MENTORS } from '../features/cpns-quiz/skdCurriculum';

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
];

const QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    subtes: {
      type: Type.STRING,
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
        'Label referensi pola soal & gaya mentor, misal: "📌 Pola CPNS 2018–2024 • Gaya: Privat Al Faiz"',
    },
    question: {
      type: Type.STRING,
      description: 'Teks soal studi kasus / analitis / numerik / figural dalam Bahasa Indonesia baku',
    },
    svg_soal: {
      type: Type.STRING,
      description:
        'Khusus soal Kemampuan Figural: string <svg viewBox="0 0 320 120" ...>...</svg> yang valid. Kosongkan ("") jika bukan soal figural.',
    },
    options: {
      type: Type.ARRAY,
      description: 'Tepat 5 pilihan jawaban teks (A-E) tanpa prefix huruf A./B./dst.',
      items: { type: Type.STRING },
    },
    opsi_svg: {
      type: Type.ARRAY,
      description:
        'Khusus soal Kemampuan Figural: array 5 string <svg viewBox="0 0 80 80" ...>...</svg> untuk opsi A-E. Kosongkan ([]) jika bukan figural.',
      items: { type: Type.STRING },
    },
    correctIndex: {
      type: Type.INTEGER,
      description: 'Indeks jawaban benar/terbaik (poin 5) dari 0 sampai 4.',
    },
    tkpScores: {
      type: Type.ARRAY,
      description:
        'Khusus TKP: array tepat 5 integer berisi distribusi poin unik 1..5 untuk opsi A..E (misal [3, 5, 2, 4, 1]). Kosongkan ([]) untuk TWK/TIU.',
      items: { type: Type.INTEGER },
    },
    pembahasan: {
      type: Type.STRING,
      description:
        'Pembahasan langkah demi langkah yang jelas, analisis eliminasi pengecoh, serta bagian "Cara Cepat / Trik Pengerjaan:" di akhir.',
    },
  },
  required: [
    'subtes',
    'sub_materi',
    'referensi',
    'question',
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

export function sanitizeSvgMarkup(svgStr) {
  if (!svgStr || typeof svgStr !== 'string') return '';
  const trimmed = svgStr.trim();
  if (!trimmed.toLowerCase().includes('<svg')) return '';
  return trimmed
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<svg([^>]*?)>/i, (m, attrs) =>
      `<svg${attrs.replace(/\s(width|height)=("[^"]*"|'[^']*')/gi, '')}>`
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
5) Bahasa Indonesia: menilai pengetahuan tentang bahasa (kebahasaan) dan kemampuan menggunakan bahasa (berbahasa) Indonesia sebagai bahasa nasional dan bahasa negara dengan baik dan/atau benar untuk memahami, menggunakan, mengevaluasi, dan merefleksi informasi.

KALIBRASI GAYA MENTOR TWK (Dhedy R Ghazaly, Privat Al Faiz, Viracun):
- WAJIB berbentuk studi kasus implementatif/analitis (JANGAN buat soal hafalan tahun sejarah atau bunyi pasal mentah).
- Buat opsi pengecoh yang menguji batas tipis antar konsep (misal membedakan cinta tanah air vs nasionalisme vs patriotisme vs bela negara, atau integritas vs profesionalisme).
- Di pembahasan, jelaskan kata kunci kasus dan alasan mengapa 4 opsi pengecoh salah.`,

  TIU: `
REFERENSI MATERI RESMI TIU (Tujuan: menilai penguasaan pengetahuan dan kemampuan mengimplementasikan):
1) Kemampuan Verbal:
   a) Silogisme: bernalar secara deduktif dengan menghubungkan premis-premis yang diberikan, untuk menarik satu kesimpulan logis yang pasti benar tanpa menambahkan asumsi di luar batas informasi.
   b) Penalaran Induktif: mengidentifikasi pola hubungan, tren, atau prinsip umum dari serangkaian informasi yang terpisah untuk merumuskan generalisasi, penjelasan, atau perkiraan yang paling berpeluang benar.
   c) Analitis: mengurai informasi kompleks, memetakan struktur hubungan antar variabel, serta menyusun atau mengevaluasi kombinasi keputusan yang valid berdasarkan seperangkat syarat dan batasan.
2) Kemampuan Numerik:
   a) Berhitung: kemampuan hitung sederhana dan manipulasi pecahan/desimal/persen.
   b) Deret Angka: melihat pola hubungan angka (larik, bertingkat, Fibonacci, operasi kombinasi).
   c) Perbandingan Kuantitatif: menarik kesimpulan berdasarkan dua atau tiga data kuantitatif (misal hubungan P dan Q, termasuk kasus hubungan tidak dapat ditentukan).
   d) Soal Cerita: melakukan analisis kuantitatif dari informasi yang diberikan (kecepatan/jarak/waktu, perbandingan senilai/berbalik nilai, aritmetika sosial, peluang/kombinasi).
3) Kemampuan Figural:
   a) Serial: melihat pola hubungan dalam bentuk gambar berurutan.
   b) Analogi: bernalar melalui perbandingan dua gambar yang memiliki hubungan tertentu kemudian menggunakan konsep hubungan tersebut pada situasi lain.
   c) Penalaran Matriks: memahami pola melalui berbagai perspektif dalam matriks gambar untuk menyelesaikan bagian yang hilang.

KALIBRASI GAYA MENTOR TIU (Privat Al Faiz, Sang Tutor, Viracun):
- Modifikasi struktur soal CPNS 2018–2024 (ubah angka & konteks cerita agar segar namun tingkat kesulitan HOTS tetap sama).
- Untuk Silogisme gunakan aturan modus tollens / ekuivalensi / kuantor "Semua - Sebagian".
- Di pembahasan, WAJIB sertakan "Cara Cepat / Trik Pengerjaan:" (misal trik pemisalan angka, eliminasi opsi mustahil, atau rumus cepat).`,

  TKP: `
REFERENSI MATERI RESMI TKP (Tujuan: menilai penguasaan pengetahuan dan kemampuan mengimplementasikan):
1) Pelayanan Publik: memberikan pelayanan terbaik kepada publik sesuai tugas melalui sikap ramah, respons cekatan, tanpa pamrih, serta upaya memperbaiki kualitas pelayanan secara berkesinambungan.
2) Jejaring Kerja: membangun dan memelihara kolaborasi internal dan eksternal yang mendorong peran aktif berbagai pihak untuk mencapai tujuan organisasi.
3) Sosial Budaya: membangun hubungan sosial positif dengan orang lain didasari penghargaan terhadap keragaman latar belakang sosial budaya untuk mewujudkan komunitas sosial harmonis dan terintegrasi.
4) Adaptasi terhadap Perkembangan TIK: menyesuaikan diri terhadap perkembangan dan perubahan TIK melalui penerimaan serta pemanfaatan TIK secara bijak guna mempermudah penyelesaian tugas dengan tetap mematuhi prinsip-prinsip etis yang relevan.
5) Profesionalisme: menampilkan keahlian dalam bidangnya, mengedepankan akuntabilitas dan integritas, serta menunjukkan komitmen dalam bekerja dan berkontribusi dalam organisasi.
6) Anti Radikalisme: berpikir dan bertindak secara bijak, menolak segala bentuk perilaku kekerasan dan/atau pemaksaan kehendak atas keyakinan pribadi (agama, politik, aliran), serta menerima perbedaan ideologi yang tidak bertentangan dengan ideologi bangsa.

KALIBRASI GAYA MENTOR TKP (Fandi AP, Privat Al Faiz, Viracun):
- Buat dilema situasional dunia kerja ASN yang realistis di mana kelima opsi terlihat sopan/positif, namun hanya 1 opsi yang mencakup solusi tuntas + sesuai regulasi/etika (poin 5).
- Di pembahasan, sebutkan indikator kata kunci untuk masing-masing aspek TKP di atas dan rincian kenapa tiap opsi mendapat skor 5, 4, 3, 2, 1.`,
};

function buildSubtesPrompt({ subtes, subMateri, count, includeFigural = false }) {
  const syllabusList = SKD_CURRICULUM[subtes] || [];
  const mentors = CPNS_MENTORS[subtes] || ['Privat Al Faiz', 'Viracun'];
  const blueprintText = OFFICIAL_SKD_BLUEPRINT[subtes] || '';

  const subMateriInstruction =
    subMateri && subMateri !== 'ALL'
      ? `Fokus KHUSUS pada sub-materi: "${subMateri}".`
      : `Sebar soal secara merata mencakup seluruh cakupan sub-materi resmi ${subtes}${
          syllabusList.length ? ` (${syllabusList.map((s) => s.label).join(', ')})` : ''
        }.`;

  let formatRules = '';
  if (subtes === 'TWK') {
    formatRules = `- Isi tkpScores dengan [], svg_soal dengan "", dan opsi_svg dengan [].`;
  } else if (subtes === 'TIU') {
    formatRules = `
- ${
      includeFigural
        ? 'Sertakan 2–3 soal Kemampuan Figural (Serial / Analogi / Penalaran Matriks) dan sisanya Kemampuan Verbal & Numerik.'
        : 'Jika sub-materi yang dipilih adalah Figural, buat soal Kemampuan Figural; jika bukan, isi svg_soal dengan "" dan opsi_svg dengan [].'
    }
- Untuk setiap soal Kemampuan Figural:
  * WAJIB isi "svg_soal" dengan string SVG valid ber-atribut viewBox="0 0 320 120" menggunakan bentuk geometris kontras (circle, rect, polygon, line, path, rotasi/arsiran dengan warna #1B4D3E, #802913, #191D18, none).
  * WAJIB isi "opsi_svg" dengan array tepat 5 string SVG valid ber-atribut viewBox="0 0 80 80" untuk opsi A–E, dan isi "options" dengan ["Gambar A", "Gambar B", "Gambar C", "Gambar D", "Gambar E"].
- Isi tkpScores dengan [].`;
  } else if (subtes === 'TKP') {
    formatRules = `
- WAJIB isi "tkpScores" dengan array tepat 5 angka unik (permutasi dari [1, 2, 3, 4, 5]), dan "correctIndex" adalah indeks opsi bernilai 5.
- Isi svg_soal dengan "" dan opsi_svg dengan [].`;
  }

  return `Anda adalah tim penyusun soal resmi SKD CPNS BKN tingkat HOTS & tentor bimbingan CPNS (${mentors.join(', ')}).
Buat tepat ${count} soal untuk subtes ${subtes}.
${subMateriInstruction}

${blueprintText}

ATURAN FORMAT OUTPUT:
${formatRules}
1. Semua teks menggunakan Bahasa Indonesia baku sesuai EYD V.
2. Pada field "referensi", tulis asal pola soal & gaya tentor, contoh: "📌 Modifikasi CPNS 2019 • Gaya: Privat Al Faiz", "📌 Pola CPNS 2021 • Gaya: Dhedy R Ghazaly", "📌 Pola CPNS 2024 • Gaya: Fandi AP", atau "📌 Pola CPNS 2023 • Gaya: Sang Tutor".
3. Pada field "pembahasan", jelaskan analisis jawaban langkah demi langkah lalu akhiri dengan baris baru: "Cara Cepat / Trik Pengerjaan: ...".
4. Kembalikan tepat ${count} soal dalam format JSON valid sesuai schema.
5. NOTASI MATEMATIKA: tulis semua rumus/simbol (pecahan, akar, pangkat, ×, ÷, persamaan) dalam LaTeX
   yang dibungkus tanda dolar. Contoh hasil akhir yang dibaca pengguna: $\\frac{3}{8}$, $\\sqrt{112}$, $2024^{2}$, $12 \\times 5$.
   Karena output berupa JSON string, setiap backslash LaTeX harus ditulis ganda di dalam JSON
   (contoh nilai field: "Hitung $\\\\frac{3}{8} \\\\times 16$").
   Berlaku untuk field question, options, dan pembahasan. Teks biasa jangan dibungkus $.`;
}

async function generateBatch({ ai, subtes, subMateri, count, includeFigural }) {
  const prompt = buildSubtesPrompt({ subtes, subMateri, count, includeFigural });
  const maxRounds = 2;

  for (let round = 1; round <= maxRounds; round++) {
    for (const modelName of MODEL_CANDIDATES) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: BATCH_RESPONSE_SCHEMA,
            temperature: 0.75,
          },
        });

        const rawText = response.text;
        if (!rawText) throw new Error(`Respons kosong dari ${modelName} pada batch ${subtes}.`);
        const parsed = JSON.parse(rawText);
        if (!Array.isArray(parsed?.questions) || parsed.questions.length === 0) {
          throw new Error(`Format soal ${subtes} tidak sesuai schema.`);
        }

        return parsed.questions.map((q, idx) => {
          const normalizedSubtes = ['TWK', 'TIU', 'TKP'].includes(q.subtes) ? q.subtes : subtes;
          const tkpScores =
            normalizedSubtes === 'TKP' && Array.isArray(q.tkpScores) && q.tkpScores.length === 5
              ? q.tkpScores.map((n) => Math.min(5, Math.max(1, Number(n) || 1)))
              : undefined;

          let correctIdx =
            typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 4
              ? q.correctIndex
              : 0;
          if (tkpScores) {
            const maxVal = Math.max(...tkpScores);
            correctIdx = tkpScores.indexOf(maxVal);
          }

          const cleanSvgSoal = sanitizeSvgMarkup(q.svg_soal);
          const cleanOpsiSvg = Array.isArray(q.opsi_svg)
            ? q.opsi_svg.slice(0, 5).map(sanitizeSvgMarkup)
            : [];

          return {
            id: `${normalizedSubtes.toLowerCase()}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 6)}-${idx}`,
            subtes: normalizedSubtes,
            category: normalizedSubtes,
            sub_materi: q.sub_materi || subMateri || normalizedSubtes,
            referensi:
              q.referensi ||
              `📌 Pola CPNS 2024 • Gaya: ${CPNS_MENTORS[normalizedSubtes]?.[0] || 'Privat Al Faiz'}`,
            question: q.question,
            svg_soal: cleanSvgSoal,
            options: Array.isArray(q.options) ? q.options.slice(0, 5) : ['A', 'B', 'C', 'D', 'E'],
            opsi_svg: cleanOpsiSvg.length === 5 && cleanOpsiSvg.every(Boolean) ? cleanOpsiSvg : [],
            correctIndex: correctIdx,
            tkpScores,
            pembahasan: q.pembahasan || 'Pembahasan belum tersedia.',
            explanation: q.pembahasan || 'Pembahasan belum tersedia.',
          };
        });
      } catch (err) {
        const errMsg = String(err?.message || err);
        const canFallback =
          errMsg.includes('503') ||
          errMsg.includes('429') ||
          errMsg.includes('404') ||
          errMsg.includes('UNAVAILABLE') ||
          errMsg.includes('NOT_FOUND');

        if (!canFallback) {
          throw err;
        }
      }
    }

    if (round < maxRounds) {
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
  }

  throw new Error(
    'Server Gemini sedang mengalami lonjakan trafik (503) di semua model. Tunggu sekitar 1 menit lalu coba klik Generate kembali.'
  );
}

function validateApiKey(apiKey) {
  if (!apiKey) {
    throw new Error(
      'Gemini API Key belum diatur. Tambahkan VITE_GEMINI_API_KEY di file .env atau masukkan lewat menu Pengaturan.'
    );
  }
}

export async function generateSubtesDrill({
  apiKey,
  subtes = 'TWK',
  subMateri = 'ALL',
  count = 10,
  onProgress,
}) {
  validateApiKey(apiKey);
  const ai = new GoogleGenAI({ apiKey });
  const isFiguralSelected =
    subtes === 'TIU' && (subMateri === 'ALL' || subMateri.toLowerCase().includes('figural'));

  if (count <= 10) {
    onProgress?.({
      stageLabel: `Menyusun ${count} soal ${subtes} sesuai ketentuan SKD...`,
      generatedCount: 0,
      totalCount: count,
    });
    const questions = await generateBatch({
      ai,
      subtes,
      subMateri,
      count,
      includeFigural: isFiguralSelected,
    });
    onProgress?.({
      stageLabel: 'Selesai menyusun soal!',
      generatedCount: questions.length,
      totalCount: count,
    });
    return {
      title: `Latihan ${subtes}${subMateri !== 'ALL' ? ` — ${subMateri}` : ''} (${questions.length} Soal)`,
      questions,
    };
  }

  // Pecah menjadi batch max 10 soal agar respons cepat dan minim error 503
  const batchSizes = [];
  let remaining = count;
  while (remaining > 0) {
    const chunk = Math.min(10, remaining);
    batchSizes.push(chunk);
    remaining -= chunk;
  }

  const allQuestions = [];
  for (let i = 0; i < batchSizes.length; i++) {
    onProgress?.({
      stageLabel: `Menyusun ${subtes} bagian ${i + 1}/${batchSizes.length} (${allQuestions.length}/${count} soal)...`,
      generatedCount: allQuestions.length,
      totalCount: count,
    });
    const batch = await generateBatch({
      ai,
      subtes,
      subMateri,
      count: batchSizes[i],
      includeFigural: isFiguralSelected && i === batchSizes.length - 1,
    });
    allQuestions.push(...batch);
  }

  onProgress?.({
    stageLabel: 'Selesai menyusun soal!',
    generatedCount: allQuestions.length,
    totalCount: count,
  });

  return {
    title: `Latihan ${subtes}${subMateri !== 'ALL' ? ` — ${subMateri}` : ''} (${allQuestions.length} Soal)`,
    questions: allQuestions,
  };
}

export async function generateTryoutAkbar110({ apiKey, onProgress }) {
  validateApiKey(apiKey);
  const ai = new GoogleGenAI({ apiKey });

  // 30 TWK + 35 TIU + 45 TKP = 110 Soal dipecah menjadi 10 batch ringan (10-12 soal/batch)
  const plan = [
    { subtes: 'TWK', subMateri: 'ALL', count: 10, includeFigural: false, label: 'Menyusun TWK (1/3 — Nasionalisme & Integritas)...' },
    { subtes: 'TWK', subMateri: 'ALL', count: 10, includeFigural: false, label: 'Menyusun TWK (2/3 — Bela Negara & 4 Konsensus)...' },
    { subtes: 'TWK', subMateri: 'ALL', count: 10, includeFigural: false, label: 'Menyusun TWK (3/3 — Bahasa Indonesia & Kasus)...' },
    { subtes: 'TIU', subMateri: 'Kemampuan Verbal (Silogisme, Induktif, Analitis)', count: 12, includeFigural: false, label: 'Menyusun TIU Verbal (1/3)...' },
    { subtes: 'TIU', subMateri: 'Kemampuan Numerik (Berhitung, Deret, Perbandingan, Cerita)', count: 12, includeFigural: false, label: 'Menyusun TIU Numerik (2/3)...' },
    { subtes: 'TIU', subMateri: 'Kemampuan Numerik & Kemampuan Figural (Serial, Analogi, Matriks)', count: 11, includeFigural: true, label: 'Menyusun TIU Numerik & Figural SVG (3/3)...' },
    { subtes: 'TKP', subMateri: 'Pelayanan Publik & Jejaring Kerja', count: 12, includeFigural: false, label: 'Menyusun TKP (1/4 — Pelayanan Publik & Jejaring)...' },
    { subtes: 'TKP', subMateri: 'Sosial Budaya & Adaptasi TIK', count: 11, includeFigural: false, label: 'Menyusun TKP (2/4 — Sosial Budaya & TIK)...' },
    { subtes: 'TKP', subMateri: 'Profesionalisme', count: 11, includeFigural: false, label: 'Menyusun TKP (3/4 — Profesionalisme)...' },
    { subtes: 'TKP', subMateri: 'Anti Radikalisme', count: 11, includeFigural: false, label: 'Menyusun TKP (4/4 — Anti Radikalisme)...' },
  ];

  const allQuestions = [];
  const totalCount = 110;

  for (let i = 0; i < plan.length; i++) {
    const step = plan[i];
    onProgress?.({
      stageLabel: step.label,
      generatedCount: allQuestions.length,
      totalCount,
      currentBatch: i + 1,
      totalBatches: plan.length,
    });
    const batch = await generateBatch({
      ai,
      subtes: step.subtes,
      subMateri: step.subMateri,
      count: step.count,
      includeFigural: step.includeFigural,
    });
    allQuestions.push(...batch);
  }

  onProgress?.({
    stageLabel: '110 Soal SKD Siap! Memulai Simulasi...',
    generatedCount: allQuestions.length,
    totalCount,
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