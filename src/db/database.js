import Dexie from 'dexie';
import { INITIAL_QA_CURRICULUM, STARTER_CPNS_QUIZ } from './seedData';
import { toDateKey } from '../utils/dateUtils';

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
          cpnsDate: defaultCpns.toISOString().split('T')[0],
          qaTitle: 'Target Siap Kerja QA & Katalon',
          qaDate: defaultQa.toISOString().split('T')[0],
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

export async function recordFocusActivity(minutes = 25) {
  const today = toDateKey();
  const record = await db.settings.get('streak');
  const current = record?.value || {
    count: 0,
    lastActiveDate: null,
    totalFocusSessions: 0,
    totalPomodoroMinutes: 0,
  };

  let newCount = current.count;
  if (current.lastActiveDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toDateKey(yesterday);
    newCount = current.lastActiveDate === yesterdayStr ? current.count + 1 : 1;
  }

  const logRecord = await db.settings.get('activityLog');
  const log = { ...(logRecord?.value || {}) };
  const dayKey = toDateKey();
  const prev = log[dayKey] || { sessions: 0, minutes: 0 };
  log[dayKey] = { sessions: prev.sessions + 1, minutes: prev.minutes + minutes };
  await db.settings.put({ key: 'activityLog', value: log });

  await db.settings.put({
    key: 'streak',
    value: {
      count: newCount,
      lastActiveDate: today,
      totalFocusSessions: (current.totalFocusSessions || 0) + 1,
      totalPomodoroMinutes: (current.totalPomodoroMinutes || 0) + minutes,
    },
  });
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

  const { settings, quizzes, qaTopics, qaLogs, jobs, pdfNotes } = parsed.data;
  await db.transaction(
    'rw',
    [db.settings, db.quizzes, db.qaTopics, db.qaLogs, db.jobs, db.pdfNotes],
    async () => {
      if (Array.isArray(settings) && settings.length > 0) {
        await db.settings.bulkPut(settings);
      }
      if (Array.isArray(quizzes) && quizzes.length > 0) {
        await db.quizzes.clear();
        await db.quizzes.bulkAdd(quizzes);
      }
      if (Array.isArray(qaTopics) && qaTopics.length > 0) {
        await db.qaTopics.clear();
        await db.qaTopics.bulkAdd(qaTopics);
      }
      if (Array.isArray(qaLogs)) {
        await db.qaLogs.clear();
        if (qaLogs.length > 0) await db.qaLogs.bulkAdd(qaLogs);
      }
      if (Array.isArray(jobs)) {
        await db.jobs.clear();
        if (jobs.length > 0) await db.jobs.bulkAdd(jobs);
      }
      if (Array.isArray(pdfNotes)) {
        await db.pdfNotes.clear();
        if (pdfNotes.length > 0) await db.pdfNotes.bulkAdd(pdfNotes);
      }
    }
  );
}
