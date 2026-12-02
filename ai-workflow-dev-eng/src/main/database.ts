import sqlite3 from "sqlite3";
import path from "node:path";
import fs from "node:fs";
import { app } from "electron";

sqlite3.verbose();

export class Database {
  private db: sqlite3.Database;

  constructor() {
    const dir = path.join(app.getPath("userData"), "LocalAI");
    fs.mkdirSync(dir, { recursive: true });
    this.db = new sqlite3.Database(path.join(dir, "localai.sqlite"));
    this.db.serialize(() => {
      this.db.run(`CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        model TEXT NOT NULL,
        provider TEXT NOT NULL,
        system_prompt TEXT NOT NULL DEFAULT '',
        temperature REAL NOT NULL DEFAULT 0.7,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        messages TEXT NOT NULL DEFAULT '[]'
      )`);
      this.db.run(`CREATE TABLE IF NOT EXISTS knowledge_chunks (
        id TEXT PRIMARY KEY,
        document_name TEXT NOT NULL,
        document_path TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        embedding TEXT NOT NULL
      )`);
    });
  }

  all(sql: string, params: unknown[] = []): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
    });
  }

  run(sql: string, params: unknown[] = []): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, (error) => error ? reject(error) : resolve());
    });
  }

  close() {
    this.db.close();
  }
}
