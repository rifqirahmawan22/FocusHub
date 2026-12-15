export const INITIAL_QA_CURRICULUM = [
  // 1. QA Fundamentals
  {
    moduleOrder: 1,
    moduleName: 'QA Fundamentals & Test Design',
    title: 'SDLC, STLC & Bug Lifecycle',
    description: 'Memahami alur pengujian perangkat lunak, severity vs priority, dan pelaporan bug yang efektif.',
    completed: false,
  },
  {
    moduleOrder: 1,
    moduleName: 'QA Fundamentals & Test Design',
    title: 'Black-Box Test Design (EP & BVA)',
    description: 'Teknik Equivalence Partitioning, Boundary Value Analysis, dan Decision Table untuk menulis test case.',
    completed: false,
  },
  {
    moduleOrder: 1,
    moduleName: 'QA Fundamentals & Test Design',
    title: 'Menyusun Test Plan & Test Case Matrix',
    description: 'Menulis skenario positif, negatif, dan edge case dengan format Given-When-Then / Steps-Expected.',
    completed: false,
  },
  // 2. Katalon WebUI Basics
  {
    moduleOrder: 2,
    moduleName: 'Katalon Studio & WebUI Recorder',
    title: 'Struktur Project Katalon & Profiles',
    description: 'Mengatur Execution Profile (dev/staging), GlobalVariable, dan folder Test Cases / Test Suites.',
    completed: false,
  },
  {
    moduleOrder: 2,
    moduleName: 'Katalon Studio & WebUI Recorder',
    title: 'WebUI Recorder & Spy Web',
    description: 'Merekam skenario login/CRUD dan menangkap elemen DOM menggunakan Spy Web.',
    completed: false,
  },
  {
    moduleOrder: 2,
    moduleName: 'Katalon Studio & WebUI Recorder',
    title: 'Wait Strategy & Verification Keywords',
    description: 'Mengganti delay statis dengan waitForElementVisible, verifyElementPresent, dan Smart Wait.',
    completed: false,
  },
  // 3. Object Repository
  {
    moduleOrder: 3,
    moduleName: 'Object Repository & Dynamic Locators',
    title: 'XPath Axes & CSS Selector Stabil',
    description: 'Membuat locator tahan banting (contains, text(), following-sibling) tanpa bergantung pada ID dinamis.',
    completed: false,
  },
  {
    moduleOrder: 3,
    moduleName: 'Object Repository & Dynamic Locators',
    title: 'Parameterized Test Objects',
    description: 'Menggunakan variabel ${index} atau ${label} di dalam Object Repository agar 1 objek bisa dipakai ulang.',
    completed: false,
  },
  {
    moduleOrder: 3,
    moduleName: 'Object Repository & Dynamic Locators',
    title: 'Handling Iframe, Alert & New Tab',
    description: 'Berpindah konteks dengan switchToFrame, switchToWindowIndex, dan acceptAlert.',
    completed: false,
  },
  // 4. Groovy Scripting
  {
    moduleOrder: 4,
    moduleName: 'Groovy Scripting & Custom Keywords',
    title: 'Script Mode & Variabel Groovy',
    description: 'Menggunakan loop, kondisi if/else, list/map, dan manipulasi string di Script Mode Katalon.',
    completed: false,
  },
  {
    moduleOrder: 4,
    moduleName: 'Groovy Scripting & Custom Keywords',
    title: 'Membuat Custom Keywords (@Keyword)',
    description: 'Membungkus fungsi login, generator data random, atau helper tabel ke dalam Keywords reusable.',
    completed: false,
  },
  {
    moduleOrder: 4,
    moduleName: 'Groovy Scripting & Custom Keywords',
    title: 'Failure Handling & Test Listeners',
    description: 'Mengatur FailureHandling (STOP_ON_FAILURE vs CONTINUE) serta @BeforeTestCase / @AfterTestCase.',
    completed: false,
  },
  // 5. Data-Driven & API
  {
    moduleOrder: 5,
    moduleName: 'Data-Driven & API Testing',
    title: 'Data-Driven Testing (Excel / CSV)',
    description: 'Binding Test Data ke Test Suite untuk menjalankan skenario login/form dengan banyak kombinasi data.',
    completed: false,
  },
  {
    moduleOrder: 5,
    moduleName: 'Data-Driven & API Testing',
    title: 'REST API Testing & JSON Slurper',
    description: 'Mengirim request GET/POST, memvalidasi status code (200/201), dan parsing JSON dengan JsonSlurper.',
    completed: false,
  },
  {
    moduleOrder: 5,
    moduleName: 'Data-Driven & API Testing',
    title: 'Chaining API Auth ke WebUI',
    description: 'Mengambil token/data dari API lalu menyuntikkannya ke alur pengujian WebUI.',
    completed: false,
  },
  // 6. Git & CI/CD
  {
    moduleOrder: 6,
    moduleName: 'Git, CI/CD & Reporting',
    title: 'Git Workflow untuk Project Katalon',
    description: 'Mengatur .gitignore Katalon (Reports/, Libs/, bin/) dan kolaborasi branch tanpa konflik.',
    completed: false,
  },
  {
    moduleOrder: 6,
    moduleName: 'Git, CI/CD & Reporting',
    title: 'Headless Execution & Analisis Report',
    description: 'Menjalankan suite di Chrome Headless serta membaca log HTML/JUnit report untuk debugging.',
    completed: false,
  },
];

export const STARTER_CPNS_QUIZ = {
  title: 'Paket Starter Offline — Simulasi HOTS TWK & TIU #1',
  category: 'MIXED',
  source: 'starter',
  questionCount: 10,
  lastScore: null,
  lastAttemptAt: null,
  questions: [
    {
      id: 'q1',
      category: 'TWK',
      subtopic: 'Pilar Negara & Implementasi Pancasila',
      question:
        'Sebuah pemerintah daerah menerbitkan peraturan zonasi sekolah yang memprioritaskan warga sekitar tanpa memandang latar belakang ekonomi maupun agama, namun tetap menyediakan jalur afirmasi bagi keluarga kurang mampu. Kebijakan tersebut mencerminkan pengamalan Pancasila khususnya sila...',
      options: [
        'Sila pertama karena mengedepankan toleransi beragama di sekolah',
        'Sila kedua dan kelima karena menjamin kesetaraan hak akses pendidikan serta keadilan sosial',
        'Sila ketiga karena membatasi mobilitas pelajar antarwilayah',
        'Sila keempat karena diputuskan oleh kepala daerah secara langsung',
        'Sila kedua saja karena berfokus pada bantuan sosial tunai',
      ],
      correctIndex: 1,
      explanation:
        'Menghapus diskriminasi akses adalah wujud kemanusiaan yang adil dan beradab (Sila 2), sedangkan jalur afirmasi bagi keluarga kurang mampu adalah upaya pemerataan kesejahteraan dan keadilan sosial (Sila 5).',
    },
    {
      id: 'q2',
      category: 'TWK',
      subtopic: 'UUD 1945 & Sistem Ketatanegaraan',
      question:
        'Apabila Rancangan Undang-Undang (RUU) yang telah disetujui bersama oleh DPR dan Presiden tidak kunjung disahkan oleh Presiden dalam waktu 30 hari sejak disetujui bersama, maka menurut Pasal 20 ayat (5) UUD NRI Tahun 1945...',
      options: [
        'RUU tersebut batal demi hukum dan harus dibahas ulang di masa sidang berikutnya',
        'RUU tersebut dikembalikan ke DPR untuk dilakukan pemungutan suara ulang',
        'RUU tersebut sah menjadi Undang-Undang dan wajib diundangkan',
        'Mahkamah Konstitusi berwenang mengambil alih pengesahan RUU',
        'Presiden wajib menerbitkan Perppu sebagai pengganti RUU tersebut',
      ],
      correctIndex: 2,
      explanation:
        'Sesuai Pasal 20 ayat (5) UUD 1945, dalam hal RUU yang telah disetujui bersama tidak disahkan Presiden dalam waktu 30 hari, RUU tersebut sah menjadi UU dan wajib diundangkan.',
    },
    {
      id: 'q3',
      category: 'TWK',
      subtopic: 'Integritas & Anti-Korupsi',
      question:
        'Seorang ASN pengadaan barang menolak menerima bingkisan hari raya bernilai besar dari vendor yang sedang mengikuti proses tender di instansinya, meskipun vendor berdalih hal tersebut hanyalah tradisi silaturahmi. Sikap ASN tersebut paling tepat mencerminkan nilai integritas...',
      options: [
        'Peduli dan kerja keras terhadap anggaran negara',
        'Berani menolak benturan kepentingan dan potensi gratifikasi',
        'Kesederhanaan dalam gaya hidup sehari-hari',
        'Kemandirian dalam bekerja tanpa tim',
        'Kepatuhan prosedural terhadap jam kerja kantor',
      ],
      correctIndex: 1,
      explanation:
        'Pemberian dari pihak yang berhubungan dengan jabatan (vendor tender) merupakan gratifikasi yang berpotensi menimbulkan benturan kepentingan. Menolaknya menunjukkan integritas dan keberanian menjaga objektivitas.',
    },
    {
      id: 'q4',
      category: 'TWK',
      subtopic: 'Nasionalisme & Bela Negara',
      question:
        'Di tengah maraknya disinformasi digital menjelang kebijakan publik baru, seorang analis data muda membuat portal cek-fakta berbasis sumber resmi agar masyarakat tidak mudah terprovokasi. Tindakan tersebut merupakan wujud bela negara dalam konteks...',
      options: [
        'Mobilisasi pertahanan fisik wilayah perbatasan',
        'Pengabdian sesuai profesi untuk menjaga ketahanan informasi nasional',
        'Pelatihan dasar kemiliteran wajib bagi seluruh warga negara',
        'Pembatasan kebebasan berpendapat di ruang publik digital',
        'Sentralisasi seluruh media massa oleh pemerintah pusat',
      ],
      correctIndex: 1,
      explanation:
        'Sesuai UU Pengelolaan Sumber Daya Nasional untuk Pertahanan Negara, bela negara tidak hanya bersifat fisik/militer, melainkan juga pengabdian sesuai profesi untuk menghadapi ancaman non-militer seperti hoaks.',
    },
    {
      id: 'q5',
      category: 'TWK',
      subtopic: 'Bahasa Indonesia (Kalimat Efektif)',
      question:
        'Manakah di antara kalimat berikut yang paling efektif sesuai kaidah PUEBI/EYD V untuk laporan resmi kedinasan?',
      options: [
        'Bagi para peserta seleksi diharap segera memasuki ruang ujian sekarang juga.',
        'Untuk mempersingkat waktu, kami persilakan Bapak Kepala Dinas menyampaikan sambutan.',
        'Peserta seleksi diharapkan segera memasuki ruang ujian.',
        'Dalam rapat tersebut membahas mengenai peningkatan kualitas pelayanan publik.',
        'Semua pegawai-pegawai diwajibkan untuk mengisi daftar hadir tepat waktu.',
      ],
      correctIndex: 2,
      explanation:
        'Kalimat C memiliki subjek yang jelas ("Peserta seleksi") dan predikat pasif yang tepat tanpa kata depan yang merusak subjek ("Bagi") maupun pemborosan kata ("sekarang juga", "semua pegawai-pegawai").',
    },
    {
      id: 'q6',
      category: 'TIU',
      subtopic: 'Silogisme & Penalaran Logis',
      question:
        'Semua kandidat QA Engineer yang lulus tahap teknis menguasai penulisan test case. Sebagian kandidat yang menguasai penulisan test case juga mahir membuat skrip Katalon. Kesimpulan yang paling tepat adalah...',
      options: [
        'Semua kandidat QA Engineer yang lulus tahap teknis mahir membuat skrip Katalon',
        'Sebagian kandidat yang mahir membuat skrip Katalon pasti lulus tahap teknis',
        'Semua yang menguasai penulisan test case adalah kandidat QA Engineer',
        'Kandidat QA Engineer yang lulus tahap teknis mungkin ada yang mahir membuat skrip Katalon',
        'Tidak ada kandidat QA Engineer yang tidak mahir membuat skrip Katalon',
      ],
      correctIndex: 3,
      explanation:
        'Premis 1: Lulus Teknis -> Test Case. Premis 2: Sebagian Test Case -> Katalon. Karena irisan "sebagian" belum tentu berada di himpunan Lulus Teknis, kesimpulan pasti yang menyatakan "semua" atau "pasti" salah; hanya kemungkinan yang valid.',
    },
    {
      id: 'q7',
      category: 'TIU',
      subtopic: 'Deret Angka',
      question:
        'Perhatikan pola barisan bilangan berikut: 4, 7, 13, 25, 49, ... Bilangan selanjutnya pada deret tersebut adalah...',
      options: ['73', '85', '97', '98', '101'],
      correctIndex: 2,
      explanation:
        'Selisih antarsuku berturut-turut adalah +3, +6, +12, +24 (dikalikan 2 setiap langkah). Maka selisih berikutnya adalah +48, sehingga 49 + 48 = 97 (atau pola ×2 - 1).',
    },
    {
      id: 'q8',
      category: 'TIU',
      subtopic: 'Perbandingan Kuantitatif',
      question:
        'Sebuah tim berisi 6 penguji QA dapat mengeksekusi seluruh modul regresi dalam waktu 10 hari. Jika tim ingin menyelesaikan modul yang sama dalam waktu 4 hari, berapa banyak penguji tambahan yang dibutuhkan dengan asumsi kecepatan kerja sama?',
      options: ['6 penguji', '8 penguji', '9 penguji', '12 penguji', '15 penguji'],
      correctIndex: 2,
      explanation:
        'Perbandingan berbalik nilai: 6 × 10 = N × 4 → N = 60 / 4 = 15 total penguji. Karena yang ditanyakan adalah penguji TAMBAHAN, maka 15 - 6 = 9 penguji.',
    },
    {
      id: 'q9',
      category: 'TIU',
      subtopic: 'Analogi Verbal',
      question: 'BUG : PENGEMBANG = PENYAKIT : ... (Pilih padanan hubungan yang paling sejajar)',
      options: [
        'Apotek',
        'Dokter',
        'Stetoskop',
        'Pasien',
        'Resep',
      ],
      correctIndex: 1,
      explanation:
        'Bug pada perangkat lunak ditangani/diperbaiki oleh Pengembang, sebagaimana Penyakit pada tubuh ditangani/diobati oleh Dokter.',
    },
    {
      id: 'q10',
      category: 'TIU',
      subtopic: 'Penalaran Analitis',
      question:
        'Lima pelamar kerja (A, B, C, D, E) dijadwalkan wawancara berurutan hari Senin sampai Jumat. B diwawancarai tepat sebelum D. E tidak diwawancarai di hari Senin atau Jumat. C diwawancarai dua hari setelah A. Jika A mendapat jadwal hari Senin, siapakah yang dijadwalkan pada hari Jumat?',
      options: ['A', 'B', 'C', 'D', 'E'],
      correctIndex: 3,
      explanation:
        'A = Senin. C dua hari setelah A → C = Rabu. Sisa hari: Selasa, Kamis, Jumat. B tepat sebelum D hanya muat di pasangan berurutan (Kamis, Jumat). Jadi B = Kamis, D = Jumat, dan E = Selasa (memenuhi syarat bukan Senin/Jumat).',
    },
  ],
};
