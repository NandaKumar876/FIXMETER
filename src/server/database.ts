import BetterSqlite3 from 'better-sqlite3';
type SQLInputValue = string | number | null;
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { sql } from 'drizzle-orm';

export class Database {
  private connection: BetterSqlite3.Database;
  constructor(path = process.env.DATABASE_URL || './fixmeter.db') {
    this.connection = new BetterSqlite3(path.replace(/^file:/, ''));
    this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL');
    this.transaction(() => {
      this.connection.exec('CREATE TABLE IF NOT EXISTS migration (version INTEGER PRIMARY KEY)');
      if (!this.get('SELECT version FROM migration WHERE version = 1')) {
        this.connection.exec(readFileSync(join(process.cwd(), 'migrations', '001_initial.sql'), 'utf8'));
        this.run('INSERT INTO migration VALUES (1)');
      }
    });
    drizzle(this.connection).run(sql`INSERT OR IGNORE INTO customer VALUES ('merchant', 'Local merchant')`);
  }
  all<T>(query: string, ...args: SQLInputValue[]) {
    return this.connection.prepare(query).all(...args) as T[];
  }
  get<T>(query: string, ...args: SQLInputValue[]) {
    return this.connection.prepare(query).get(...args) as T | undefined;
  }
  run(query: string, ...args: SQLInputValue[]) {
    return this.connection.prepare(query).run(...args);
  }
  transaction<T>(task: () => T) {
    this.connection.exec('BEGIN IMMEDIATE');
    try {
      const result = task();
      this.connection.exec('COMMIT');
      return result;
    } catch (error) {
      this.connection.exec('ROLLBACK');
      throw error;
    }
  }
  close() {
    this.connection.close();
  }
}

let instance: Database | undefined;
export function database() {
  return instance ??= new Database();
}
