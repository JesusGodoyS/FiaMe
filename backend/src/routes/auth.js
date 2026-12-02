'use strict';
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query, tx } = require('../db');
const V = require('../validar');
const { conflicto, rechazo } = require('../errores');
const { autenticar } = require('../middleware/auth');
const { registrar } = require('../auditoria');

const PERFIL_A_ROL = { COMERCIANTE: 'ADMIN_NEGOCIO', CLIENTE: 'CLIENTE', ADMIN_SISTEMA: 'ADMIN_SISTEMA' };

// Inscripción pública de un nuevo usuario comerciante (login y password) con su comercio.
router.post('/registro', async (req, res, next) => {
  try {
    const b = req.body || {};
    const t = {
      ruc: V.patron(b.ruc, 'ruc', 'El RUC', /^(10|15|17|20)\d{9}$/, 'El RUC debe tener 11 dígitos y empezar con 10, 15, 17 o 20'),
      razonSocial: V.texto(b.razonSocial, 'razonSocial', 'La razón social', { max: 150 }),
      nombreComercial: V.texto(b.nombreComercial, 'nombreComercial', 'El nombre comercial', { max: 100 }),
      giroNegocio: V.texto(b.giroNegocio, 'giroNegocio', 'El giro del negocio', { max: 60 }),
      direccion: V.texto(b.direccion, 'direccion', 'La dirección', { max: 200 }),
      telefono: V.patron(b.telefono, 'telefono', 'El teléfono', /^9\d{8}$|^0\d{6,8}$/, 'El teléfono debe ser un celular de 9 dígitos o un fijo con código', false),
      correo: V.patron(b.correo, 'correo', 'El correo', /^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Correo no válido', false),
    };
    const username = V.usuario(b.username, 'username');
    const password = V.password(b.password, 'password');
    if (b.confirmarPassword !== undefined && b.confirmarPassword !== password) {
      throw rechazo('Las contraseñas no coinciden', 'confirmarPassword');
    }
    const r = await tx(async (db) => {
      if ((await db.query('SELECT 1 FROM tienda WHERE ruc = $1', [t.ruc])).rows[0]) {
        throw conflicto('Ya existe una tienda registrada con ese RUC', 'ruc');
      }
      if ((await db.query('SELECT 1 FROM usuario WHERE lower(username) = lower($1)', [username])).rows[0]) {
        throw conflicto('Ese usuario ya está en uso en la plataforma', 'username');
      }
      const tr = await db.query(
        `INSERT INTO tienda (ruc, razon_social, nombre_comercial, giro_negocio, direccion, telefono, correo)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [t.ruc, t.razonSocial, t.nombreComercial, t.giroNegocio, t.direccion, t.telefono, t.correo],
      );
      const tienda = tr.rows[0];
      const ur = await db.query(
        "INSERT INTO usuario (tienda_id, username, password_hash, rol) VALUES ($1,$2,$3,'ADMIN_NEGOCIO') RETURNING id, username, rol, tienda_id",
        [tienda.id, username, await bcrypt.hash(password, config.bcryptRounds)],
      );
      const u = ur.rows[0];
      await registrar(db, { id: u.id, tiendaId: tienda.id }, 'REGISTRO_USUARIO', 'tienda', tienda.id, { username: u.username, ruc: t.ruc });
      return {
        ok: true,
        usuario: { id: u.id, username: u.username, rol: u.rol, tiendaId: tienda.id, tienda: tienda.nombre_comercial },
        tienda,
      };
    });
    return res.status(201).json(r);
  } catch (e) { return next(e); }
});

// Inicio de sesión con usuario y contraseña (Bcrypt) y perfil de acceso.
router.post('/login', async (req, res, next) => {
  try {
    const { username, password, perfil } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Ingrese usuario y contraseña' });
    const { rows } = await query(
      `SELECT u.*, t.activo AS tienda_activa, t.nombre_comercial
         FROM usuario u LEFT JOIN tienda t ON t.id = u.tienda_id WHERE lower(u.username) = lower($1)`, [username.trim()]);
    const u = rows[0];
    const ok = u && u.activo && (await bcrypt.compare(password, u.password_hash));
    if (!ok) return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    if (perfil && PERFIL_A_ROL[perfil] && PERFIL_A_ROL[perfil] !== u.rol) {
      return res.status(403).json({ error: 'Este usuario no corresponde al perfil de acceso seleccionado' });
    }
    if (u.rol === 'ADMIN_NEGOCIO' && !u.tienda_activa) return res.status(403).json({ error: 'La tienda fue dada de baja por el administrador del sistema' });
    const token = jwt.sign({ sub: u.id, rol: u.rol }, config.jwtSecret, { expiresIn: config.jwtExpira });
    await registrar({ query }, { id: u.id, tiendaId: u.tienda_id }, 'INICIAR_SESION', 'usuario', u.id, {});
    return res.json({ token, usuario: { id: u.id, username: u.username, rol: u.rol, tiendaId: u.tienda_id, tienda: u.nombre_comercial || null } });
  } catch (e) { return next(e); }
});

router.get('/me', autenticar, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT nombre_comercial, giro_negocio FROM tienda WHERE id = $1', [req.usuario.tiendaId]);
    res.json({ ...req.usuario, tienda: rows[0]?.nombre_comercial || null, giro: rows[0]?.giro_negocio || null });
  } catch (e) { next(e); }
});

router.post('/cambiar-password', autenticar, async (req, res, next) => {
  try {
    const { actual, nueva } = req.body || {};
    const { rows } = await query('SELECT password_hash FROM usuario WHERE id = $1', [req.usuario.id]);
    if (!(await bcrypt.compare(actual || '', rows[0].password_hash))) return res.status(400).json({ error: 'La contraseña actual no es correcta', campo: 'actual' });
    if (!nueva || nueva.length < 8) return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres', campo: 'nueva' });
    await query('UPDATE usuario SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(nueva, config.bcryptRounds), req.usuario.id]);
    await registrar({ query }, req.usuario, 'CAMBIAR_PASSWORD', 'usuario', req.usuario.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
