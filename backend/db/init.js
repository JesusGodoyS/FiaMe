'use strict';
/**
 * Inicialización para despliegue: si la base está vacía crea el esquema y
 * (si DEMO=true) carga los datos de demostración; si ya tiene datos, no toca nada.
 * Sin DEMO crea solo el administrador del sistema con ADMIN_USER / ADMIN_PASSWORD.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');

(async () => {
  const { rows } = await pool.query("SELECT to_regclass('public.tienda') AS t");
  if (rows[0].t) { console.log('Base de datos ya inicializada.'); await pool.end(); return; }
  if (process.env.DEMO === 'true') {
    const { cargarDemo } = require('./seed');
    await cargarDemo();
    console.log('Esquema y datos de demostración cargados.');
  } else {
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    const user = process.env.ADMIN_USER || 'admin';
    const pass = process.env.ADMIN_PASSWORD || 'Admin2026!';
    await pool.query("INSERT INTO usuario (username, password_hash, rol) VALUES ($1,$2,'ADMIN_SISTEMA')", [user, await bcrypt.hash(pass, 10)]);
    console.log(`Esquema creado. Administrador del sistema: ${user}`);
  }
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
