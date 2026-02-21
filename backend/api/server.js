const fs = require('fs');
const path = require('path');

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const INIT_DB = (process.env.INIT_DB || '').toLowerCase() === 'true' || process.env.INIT_DB === '1';

if(!DATABASE_URL){
  console.error('ERROR: falta DATABASE_URL en variables de entorno.');
  process.exit(1);
}
if(!ADMIN_PIN){
  console.error('ERROR: falta ADMIN_PIN en variables de entorno.');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 5 });

async function initDbIfNeeded(){
  if(!INIT_DB) return;
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const client = await pool.connect();
  try{
    await client.query(sql);
    console.log('DB inicializada (schema.sql).');
  } finally {
    client.release();
  }
}

function nowIso(){
  return new Date().toISOString();
}

function bad(res, code, msg){
  return res.status(code).json({ ok:false, error: msg });
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', async (req, res) => {
  try{
    const r = await pool.query('SELECT 1 AS ok');
    res.json({ ok:true, ts: nowIso(), db: r.rows[0].ok === 1 });
  } catch (e){
    res.status(500).json({ ok:false, ts: nowIso(), error:'db_error' });
  }
});

// POST /sync
app.post('/sync', async (req, res) => {
  const body = req.body || {};
  if(body.admin_pin !== ADMIN_PIN){
    return bad(res, 401, 'admin_pin_invalid');
  }
  const election_id = String(body.election_id || '').trim();
  const mesa_id = String(body.mesa_id || '').trim();
  const dispositivo_id = String(body.dispositivo_id || '').trim();
  const sent_at = body.sent_at ? new Date(body.sent_at) : new Date();
  const votes = Array.isArray(body.votes) ? body.votes : [];

  if(!election_id || !mesa_id || !dispositivo_id){
    return bad(res, 400, 'missing_fields');
  }

  let inserted = 0;
  let duplicates = 0;
  let invalid = 0;
  const results = [];

  const client = await pool.connect();
  try{
    await client.query('BEGIN');

    for(const v of votes){
      const vote_uuid = String(v.vote_uuid || '').trim();
      const codigo = String(v.codigo || '').trim();
      const curso = v.curso ? String(v.curso).trim() : null;
      const personero_id = String(v.personero_id || '').trim();
      const contralor_id = String(v.contralor_id || '').trim();
      const ts = v.timestamp ? new Date(v.timestamp) : new Date();

      if(!vote_uuid || !codigo || !personero_id || !contralor_id || Number.isNaN(ts.getTime())){
        invalid += 1;
        results.push({ vote_uuid: vote_uuid || null, status: 'invalid' });
        continue;
      }

      // Insert with ON CONFLICT DO NOTHING (dedupe by unique indexes)
      const ins = await client.query(
        `INSERT INTO votes (election_id, mesa_id, dispositivo_id, vote_uuid, codigo, curso, personero_id, contralor_id, ts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [election_id, mesa_id, dispositivo_id, vote_uuid, codigo, curso, personero_id, contralor_id, ts]
      );

      if(ins.rowCount === 1){
        inserted += 1;
        results.push({ vote_uuid, status: 'inserted' });
        continue;
      }

      // If not inserted, detect reason
      const byUuid = await client.query(
        'SELECT 1 FROM votes WHERE vote_uuid = $1 LIMIT 1',
        [vote_uuid]
      );
      if(byUuid.rowCount === 1){
        duplicates += 1;
        results.push({ vote_uuid, status: 'duplicate_vote_uuid' });
        continue;
      }

      const byCodigo = await client.query(
        'SELECT 1 FROM votes WHERE election_id = $1 AND codigo = $2 LIMIT 1',
        [election_id, codigo]
      );
      if(byCodigo.rowCount === 1){
        duplicates += 1;
        results.push({ vote_uuid, status: 'duplicate_codigo' });
        continue;
      }

      duplicates += 1;
      results.push({ vote_uuid, status: 'duplicate_unknown' });
    }

    await client.query(
      `INSERT INTO sync_logs (election_id, mesa_id, dispositivo_id, sent_at, received, inserted, duplicates, invalid)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [election_id, mesa_id, dispositivo_id, sent_at, votes.length, inserted, duplicates, invalid]
    );

    await client.query('COMMIT');

    res.json({
      ok: true,
      election_id,
      mesa_id,
      dispositivo_id,
      received: votes.length,
      inserted,
      duplicates,
      invalid,
      results
    });
  } catch (e){
    await client.query('ROLLBACK');
    console.error('SYNC ERROR', e);
    res.status(500).json({ ok:false, error:'sync_error' });
  } finally {
    client.release();
  }
});

// GET /status?election_id=2026
app.get('/status', async (req, res) => {
  const election_id = String(req.query.election_id || '').trim();
  if(!election_id) return bad(res, 400, 'missing_election_id');
  try{
    const mesa = await pool.query(
      `SELECT mesa_id, COUNT(*)::int AS total
       FROM votes WHERE election_id = $1
       GROUP BY mesa_id ORDER BY mesa_id`,
      [election_id]
    );
    const personeria = await pool.query(
      `SELECT personero_id, COUNT(*)::int AS total
       FROM votes WHERE election_id = $1
       GROUP BY personero_id ORDER BY personero_id`,
      [election_id]
    );
    const contraloria = await pool.query(
      `SELECT contralor_id, COUNT(*)::int AS total
       FROM votes WHERE election_id = $1
       GROUP BY contralor_id ORDER BY contralor_id`,
      [election_id]
    );
    const total = await pool.query(
      `SELECT COUNT(*)::int AS total FROM votes WHERE election_id = $1`,
      [election_id]
    );

    res.json({
      ok: true,
      election_id,
      total: total.rows[0].total,
      por_mesa: mesa.rows,
      personeria: personeria.rows,
      contraloria: contraloria.rows
    });
  } catch (e){
    console.error('STATUS ERROR', e);
    res.status(500).json({ ok:false, error:'status_error' });
  }
});

initDbIfNeeded().then(() => {
  app.listen(PORT, () => console.log(`API escuchando en http://0.0.0.0:${PORT}`));
}).catch((e) => {
  console.error('INIT ERROR', e);
  process.exit(1);
});
