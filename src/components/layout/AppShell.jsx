import React, { useEffect, useMemo } from 'react';
import { Moon, Sun, Settings } from 'lucide-react';
import { toDateKey } from '../../utils/dateUtils';
import { computeStreakStatus } from '../../utils/streakUtils';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Beranda' },
  { id: 'cpns', label: 'Kuis CPNS' },
  { id: 'qa', label: 'Roadmap QA' },
  { id: 'jobs', label: 'Lamaran' },
  { id: 'library', label: 'Perpustakaan' },
];

export default function AppShell({
  activeTab,
  onSelectTab,
  onTriggerFocus,
  onOpenSettings,
  theme,
  onToggleTheme,
  streak,
  distractionFree = false,
  children,
}) {
  // Global shortcut: Ctrl+Shift+F / Cmd+Shift+F for Mode Fokus
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onTriggerFocus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onTriggerFocus]);

  const streakStatus = useMemo(
    () => computeStreakStatus(streak, toDateKey()),
    [streak]
  );

  const streakTitle =
    streakStatus.status === 'frozen'
      ? `Streak dibekukan (${streakStatus.freezeUsed}/3 hari · sisa ${streakStatus.freezeRemaining})`
      : streakStatus.status === 'broken'
      ? 'Streak sempat terputus — selesaikan 1 aktivitas hari ini untuk mulai lagi'
      : `Kuota freeze: ${streakStatus.freezeRemaining}/3 hari berturut-turut`;

  /*
   * PENTING: posisi `children` di pohon React HARUS sama di semua mode.
   * Chrome (header/nav) hanya disembunyikan secara kondisional,
   * sedangkan <main> + children selalu berada di slot yang sama agar
   * CpnsQuizView tidak ter-reset saat masuk mode ujian CAT.
   */
  const showChrome = !distractionFree;

  let mainClass = '';
  if (showChrome && activeTab !== 'dashboard') {
    mainClass = 'daun-container py-8 pb-20';
  }

  return (
    <div
      className={`min-h-screen bg-ground text-ink ${showChrome ? 'pb-16 md:pb-0' : ''}`}
    >
      {showChrome && (
        <header className="topbar daun-container">
          <div className="topbar-left">
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="wordmark bg-transparent border-none p-0"
            >
              FocusHub
            </button>

            <nav className="nav-tabs hidden md:flex" aria-label="Navigasi utama">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`nav-tab ${activeTab === item.id ? 'active' : ''}`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              onClick={onTriggerFocus}
              className="btn btn-outline-ink btn-sm"
              title="Mode fokus (Ctrl+Shift+F)"
            >
              Mode fokus
            </button>

            <span className="hidden sm:inline t-14 tabular" title={streakTitle}>
              Streak {streakStatus.count} hari
              {streakStatus.status === 'frozen' ? ' (Freeze)' : ''}
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              className="icon-btn"
              aria-label="Ganti tema"
              title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="icon-btn"
              aria-label="Pengaturan"
              title="Pengaturan & Backup"
            >
              <Settings className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>
      )}

      {/* Slot children: selalu <main> di posisi yang sama */}
      <main className={mainClass}>{children}</main>

      {showChrome && (
        <nav
          aria-label="Navigasi mobile"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-hairline bg-ground/95 backdrop-blur-md grid grid-cols-5 h-14"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`text-[11px] font-semibold flex items-center justify-center border-t-2 ${
                  isActive ? 'border-ink text-ink' : 'border-transparent text-grey'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}