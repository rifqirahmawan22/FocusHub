export const SKD_RULES = {
  TWK: {
    code: 'TWK',
    name: 'Tes Wawasan Kebangsaan',
    totalQuestions: 30,
    correctPoints: 5,
    wrongPoints: 0,
    maxScore: 150,
    passingGrade: 65,
    ruleNote: 'Benar = 5, Salah/Kosong = 0 | Maks = 150 | PG = 65',
  },
  TIU: {
    code: 'TIU',
    name: 'Tes Intelegensia Umum',
    totalQuestions: 35,
    correctPoints: 5,
    wrongPoints: 0,
    maxScore: 175,
    passingGrade: 80,
    ruleNote: 'Benar = 5, Salah/Kosong = 0 | Maks = 175 | PG = 80',
  },
  TKP: {
    code: 'TKP',
    name: 'Tes Karakteristik Pribadi',
    totalQuestions: 45,
    minPoints: 1,
    maxPoints: 5,
    maxScore: 225,
    passingGrade: 166,
    ruleNote: 'Opsi A–E bernilai 1 s.d. 5 | Maks = 225 | PG = 166',
  },
  TRYOUT_TOTAL_QUESTIONS: 110,
  TRYOUT_DURATION_SECONDS: 100 * 60, // 100 menit
  TRYOUT_MAX_SCORE: 550,
};

export const SKD_CURRICULUM = {
  TWK: [
    {
      id: 'Nasionalisme',
      label: 'Nasionalisme',
      description:
        'Cinta tanah air, kesadaran berbangsa/bernegara, penghargaan keberagaman, persatuan & kesatuan dengan mempertahankan identitas nasional.',
    },
    {
      id: 'Integritas',
      label: 'Integritas',
      description:
        'Keselarasan pikiran, perkataan, sikap, dan tindakan; kejujuran, tanggung jawab, konsistensi, dan keteguhan moral ASN.',
    },
    {
      id: 'Bela Negara',
      label: 'Bela Negara',
      description:
        'Kecintaan tanah air, kesadaran berbangsa, setia pada Pancasila, rela berkorban, kemampuan awal bela negara sesuai peran & peraturan perundang-undangan.',
    },
    {
      id: 'Empat Konsensus Kebangsaan',
      label: 'Empat Konsensus Kebangsaan',
      description:
        'Analisis & penerapan Pancasila, UUD NRI Tahun 1945, NKRI, dan Bhinneka Tunggal Ika dalam studi kasus kenegaraan.',
    },
    {
      id: 'Bahasa Indonesia',
      label: 'Bahasa Indonesia',
      description:
        'Pengetahuan kebahasaan & kemampuan berbahasa Indonesia yang baik/benar untuk memahami, menggunakan, mengevaluasi, dan merefleksi informasi.',
    },
  ],
  TIU: [
    {
      id: 'Verbal - Silogisme',
      group: 'Kemampuan Verbal',
      label: 'Silogisme',
      description:
        'Penalaran deduktif menghubungkan premis-premis tanpa menambah asumsi di luar informasi.',
    },
    {
      id: 'Verbal - Penalaran Induktif',
      group: 'Kemampuan Verbal',
      label: 'Penalaran Induktif',
      description:
        'Mengidentifikasi pola hubungan, tren, atau prinsip umum dari serangkaian informasi terpisah untuk merumuskan generalisasi paling berpeluang benar.',
    },
    {
      id: 'Verbal - Analitis',
      group: 'Kemampuan Verbal',
      label: 'Analitis',
      description:
        'Mengurai informasi kompleks, memetakan hubungan antar variabel, menyusun/mengevaluasi kombinasi keputusan valid berdasarkan syarat & batasan.',
    },
    {
      id: 'Numerik - Berhitung',
      group: 'Kemampuan Numerik',
      label: 'Berhitung',
      description: 'Hitung sederhana & manipulasi aljabar cepat.',
    },
    {
      id: 'Numerik - Deret Angka',
      group: 'Kemampuan Numerik',
      label: 'Deret Angka',
      description: 'Menemukan pola hubungan barisan angka bertingkat maupun larik.',
    },
    {
      id: 'Numerik - Perbandingan Kuantitatif',
      group: 'Kemampuan Numerik',
      label: 'Perbandingan Kuantitatif',
      description:
        'Menarik kesimpulan berdasarkan dua atau tiga data kuantitatif (hubungan P, Q, R).',
    },
    {
      id: 'Numerik - Soal Cerita',
      group: 'Kemampuan Numerik',
      label: 'Soal Cerita',
      description: 'Analisis kuantitatif terapan dari informasi teks (kecepatan, peluang, perbandingan, aritmetika sosial).',
    },
    {
      id: 'Figural - Serial',
      group: 'Kemampuan Figural',
      label: 'Figural Serial (SVG)',
      isFigural: true,
      description: 'Pola hubungan dalam bentuk gambar berurutan (rotasi, jumlah sisi, pergeseran, arsiran).',
    },
    {
      id: 'Figural - Analogi',
      group: 'Kemampuan Figural',
      label: 'Figural Analogi (SVG)',
      isFigural: true,
      description: 'Perbandingan dua gambar yang memiliki hubungan transformasi tertentu lalu diterapkan pada gambar target.',
    },
    {
      id: 'Figural - Penalaran Matriks',
      group: 'Kemampuan Figural',
      label: 'Figural Penalaran Matriks (SVG)',
      isFigural: true,
      description: 'Memahami pola matriks gambar 3x3 dari berbagai perspektif untuk melengkapi bagian kosong.',
    },
  ],
  TKP: [
    {
      id: 'Pelayanan Publik',
      label: 'Pelayanan Publik',
      description:
        'Ramah, respons cekatan, tanpa pamrih, perbaikan kualitas layanan berkesinambungan.',
    },
    {
      id: 'Jejaring Kerja',
      label: 'Jejaring Kerja',
      description: 'Kolaborasi internal & eksternal mendorong peran aktif berbagai pihak.',
    },
    {
      id: 'Sosial Budaya',
      label: 'Sosial Budaya',
      description:
        'Hubungan sosial positif dengan penghargaan keragaman latar belakang sosial budaya.',
    },
    {
      id: 'Adaptasi terhadap Perkembangan TIK',
      label: 'Adaptasi terhadap Perkembangan TIK',
      description:
        'Penerimaan & pemanfaatan TIK secara bijak dan etis untuk mempermudah tugas.',
    },
    {
      id: 'Profesionalisme',
      label: 'Profesionalisme',
      description:
        'Keahlian bidang, akuntabilitas, integritas, komitmen bekerja & berkontribusi.',
    },
    {
      id: 'Anti Radikalisme',
      label: 'Anti Radikalisme',
      description:
        'Berpikir & bertindak bijak, menolak kekerasan/pemaksaan kehendak atas keyakinan pribadi serta menerima perbedaan ideologi yang tidak bertentangan dengan ideologi bangsa.',
    },
  ],
};

export const CPNS_MENTORS = {
  TWK: ['Privat Al Faiz', 'Viracun', 'Dhedy R Ghazaly'],
  TIU: ['Privat Al Faiz', 'Viracun', 'Sang Tutor'],
  TKP: ['Privat Al Faiz', 'Viracun', 'Fandi AP'],
};

export function evaluateSkdAnswers(questions = [], userAnswers = {}) {
  let twkScore = 0;
  let tiuScore = 0;
  let tkpScore = 0;
  let twkCount = 0;
  let tiuCount = 0;
  let tkpCount = 0;

  questions.forEach((q, idx) => {
    const subtes = q.subtes || q.category || 'TWK';
    const ans = userAnswers[idx];

    if (subtes === 'TWK') {
      twkCount += 1;
      if (ans !== undefined && ans === q.correctIndex) {
        twkScore += 5;
      }
    } else if (subtes === 'TIU') {
      tiuCount += 1;
      if (ans !== undefined && ans === q.correctIndex) {
        tiuScore += 5;
      }
    } else if (subtes === 'TKP') {
      tkpCount += 1;
      if (ans !== undefined) {
        if (Array.isArray(q.tkpScores) && typeof q.tkpScores[ans] === 'number') {
          tkpScore += q.tkpScores[ans];
        } else if (ans === q.correctIndex) {
          tkpScore += 5;
        }
      }
    }
  });

  const totalScore = twkScore + tiuScore + tkpScore;
  const maxScore = twkCount * 5 + tiuCount * 5 + tkpCount * 5;

  const twkPassed = twkCount > 0 ? twkScore >= (twkCount === 30 ? SKD_RULES.TWK.passingGrade : Math.round((twkCount * 5 * 65) / 150)) : true;
  const tiuPassed = tiuCount > 0 ? tiuScore >= (tiuCount === 35 ? SKD_RULES.TIU.passingGrade : Math.round((tiuCount * 5 * 80) / 175)) : true;
  const tkpPassed = tkpCount > 0 ? tkpScore >= (tkpCount === 45 ? SKD_RULES.TKP.passingGrade : Math.round((tkpCount * 5 * 166) / 225)) : true;

  return {
    twkScore,
    tiuScore,
    tkpScore,
    twkCount,
    tiuCount,
    tkpCount,
    twkMax: twkCount * 5,
    tiuMax: tiuCount * 5,
    tkpMax: tkpCount * 5,
    twkPassed,
    tiuPassed,
    tkpPassed,
    totalScore,
    maxScore,
    isPassedPG: twkPassed && tiuPassed && tkpPassed,
  };
}
