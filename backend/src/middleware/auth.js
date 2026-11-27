'use strict';
/** Autenticación con JWT y control de acceso basado en roles (RBAC). */
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');

async function autenticar(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Debe iniciar sesión' });
  try {
    const p = jwt.verify(token, config.jwtSecret);
    const { rows } = await query(
      `SELECT u.id, u.username, u.rol, u.tienda_id, u.activo, t.activo AS tienda_activa
         FROM usuario u LEFT JOIN tienda t ON t.id = u.tienda_id WHERE u.id = $1`, [p.sub]);
    const u = rows[0];
    if (!u || !u.activo) return res.status(401).json({ error: 'Usuario inactivo' });
    if (u.rol === 'ADMIN_NEGOCIO' && !u.tienda_activa) return res.status(401).json({ error: 'La tienda fue dada de baja' });
    req.usuario = { id: u.id, username: u.username, rol: u.rol, tiendaId: u.tienda_id };
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Sesión expirada o inválida' });
  }
}

/** Permite el acceso solo a los roles indicados. */
const requiereRol = (...roles) => (req, res, next) => {
  if (!req.usuario || !roles.includes(req.usuario.rol)) {
    return res.status(403).json({ error: 'No tiene permiso para esta operación' });
  }
  return next();
};

module.exports = { autenticar, requiereRol };
