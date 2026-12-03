'use strict';
const { Pool, types } = require('pg');
const config = require('./config');

// NUMERIC se mantiene como texto (sin pérdida de precisión); DATE/TIMESTAMP como texto sin zona horaria.
types.setTypeParser(1700, (v) => v);
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => v.replace(' ', 'T').slice(0, 16));

const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});
pool.on('error', (err) => {
  console.error('Error inesperado en conexión inactiva de PostgreSQL:', err.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

/** Ejecuta fn dentro de una transacción (INICIAR / CONFIRMAR / REVERTIR). */
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn(client);
    await client.query('COMMIT');
    return r;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, tx };
