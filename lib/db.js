import pg from 'pg';

pg.types.setTypeParser(1082, (v) => v); // DATE tetap string YYYY-MM-DD

const g = globalThis;
export const pool =
  g.__limmsPool ||
  (g.__limmsPool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: '-c timezone=Asia/Makassar', // WITA
    max: 10,
  }));

export const query = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
