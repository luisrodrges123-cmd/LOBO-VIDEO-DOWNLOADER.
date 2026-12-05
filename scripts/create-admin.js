import bcrypt from 'bcryptjs';
import { pool } from '../backend/src/db/pool.js';
import { env } from '../backend/src/config/env.js';
if (!env.INITIAL_ADMIN_EMAIL || !env.INITIAL_ADMIN_PASSWORD) throw new Error('Configura INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD.');
try {
 const username = env.INITIAL_ADMIN_USERNAME || env.INITIAL_ADMIN_EMAIL.split('@')[0].replace(/[^a-zA-Z0-9_]/g,'_').slice(0,24).padEnd(3,'x');
 const hash = await bcrypt.hash(env.INITIAL_ADMIN_PASSWORD,12);
 const client = await pool.connect();
 try { await client.query('BEGIN');
  const r = await client.query('INSERT INTO users(username,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET username=EXCLUDED.username,password_hash=EXCLUDED.password_hash,status=\'active\' RETURNING id',[username,env.INITIAL_ADMIN_EMAIL,hash]);
  await client.query("INSERT INTO user_roles(user_id,role) VALUES($1,'admin'),($1,'superadmin') ON CONFLICT DO NOTHING",[r.rows[0].id]); await client.query('COMMIT'); console.log('Superadministrador preparado.');
 } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
} finally { await pool.end(); }
