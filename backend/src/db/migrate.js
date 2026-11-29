import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
const here = path.dirname(fileURLToPath(import.meta.url));
try {
  const sql = await fs.readFile(path.join(here, '../../../database/migrations/001_initial.sql'), 'utf8');
  await pool.query(sql);
  console.log('Migración aplicada.');
} finally { await pool.end(); }
