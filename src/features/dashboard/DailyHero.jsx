import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toDateKey } from '../../utils/dateUtils';
import './dailyHero.css';

// Kutipan tokoh: isi "by". Pengingat buatan sendiri: by = 'Pengingat'.
const QUOTES = [
  // Bawaan kamu
  {
    text: 'Keberhasilan bukan milik orang yang paling pintar, tapi milik mereka yang senantiasa berusaha.',
    mark: 'senantiasa berusaha',
    by: 'B.J. Habibie',
  },
  {
    text: 'Sepuluh soal malam ini lebih berguna daripada rencana seratus soal besok.',
    mark: 'malam ini',
    by: 'Pengingat',
  },
  {
    text: 'Tutup layar yang lain. Selesaikan satu latihan dulu.',
    mark: 'satu latihan',
    by: 'Pengingat',
  },
  {
    text: 'Skor kemarin bukan vonis. Itu daftar yang perlu dilatih.',
    mark: 'perlu dilatih',
    by: 'Pengingat',
  },

  // --- Tokoh Indonesia ---
  {
    text: 'Jangan pernah berhenti belajar, karena hidup tak pernah berhenti mengajarkan.',
    mark: 'berhenti belajar',
    by: 'B.J. Habibie',
  },
  {
    text: 'Banyak hal yang bisa menjatuhkanmu, tapi satu-satunya hal yang benar-benar dapat menjatuhkanmu adalah sikapmu sendiri.',
    mark: 'sikapmu sendiri',
    by: 'R.A. Kartini',
  },
  {
    text: 'Bermimpilah dalam hidup, jangan hidup dalam mimpi.',
    mark: 'Bermimpilah dalam hidup',
    by: 'Andrea Hirata',
  },
  {
    text: 'Jadilah seperti karang di lautan yang tetap kuat meski dihantam ombak besar.',
    mark: 'tetap kuat',
    by: 'Ir. Soekarno',
  },
  {
    text: 'Orang boleh pandai setinggi langit, tapi selama ia tidak menulis, ia akan hilang di dalam masyarakat dan dari sejarah.',
    mark: 'tidak menulis',
    by: 'Pramoedya Ananta Toer',
  },
  {
    text: 'Usaha tidak akan pernah mengkhianati hasil.',
    mark: 'mengkhianati hasil',
    by: 'Dewi Lestari',
  },

  // --- Tokoh Dunia (Fokus Konsistensi & Kerja Keras) ---
  {
    text: 'Disiplin adalah memilih antara apa yang kamu inginkan sekarang dan apa yang paling kamu inginkan.',
    mark: 'paling kamu inginkan',
    by: 'Abraham Lincoln',
  },
  {
    text: 'Kamu tidak naik ke level tujuanmu. Kamu turun ke level sistem yang kamu bangun.',
    mark: 'level sistem',
    by: 'James Clear',
  },
  {
    text: 'Keberhasilan adalah jumlah dari usaha-usaha kecil yang diulang hari demi hari.',
    mark: 'diulang hari demi hari',
    by: 'Robert Collier',
  },
  {
    text: 'Rahasia untuk maju adalah mulai melangkah.',
    mark: 'mulai melangkah',
    by: 'Mark Twain',
  },
  {
    text: 'Lakukan apa yang kamu bisa, dengan apa yang kamu miliki, di mana pun kamu berada.',
    mark: 'apa yang kamu bisa',
    by: 'Theodore Roosevelt',
  },
  {
    text: 'Kita adalah apa yang berulang kali kita lakukan. Keunggulan bukanlah sebuah tindakan, melainkan sebuah kebiasaan.',
    mark: 'sebuah kebiasaan',
    by: 'Aristoteles',
  },
  {
    text: 'Jika kamu menginginkan sesuatu yang belum pernah kamu miliki, kamu harus bersedia melakukan sesuatu yang belum pernah kamu lakukan.',
    mark: 'belum pernah kamu lakukan',
    by: 'Thomas Jefferson',
  },

  // --- Tokoh Dunia (Mental Baja, Gagal, & Melamar Kerja) ---
  {
    text: 'Segalanya selalu terasa mustahil sampai semuanya berhasil diselesaikan.',
    mark: 'berhasil diselesaikan',
    by: 'Nelson Mandela',
  },
  {
    text: 'Saya tidak gagal. Saya hanya menemukan sepuluh ribu cara yang belum berhasil.',
    mark: 'belum berhasil',
    by: 'Thomas A. Edison',
  },
  {
    text: 'Kamu tidak harus hebat untuk memulai, tetapi kamu harus memulai untuk menjadi hebat.',
    mark: 'memulai untuk menjadi hebat',
    by: 'Zig Ziglar',
  },
  {
    text: 'Saya tidak takut pada orang yang berlatih sepuluh ribu tendangan satu kali, tetapi saya takut pada orang yang berlatih satu tendangan sepuluh ribu kali.',
    mark: 'sepuluh ribu kali',
    by: 'Bruce Lee',
  },
  {
    text: 'Masa depan bergantung pada apa yang kamu lakukan hari ini.',
    mark: 'kamu lakukan hari ini',
    by: 'Mahatma Gandhi',
  },
  {
    text: 'Tidak masalah seberapa lambat kamu berjalan, asalkan kamu tidak pernah berhenti.',
    mark: 'tidak pernah berhenti',
    by: 'Konfusius',
  },
  {
    text: 'Keberuntungan adalah pertemuan antara persiapan dan kesempatan.',
    mark: 'persiapan dan kesempatan',
    by: 'Seneca',
  },
  {
    text: 'Orang yang memindahkan gunung memulai dengan mengangkat batu-batu kecil.',
    mark: 'batu-batu kecil',
    by: 'Konfusius',
  },
  {
    text: 'Tindakan adalah kunci dasar dari semua kesuksesan.',
    mark: 'Tindakan adalah kunci dasar',
    by: 'Pablo Picasso',
  },
  {
    text: 'Kegagalan adalah bumbu yang memberi rasa pada kesuksesan.',
    mark: 'rasa pada kesuksesan',
    by: 'Truman Capote',
  },
  {
    text: 'Jangan biarkan apa yang tidak bisa kamu lakukan mengganggu apa yang bisa kamu lakukan.',
    mark: 'apa yang bisa kamu lakukan',
    by: 'John Wooden',
  },
];

const STORE = 'focushub-sobek';
const TEAR_THRESHOLD = 60;
const MAX_PULL = 90;
const FALLBACK_MS = 800;

const SR_ONLY_STYLE = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const GRIP_ACTIVE_STYLE = {
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
};

// Nomor hari lokal, supaya lembar berganti tiap tengah malam (saat halaman dibuka/dirender).
const dayNumber = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
};

const safeIndex = (n, len) => ((n % len) + len) % len;

const readTorn = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved?.date !== toDateKey()) return 0;
    const n = Number(saved.torn);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
};

const Sheet = memo(
  forwardRef(function Sheet(
    {
      quote,
      dayNum,
      onTear,
      drag,
      buttonRef,
      isUnder = false,
      readyToTear = false,
      className,
      onAnimationEnd,
    },
    ref,
  ) {
    const idx = quote.mark ? quote.text.indexOf(quote.mark) : -1;
    const before = idx >= 0 ? quote.text.slice(0, idx) : quote.text;
    const after = idx >= 0 ? quote.text.slice(idx + quote.mark.length) : undefined;

    return (
      <div ref={ref} className={className} onAnimationEnd={onAnimationEnd}>
        <div
          className="tc-grip"
          style={!isUnder ? GRIP_ACTIVE_STYLE : undefined}
          {...(!isUnder ? drag : undefined)}
        >
          <span className="tc-day">
            {readyToTear ? 'Lepas untuk sobek' : `Hari ke-${dayNum}`}
          </span>
        </div>
        <blockquote className="tc-quote">
          “{before}
          {after !== undefined && <mark>{quote.mark}</mark>}
          {after}”
        </blockquote>
        <div className="tc-foot">
          <span>{quote.by}</span>
          {!isUnder && (
            <button ref={buttonRef} type="button" className="tc-tear" onClick={onTear}>
              Sobek
            </button>
          )}
        </div>
      </div>
    );
  }),
);

export default function DailyHero({
  daysLeft,
  dayNum,
  totalDays,
  title,
  dateLabel,
  message,
  anchor,
  onStartQuiz,
  onFocus,
}) {
  const [dayState, setDayState] = useState(() => ({
    key: toDateKey(),
    num: dayNumber(),
  }));
  const [torn, setTorn] = useState(readTorn);
  const [falling, setFalling] = useState(false);
  const [readyToTear, setReadyToTear] = useState(false);

  const dayKeyRef = useRef(dayState.key);
  const tornRef = useRef(torn);
  const fallingRef = useRef(false);
  const isAdvancingRef = useRef(false);
  const readyToTearRef = useRef(false);
  const startYRef = useRef(null);
  const pullRef = useRef(0);
  const fallbackTimerRef = useRef(null);
  const refocusBtnRef = useRef(false);

  const underRef = useRef(null);
  const topSheetRef = useRef(null);
  const tearBtnRef = useRef(null);

  const trimmedAnchor = typeof anchor === 'string' ? anchor.trim() : '';
  const list = useMemo(
    () =>
      trimmedAnchor
        ? [...QUOTES, { text: trimmedAnchor, mark: trimmedAnchor, by: 'Pengingat Anda' }]
        : QUOTES,
    [trimmedAnchor],
  );

  const currentQuote = list[safeIndex(dayState.num + torn, list.length)];
  const nextQuote = list[safeIndex(dayState.num + torn + 1, list.length)];

  // Set inert langsung ke DOM agar bebas warning di React 18.3.1
  useEffect(() => {
    if (underRef.current) {
      underRef.current.inert = true;
    }
  }, []);

  // Buka kunci setelah React merender lembar baru & jaga fokus keyboard tetap di tombol Sobek
  useEffect(() => {
    isAdvancingRef.current = false;
    if (refocusBtnRef.current) {
      refocusBtnRef.current = false;
      tearBtnRef.current?.focus({ preventScroll: true });
    }
  }, [torn]);

  // Bersihkan timer jika komponen di-unmount saat animasi berjalan
  useEffect(
    () => () => {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
    },
    [],
  );

  // Sinkronisasi pergantian hari (tab terbuka semalaman atau kembali dari monitor lain)
  useEffect(() => {
    const syncDay = () => {
      if (document.visibilityState === 'hidden') return;
      const currentKey = toDateKey();
      if (currentKey !== dayKeyRef.current) {
        dayKeyRef.current = currentKey;
        const nextTorn = readTorn();
        tornRef.current = nextTorn;
        setDayState({ key: currentKey, num: dayNumber() });
        setTorn(nextTorn);
      }
    };
    document.addEventListener('visibilitychange', syncDay);
    window.addEventListener('focus', syncDay);
    return () => {
      document.removeEventListener('visibilitychange', syncDay);
      window.removeEventListener('focus', syncDay);
    };
  }, []);

  const resetPull = useCallback(() => {
    startYRef.current = null;
    pullRef.current = 0;
    if (readyToTearRef.current) {
      readyToTearRef.current = false;
      setReadyToTear(false);
    }
    if (topSheetRef.current) {
      topSheetRef.current.style.transform = '';
      topSheetRef.current.classList.remove('is-dragging');
      topSheetRef.current.style.willChange = '';
    }
  }, []);

  const advance = useCallback(() => {
    if (isAdvancingRef.current) return;
    isAdvancingRef.current = true;

    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    const next = tornRef.current + 1;
    tornRef.current = next;
    try {
      localStorage.setItem(STORE, JSON.stringify({ date: toDateKey(), torn: next }));
    } catch {
      // penyimpanan tidak tersedia: lembar tetap berganti
    }

    fallingRef.current = false;
    readyToTearRef.current = false;
    pullRef.current = 0;
    startYRef.current = null;

    setFalling(false);
    setReadyToTear(false);
    setTorn(next);
  }, []);

  const tear = useCallback(
    (fromKeyboard = false) => {
      if (fallingRef.current || isAdvancingRef.current) return;
      refocusBtnRef.current = fromKeyboard;

      // Bersihkan inline transform hasil drag agar animasi .tc-fall dimulai bersih dari CSS
      startYRef.current = null;
      pullRef.current = 0;
      if (readyToTearRef.current) {
        readyToTearRef.current = false;
        setReadyToTear(false);
      }
      if (topSheetRef.current) {
        topSheetRef.current.style.transform = '';
        topSheetRef.current.classList.remove('is-dragging');
        topSheetRef.current.style.willChange = '';
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        advance();
        return;
      }

      fallingRef.current = true;
      setFalling(true);
      // Fallback jika animasi CSS gagal termuat agar tombol tidak macet
      fallbackTimerRef.current = setTimeout(advance, FALLBACK_MS);
    },
    [advance],
  );

  const handleTearClick = useCallback(
    (e) => {
      // e.detail === 0 menandakan klik berasal dari keyboard (Enter / Space)
      tear(e?.detail === 0);
    },
    [tear],
  );

  const handleAnimationEnd = useCallback(
    (e) => {
      if (fallingRef.current && e.target === e.currentTarget) {
        advance();
      }
    },
    [advance],
  );

  const drag = useMemo(
    () => ({
      onPointerDown: (e) => {
        if (fallingRef.current) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            // Abaikan jika browser menolak pointer capture
        }
        startYRef.current = e.clientY;
        if (topSheetRef.current) {
            topSheetRef.current.style.willChange = 'transform';
            topSheetRef.current.classList.add('is-dragging');
        }
      },

      onPointerMove: (e) => {
        if (startYRef.current === null || fallingRef.current) return;
        const nextPull = Math.max(0, Math.min(MAX_PULL, e.clientY - startYRef.current));
        pullRef.current = nextPull;
        if (topSheetRef.current) {
          topSheetRef.current.style.transform = `translateY(${nextPull / 3}px) rotate(${nextPull / 20}deg)`;
        }
        const shouldReady = nextPull > TEAR_THRESHOLD;
        if (shouldReady !== readyToTearRef.current) {
          readyToTearRef.current = shouldReady;
          setReadyToTear(shouldReady);
        }
      },
      onPointerUp: () => {
        if (startYRef.current === null) return;
        const shouldTear = pullRef.current > TEAR_THRESHOLD;
        startYRef.current = null;
        pullRef.current = 0;
        if (shouldTear) {
          tear(false);
        } else {
          resetPull();
        }
      },
      onPointerCancel: resetPull,
      onLostPointerCapture: () => {
        if (startYRef.current !== null) resetPull();
      },
    }),
    [resetPull, tear],
  );

  // Satu tepi kertas untuk tiap 10 hari tersisa (1 sampai 8).
  const edges = Math.max(1, Math.min(8, Math.ceil((Number(daysLeft) || 0) / 10)));

  return (
    <section className="hero-band">
      <div className="daun-container dh-grid">
        <div className="dh-left">
          <h1 className="countdown-line">
            <span className="t-28">Tersisa</span>
            <span className="t-200 countdown-num">{daysLeft}</span>
            <span className="t-48">hari</span>
          </h1>
          <p className="t-17 tabular">
            {title}, {dateLabel}. Hari ke-{dayNum} dari {totalDays}.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-lime" onClick={onStartQuiz}>
              Mulai latihan 10 soal
            </button>
            <button type="button" className="btn btn-outline-light" onClick={onFocus}>
              Mode fokus 25 menit
            </button>
          </div>
          <p className="t-14">{message}</p>
        </div>

        <div className="tc">
          <span style={SR_ONLY_STYLE} aria-live="polite" aria-atomic="true">
            {torn > 0 ? `“${currentQuote.text}” — ${currentQuote.by}` : ''}
          </span>

          <div className="tc-stack">
            <div ref={underRef} className="tc-sheet tc-under" aria-hidden="true">
              <Sheet quote={nextQuote} dayNum={dayNum} isUnder />
            </div>
            <Sheet
              ref={topSheetRef}
              key={torn}
              className={`tc-sheet tc-top ${falling ? 'tc-fall' : ''}`}
              quote={currentQuote}
              dayNum={dayNum}
              onTear={handleTearClick}
              drag={drag}
              buttonRef={tearBtnRef}
              readyToTear={readyToTear}
              onAnimationEnd={handleAnimationEnd}
            />
          </div>

          {Array.from({ length: edges }, (_, i) => (
            <i key={i} className="tc-edge" style={{ marginInline: (i + 1) * 3 }} />
          ))}
        </div>
      </div>
    </section>
  );
}