'use strict';
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { autenticar } = require('../middleware/auth');
const { registrar } = require('../auditoria');

const PERFIL_A_ROL = { COMERCIANTE: 'ADMIN_NEGOCIO', CLIENTE: 'CLIENTE', ADMIN_SISTEMA: 'ADMIN_SISTEMA' };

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
