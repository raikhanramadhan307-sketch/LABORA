// Menjalankan database/schema.sql ke DATABASE_URL (alternatif pgAdmin Query Tool)
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8'));
  await c.end();
  console.log('Skema & data uji berhasil dibuat.');
})().catch((e) => { console.error('Gagal:', e.message); process.exit(1); });
