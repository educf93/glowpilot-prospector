// SQLite que trae Node 24 de serie: sin dependencias nativas que compilar en Windows.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// DB_PATH lo pone la app de escritorio (carpeta de datos del usuario); en desarrollo, apps/api/data/.
const ruta = process.env.DB_PATH ?? fileURLToPath(new URL('../data/prospector.db', import.meta.url));
mkdirSync(dirname(ruta), { recursive: true });
export const db = new DatabaseSync(ruta);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS lugares (
    place_id TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS contactos (
    place_id TEXT PRIMARY KEY, etapa TEXT NOT NULL, actualizado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS actividades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT NOT NULL, tipo TEXT NOT NULL, canal TEXT, detalle TEXT,
    message_id TEXT, fecha TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS act_msg ON actividades(message_id);
  CREATE TABLE IF NOT EXISTS gastos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, fecha TEXT NOT NULL, usd REAL NOT NULL, concepto TEXT NOT NULL
  );
`);

export const ahora = () => new Date().toISOString();

export function gastoDelMes(fecha = new Date()) {
  const mes = fecha.toISOString().slice(0, 7);
  const r = db.prepare(`SELECT COALESCE(SUM(usd), 0) AS total FROM gastos WHERE substr(fecha, 1, 7) = ?`).get(mes) as { total: number };
  return Math.round(r.total * 1000) / 1000;
}

export const apuntarGasto = (usd: number, concepto: string) =>
  db.prepare(`INSERT INTO gastos (fecha, usd, concepto) VALUES (?, ?, ?)`).run(ahora(), usd, concepto);
