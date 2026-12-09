import * as SQLite from 'expo-sqlite';

export type User = {
  id: number;
  name: string;
  login: string;
  last_login: string | null;
};

export type AuthResult =
  | { ok: true; user: User; isNew: boolean }
  | { ok: false; reason: 'name_mismatch' };

// Відкриваємо БД і створюємо таблицю users при першому зверненні
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const getDb = () => {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('app.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          login TEXT NOT NULL UNIQUE,
          last_login TEXT
        );
      `);
      return db;
    })();
  }
  return dbPromise;
};

// Авторизація: якщо логін є в БД, перевіряємо ім'я; якщо немає, реєструємо нового користувача
export async function authorize(name: string, login: string): Promise<AuthResult> {
  const db = await getDb();
  const nowIso = new Date().toISOString();

  const existing = await db.getFirstAsync<User>('SELECT * FROM users WHERE login = ?', [login]);

  if (existing) {
    if (existing.name.toLowerCase() !== name.toLowerCase()) {
      return { ok: false, reason: 'name_mismatch' };
    }
    await db.runAsync('UPDATE users SET last_login = ? WHERE id = ?', [nowIso, existing.id]);
    return { ok: true, user: { ...existing, last_login: nowIso }, isNew: false };
  }

  const res = await db.runAsync(
    'INSERT INTO users (name, login, last_login) VALUES (?, ?, ?)',
    [name, login, nowIso]
  );
  return {
    ok: true,
    user: { id: res.lastInsertRowId, name, login, last_login: nowIso },
    isNew: true,
  };
}

// Усі користувачі з БД (для показу на екрані)
export async function getAllUsers(): Promise<User[]> {
  const db = await getDb();
  return db.getAllAsync<User>('SELECT * FROM users ORDER BY id DESC');
}