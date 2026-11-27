'use strict';
/** Administrador del sistema: alta / baja de tiendas y de su administrador del negocio. */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const config = require('../config');
const { query, tx } = require('../db');
const V = require('../validar');
const { conflicto, noEncontrado } = require('../errores');
const { registrar } = require('../auditoria');

function datosTienda(b) {
  return {
    ruc: V.patron(b.ruc, 'ruc', 'El RUC', /^(10|15|17|20)\d{9}$/, 'El RUC debe tener 11 dígitos y empezar con 10, 15, 17 o 20'),
    razonSocial: V.texto(b.razonSocial, 'razonSocial', 'La razón social', { max: 150 }),
    nombreComercial: V.texto(b.nombreComercial, 'nombreComercial', 'El nombre comercial', { max: 100 }),
    giroNegocio: V.texto(b.giroNegocio, 'giroNegocio', 'El giro del negocio', { max: 60 }),
    direccion: V.texto(b.direccion, 'direccion', 'La dirección', { max: 200 }),
    telefono: V.patron(b.telefono, 'telefono', 'El teléfono', /^9\d{8}$|^0\d{6,8}$/, 'El teléfono debe ser un celular de 9 dígitos o un fijo con código', false),
    correo: V.patron(b.correo, 'correo', 'El correo', /^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Correo no válido', false),
  };
}

router.get('/tiendas', async (req, res, next) => {
  try {
    const q = `%${(req.query.q || '').trim()}%`;
    const estado = req.query.estado || 'TODAS';
    const { rows } = await query(
      `SELECT t.*, (SELECT username FROM usuario u WHERE u.tienda_id = t.id AND u.rol = 'ADMIN_NEGOCIO' ORDER BY id LIMIT 1) AS usuario_admin,
              (SELECT COUNT(*)::int FROM cliente c WHERE c.tienda_id = t.id AND c.activo) AS clientes
         FROM tienda t
        WHERE (t.ruc ILIKE $1 OR t.nombre_comercial ILIKE $1 OR t.giro_negocio ILIKE $1)
          AND ($2 = 'TODAS' OR ($2 = 'ACTIVAS' AND t.activo) OR ($2 = 'BAJA' AND NOT t.activo))
        ORDER BY t.activo DESC, t.nombre_comercial`, [q, estado]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/tiendas/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT t.*, (SELECT username FROM usuario u WHERE u.tienda_id = t.id AND u.rol = 'ADMIN_NEGOCIO' ORDER BY id LIMIT 1) AS usuario_admin
         FROM tienda t WHERE t.id = $1`, [req.params.id]);
    if (!rows[0]) throw noEncontrado('Tienda no encontrada');
    res.json(rows[0]);
  } catch (e) { next(e); }
});

router.post('/tiendas', async (req, res, next) => {
  try {
    const t = datosTienda(req.body);
    const username = V.usuario(req.body.usuarioAdmin, 'usuarioAdmin');
    const password = V.password(req.body.passwordTemporal, 'passwordTemporal');
    const r = await tx(async (db) => {
      if ((await db.query('SELECT 1 FROM tienda WHERE ruc = $1', [t.ruc])).rows[0]) throw conflicto('Ya existe una tienda con ese RUC', 'ruc');
      if ((await db.query('SELECT 1 FROM usuario WHERE lower(username) = lower($1)', [username])).rows[0]) throw conflicto('Ese usuario ya existe en la plataforma', 'usuarioAdmin');
      const { rows } = await db.query(
        `INSERT INTO tienda (ruc, razon_social, nombre_comercial, giro_negocio, direccion, telefono, correo)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [t.ruc, t.razonSocial, t.nombreComercial, t.giroNegocio, t.direccion, t.telefono, t.correo]);
      const tienda = rows[0];
      await db.query("INSERT INTO usuario (tienda_id, username, password_hash, rol) VALUES ($1,$2,$3,'ADMIN_NEGOCIO')",
        [tienda.id, username, await bcrypt.hash(password, config.bcryptRounds)]);
      await registrar(db, req.usuario, 'ALTA_TIENDA', 'tienda', tienda.id, { tiendaId: tienda.id, ruc: t.ruc });
      return tienda;
    });
    res.status(201).json(r);
  } catch (e) { next(e); }
});

router.put('/tiendas/:id', async (req, res, next) => {
  try {
    const t = datosTienda(req.body);
    const r = await tx(async (db) => {
      const dup = await db.query('SELECT 1 FROM tienda WHERE ruc = $1 AND id <> $2', [t.ruc, req.params.id]);
      if (dup.rows[0]) throw conflicto('Ya existe una tienda con ese RUC', 'ruc');
      const { rows } = await db.query(
        `UPDATE tienda SET ruc=$1, razon_social=$2, nombre_comercial=$3, giro_negocio=$4, direccion=$5, telefono=$6, correo=$7
          WHERE id = $8 RETURNING *`,
        [t.ruc, t.razonSocial, t.nombreComercial, t.giroNegocio, t.direccion, t.telefono, t.correo, req.params.id]);
      if (!rows[0]) throw noEncontrado('Tienda no encontrada');
      if (req.body.passwordTemporal) {
        await db.query("UPDATE usuario SET password_hash = $1 WHERE tienda_id = $2 AND rol = 'ADMIN_NEGOCIO'",
          [await bcrypt.hash(V.password(req.body.passwordTemporal, 'passwordTemporal'), config.bcryptRounds), req.params.id]);
      }
      await registrar(db, req.usuario, 'EDITAR_TIENDA', 'tienda', rows[0].id, { tiendaId: rows[0].id });
      return rows[0];
    });
    res.json(r);
  } catch (e) { next(e); }
});

router.post('/tiendas/:id/baja', async (req, res, next) => {
  try {
    const motivo = V.texto(req.body.motivo, 'motivo', 'El motivo', { min: 5, max: 200 });
    const r = await tx(async (db) => {
      const { rows } = await db.query('UPDATE tienda SET activo = FALSE, fecha_baja = now(), motivo_baja = $1 WHERE id = $2 RETURNING *', [motivo, req.params.id]);
      if (!rows[0]) throw noEncontrado('Tienda no encontrada');
      await registrar(db, req.usuario, 'BAJA_TIENDA', 'tienda', rows[0].id, { tiendaId: rows[0].id, motivo });
      return rows[0];
    });
    res.json(r);
  } catch (e) { next(e); }
});

router.post('/tiendas/:id/reactivar', async (req, res, next) => {
  try {
    const r = await tx(async (db) => {
      const { rows } = await db.query('UPDATE tienda SET activo = TRUE, fecha_baja = NULL, motivo_baja = NULL WHERE id = $1 RETURNING *', [req.params.id]);
      if (!rows[0]) throw noEncontrado('Tienda no encontrada');
      await registrar(db, req.usuario, 'REACTIVAR_TIENDA', 'tienda', rows[0].id, { tiendaId: rows[0].id });
      return rows[0];
    });
    res.json(r);
  } catch (e) { next(e); }
});

router.get('/auditoria', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT a.*, u.username, t.nombre_comercial FROM auditoria a
         LEFT JOIN usuario u ON u.id = a.usuario_id LEFT JOIN tienda t ON t.id = a.tienda_id
        ORDER BY a.id DESC LIMIT 200`);
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;
