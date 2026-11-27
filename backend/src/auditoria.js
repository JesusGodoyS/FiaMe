'use strict';
/** Registro de todas las operaciones realizadas (exigido en la Sección 9 del enunciado). */
async function registrar(db, usuario, accion, entidad, entidadId, detalle = {}) {
  await db.query(
    'INSERT INTO auditoria (usuario_id, tienda_id, accion, entidad, entidad_id, detalle) VALUES ($1,$2,$3,$4,$5,$6)',
    [usuario?.id || null, usuario?.tiendaId || detalle.tiendaId || null, accion, entidad, entidadId || null, JSON.stringify(detalle)],
  );
}
module.exports = { registrar };
