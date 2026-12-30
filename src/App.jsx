import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, initializeDatabase } from './db/database';
import AppShell from './components/layout/AppShell';
import SettingsModal from './components/layout/SettingsModal';
import DashboardView from './features/dashboard/DashboardView';
import FocusModeOverlay from './features/focus-mode/FocusModeOverlay';
import ErrorBoundary from './components/ui/ErrorBoundary';

const loadCpnsQuiz = () => import('./features/cpns-quiz/CpnsQuizView');
const loadQaRoadmap = () => import('./features/qa-roadmap/QaRoadmapView');
const loadJobTracker = () => import('./features/job-tracker/JobTrackerView');
const loadPdfLibrary = () => import('./features/pdf-library/PdfLibraryView');

const CpnsQuizView = lazy(loadCpnsQuiz);
const QaRoadmapView = lazy(loadQaRoadmap);
const JobTrackerView = lazy(loadJobTracker);
const PdfLibraryView = lazy(loadPdfLibrary);

function TabFallback() {
  return <div className="py-14 t-14 muted">Memuat halaman...</div>;
}

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [focusOpen, setFocusOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inExamDistractionFree, setInExamDistractionFree] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('focushub-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Cross-module navigation intents
  const [quizQuickLaunch, setQuizQuickLaunch] = useState(null);
  const [requestedBookId, setRequestedBookId] = useState(null);
  const [readTargetPages, setReadTargetPages] = useState(0);
  const [jobQuickAddTs, setJobQuickAddTs] = useState(0);

  useEffect(() => {
    initializeDatabase().then(() => setDbReady(true));
  }, []);

  useEffect(() => {
    if (!dbReady) return undefined;
    const preload = () => {
      [loadCpnsQuiz, loadQaRoadmap, loadJobTracker, loadPdfLibrary].forEach((load) =>
        load().catch(() => {})
      );
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preload, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 1500);
    return () => clearTimeout(id);
  }, [dbReady]);

  const targetsRecord = useLiveQuery(() => db.settings.get('targets'), []);
  const streakRecord = useLiveQuery(() => db.settings.get('streak'), []);
  const activityLogRecord = useLiveQuery(() => db.settings.get('activityLog'), []);
  const customApiRecord = useLiveQuery(() => db.settings.get('geminiApiKey'), []);
  const quizzes = useLiveQuery(
    () => db.quizzes.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const quizHistory = useLiveQuery(
    () => db.quizHistory.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const qaTopics = useLiveQuery(() => db.qaTopics.toArray(), [], []);
  const qaLogs = useLiveQuery(() => db.qaLogs.toArray(), [], []);
  const jobs = useLiveQuery(
    () => db.jobs.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const pdfBooks = useLiveQuery(() => db.pdfBooks.toArray(), [], []);
  const pdfNotes = useLiveQuery(() => db.pdfNotes.toArray(), [], []);

  // Sync .dark class on <html> and localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('focushub-theme', theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(async () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    await db.settings.put({ key: 'theme', value: nextTheme });
  }, [theme]);

  const targets = targetsRecord?.value;
  const streak = streakRecord?.value;
  const activityLog = activityLogRecord?.value || {};
  const customApiKey = customApiRecord?.value || '';
  const envApiKey = import.meta.env.VITE_GEMINI_API_KEY;
  const effectiveApiKey =
    customApiKey ||
    (envApiKey && envApiKey !== 'your_gemini_api_key_here' ? envApiKey : '');

  const handleOpenBook = useCallback((bookId, targetPages = 0) => {
    setReadTargetPages(targetPages);
    setRequestedBookId(bookId);
    setActiveTab('library');
  }, []);

  const handleRedirectQuiz5 = useCallback(() => {
    setFocusOpen(false);
    setActiveTab('cpns');
    setQuizQuickLaunch({ type: 'quick5', ts: Date.now() });
  }, []);

  const handleRedirectRead5 = useCallback(() => {
    setFocusOpen(false);
    const latestBook = [...pdfBooks].sort(
      (a, b) => new Date(b.lastReadAt || b.createdAt) - new Date(a.lastReadAt || a.createdAt)
    )[0];
    if (latestBook) {
      handleOpenBook(latestBook.id, 5);
    } else {
      setReadTargetPages(5);
      setActiveTab('library');
    }
  }, [pdfBooks, handleOpenBook]);

  const handleQuickAddJob = useCallback(() => {
    setActiveTab('jobs');
    setJobQuickAddTs(Date.now());
  }, []);

  if (!dbReady) {
    return (
      <div className="min-h-screen bg-ground flex items-center justify-center text-grey text-sm">
        Menyiapkan FocusHub...
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setReadTargetPages(0);
          setActiveTab(tab);
        }}
        onTriggerFocus={() => setFocusOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        streak={streak}
        distractionFree={inExamDistractionFree}
      >
        <ErrorBoundary resetKey={activeTab}>
          <Suspense fallback={<TabFallback />}>
            {activeTab === 'dashboard' && (
              <DashboardView
                targets={targets}
                streak={streak}
                activityLog={activityLog}
                qaTopics={qaTopics}
                qaLogs={qaLogs}
                jobs={jobs}
                quizzes={quizzes}
                quizHistory={quizHistory}
                pdfBooks={pdfBooks}
                pdfNotes={pdfNotes}
                onNavigate={setActiveTab}
                onStartDailyQuiz={() => {
                  setActiveTab('cpns');
                  setQuizQuickLaunch({ type: 'daily10', ts: Date.now() });
                }}
                onTriggerFocus={() => setFocusOpen(true)}
                onQuickAddJob={handleQuickAddJob}
                onOpenBook={(bookId) => handleOpenBook(bookId, 0)}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {activeTab === 'cpns' && (
              <CpnsQuizView
                quizzes={quizzes}
                quizHistory={quizHistory}
                apiKey={effectiveApiKey}
                quickLaunchRequest={quizQuickLaunch}
                onClearQuickLaunch={() => setQuizQuickLaunch(null)}
                onExamStateChange={setInExamDistractionFree}
                onOpenSettings={() => setSettingsOpen(true)}
                theme={theme}
                onToggleTheme={handleToggleTheme}
              />
            )}

            {activeTab === 'qa' && (
              <QaRoadmapView
                qaTopics={qaTopics}
                qaLogs={qaLogs}
                onTriggerFocus={() => setFocusOpen(true)}
              />
            )}

            {activeTab === 'jobs' && (
              <JobTrackerView
                jobs={jobs}
                quickAddTrigger={jobQuickAddTs}
                onClearQuickAdd={() => setJobQuickAddTs(0)}
              />
            )}

            {activeTab === 'library' && (
              <PdfLibraryView
                pdfBooks={pdfBooks}
                pdfNotes={pdfNotes}
                requestedBookId={requestedBookId}
                onClearRequestedBook={() => setRequestedBookId(null)}
                readTargetPages={readTargetPages}
                apiKey={effectiveApiKey}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenQuestionBank={() => setActiveTab('cpns')}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </AppShell>

      <FocusModeOverlay
        open={focusOpen}
        onClose={() => setFocusOpen(false)}
        targets={targets}
        streak={streak}
        hasPdfBook={pdfBooks.length > 0}
        onRedirectQuiz5={handleRedirectQuiz5}
        onRedirectRead5={handleRedirectRead5}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        targets={targets}
        customApiKey={customApiKey}
        quizHistory={quizHistory}
      />
    </>
  );
}