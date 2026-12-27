import Dexie from 'dexie';
import { INITIAL_QA_CURRICULUM, STARTER_CPNS_QUIZ } from './seedData';
import { toDateKey } from '../utils/dateUtils';
import { computeStreakStatus } from '../utils/streakUtils';

export const db = new Dexie('FocusHubDB');

db.version(1).stores({
  settings: 'key',
  quizzes: '++id, category, source, createdAt, lastAttemptAt',
  qaTopics: '++id, moduleOrder, moduleName, completed',
  qaLogs: '++id, topicId, type, createdAt',
  jobs: '++id, status, portal, appliedDate, updatedAt',
  pdfBooks: '++id, title, lastReadAt, createdAt',
  pdfNotes: '++id, bookId, page, createdAt',
});

const SCHEMA_V2 = {
  settings: 'key',
  quizzes: '++id, category, source, createdAt, lastAttemptAt',
  quizHistory: '++id, mode, createdAt, totalScore, isPassedPG',
  qaTopics: '++id, moduleOrder, moduleName, completed',
  qaLogs: '++id, topicId, type, createdAt',
  jobs: '++id, status, portal, appliedDate, updatedAt',
  pdfBooks: '++id, title, lastReadAt, createdAt',
  pdfNotes: '++id, bookId, page, createdAt',
};

db.version(2).stores(SCHEMA_V2);

db.version(3)
  .stores({ ...SCHEMA_V2, pdfFiles: 'bookId' })
  .upgrade(async (tx) => {
    const books = tx.table('pdfBooks');
    const files = tx.table('pdfFiles');
    const ids = await books.toCollection().primaryKeys();
    for (const id of ids) {
      const book = await books.get(id);
      if (book?.fileData) {
        await files.put({ bookId: id, data: book.fileData });
        const { fileData, ...meta } = book;
        await books.put(meta);
      }
    }
  });

let initPromise = null;

export async function initializeDatabase() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const existingTargets = await db.settings.get('targets');
    if (!existingTargets) {
      const defaultCpns = new Date();
      defaultCpns.setDate(defaultCpns.getDate() + 45);
      const defaultQa = new Date();
      defaultQa.setDate(defaultQa.getDate() + 21);

      await db.settings.put({
        key: 'targets',
        value: {
          cpnsTitle: 'Target Tes SKD CPNS',
          cpnsDate: toDateKey(defaultCpns),
          qaTitle: 'Target Siap Kerja QA & Katalon',
          qaDate: toDateKey(defaultQa),
          focusAnchor: 'Lolos CPNS & Dapat Kerja QA Engineer. Jangan kalah sama doomscrolling!',
        },
      });
    }

    const existingStreak = await db.settings.get('streak');
    if (!existingStreak) {
      await db.settings.put({
        key: 'streak',
        value: {
          count: 0,
          lastActiveDate: null,
          frozenDates: [],
          totalFocusSessions: 0,
          totalPomodoroMinutes: 0,
        },
      });
    }

    const existingTheme = await db.settings.get('theme');
    if (!existingTheme) {
      await db.settings.put({ key: 'theme', value: 'light' });
    }

    const topicCount = await db.qaTopics.count();
    if (topicCount === 0) {
      await db.qaTopics.bulkAdd(
        INITIAL_QA_CURRICULUM.map((t) => ({
          ...t,
          updatedAt: new Date().toISOString(),
        }))
      );
    }

    const quizCount = await db.quizzes.count();
    if (quizCount === 0) {
      await db.quizzes.add({
        ...STARTER_CPNS_QUIZ,
        createdAt: new Date().toISOString(),
      });
    }
  })();

  return initPromise;
}

export async function addPdfBook(meta, data) {
  return db.transaction('rw', db.pdfBooks, db.pdfFiles, async () => {
    const id = await db.pdfBooks.add(meta);
    await db.pdfFiles.add({ bookId: id, data });
    return id;
  });
}

export async function getPdfFileData(bookId) {
  const rec = await db.pdfFiles.get(bookId);
  return rec?.data ?? null;
}

export async function deletePdfBook(bookId) {
  await db.transaction('rw', db.pdfBooks, db.pdfFiles, db.pdfNotes, async () => {
    await db.pdfNotes.where('bookId').equals(bookId).delete();
    await db.pdfFiles.delete(bookId);
    await db.pdfBooks.delete(bookId);
  });
}

export async function recordStreakActivity({ source = 'focus', minutes = 0 } = {}) {
  const today = toDateKey();

  return db.transaction('rw', db.settings, async () => {
    const [streakRec, logRec] = await Promise.all([
      db.settings.get('streak'),
      db.settings.get('activityLog'),
    ]);

    const current = streakRec?.value || {
      count: 0,
      lastActiveDate: null,
      frozenDates: [],
      totalFocusSessions: 0,
      totalPomodoroMinutes: 0,
    };

    const status = computeStreakStatus(current, today);
    let newCount = current.count || 0;
    const frozenSet = new Set(Array.isArray(current.frozenDates) ? current.frozenDates : []);

    if (status.isActiveToday) {
      newCount = Math.max(1, current.count || 1);
    } else if (status.status === 'pending') {
      newCount = (current.count || 0) + 1;
    } else if (status.status === 'frozen') {
      status.pendingFrozenDates.forEach((d) => frozenSet.add(d));
      newCount = (current.count || 0) + 1;
    } else {
      newCount = 1;
    }

    const nextFrozenDates = [...frozenSet].sort().slice(-365);

    const log = { ...(logRec?.value || {}) };
    const prev = log[today] || { sessions: 0, minutes: 0, quiz: 0, qa: 0, focus: 0 };
    const isQuiz = source === 'quiz' || source === 'tryout';
    const isQa = source === 'qa';
    const isFocus = source === 'focus';

    log[today] = {
      sessions: (prev.sessions || 0) + 1,
      minutes: (prev.minutes || 0) + (Number(minutes) || 0),
      quiz: (prev.quiz || 0) + (isQuiz ? 1 : 0),
      qa: (prev.qa || 0) + (isQa ? 1 : 0),
      focus: (prev.focus || 0) + (isFocus ? 1 : 0),
    };

    const nextStreak = {
      count: newCount,
      lastActiveDate: today,
      frozenDates: nextFrozenDates,
      totalFocusSessions: (current.totalFocusSessions || 0) + (isFocus ? 1 : 0),
      totalPomodoroMinutes: (current.totalPomodoroMinutes || 0) + (isFocus ? Number(minutes) || 0 : 0),
    };

    await db.settings.put({ key: 'activityLog', value: log });
    await db.settings.put({ key: 'streak', value: nextStreak });
    return nextStreak;
  });
}

export async function recordFocusActivity(minutes = 25) {
  return recordStreakActivity({ source: 'focus', minutes });
}

export async function exportAllDataAsJson() {
  const [settings, quizzes, quizHistory, qaTopics, qaLogs, jobs, pdfNotes, pdfBooks] = await Promise.all([
    db.settings.toArray(),
    db.quizzes.toArray(),
    db.quizHistory.toArray(),
    db.qaTopics.toArray(),
    db.qaLogs.toArray(),
    db.jobs.toArray(),
    db.pdfNotes.toArray(),
    db.pdfBooks.toArray(),
  ]);

  // Exclude heavy binary blobs from lightweight JSON backup
  const pdfMetadataOnly = pdfBooks.map(({ fileData, ...rest }) => rest);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'personal-command-center',
      version: 2,
      data: {
        settings,
        quizzes,
        quizHistory,
        qaTopics,
        qaLogs,
        jobs,
        pdfNotes,
        pdfMetadataOnly,
      },
    },
    null,
    2
  );
}

export async function importBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed?.data) throw new Error('Format backup JSON tidak valid.');

  const { settings, quizzes, quizHistory, qaTopics, qaLogs, jobs, pdfNotes } = parsed.data;
  await db.transaction(
    'rw',
    [db.settings, db.quizzes, db.quizHistory, db.qaTopics, db.qaLogs, db.jobs, db.pdfNotes],
    async () => {
      if (Array.isArray(settings) && settings.length > 0) {
        await db.settings.bulkPut(settings);
      }
      if (Array.isArray(quizzes)) {
        await db.quizzes.clear();
        if (quizzes.length > 0) await db.quizzes.bulkPut(quizzes);
      }
      if (Array.isArray(quizHistory)) {
        await db.quizHistory.clear();
        if (quizHistory.length > 0) await db.quizHistory.bulkPut(quizHistory);
      }
      if (Array.isArray(qaTopics) && qaTopics.length > 0) {
        await db.qaTopics.clear();
        await db.qaTopics.bulkPut(qaTopics);
      }
      if (Array.isArray(qaLogs)) {
        await db.qaLogs.clear();
        if (qaLogs.length > 0) await db.qaLogs.bulkPut(qaLogs);
      }
      if (Array.isArray(jobs)) {
        await db.jobs.clear();
        if (jobs.length > 0) await db.jobs.bulkPut(jobs);
      }
      if (Array.isArray(pdfNotes)) {
        await db.pdfNotes.clear();
        if (pdfNotes.length > 0) await db.pdfNotes.bulkPut(pdfNotes);
      }
    }
  );
}