'use strict';
/** Vista del cliente (solo lectura): un vecino ve su deuda en cada tienda donde compra fiado. */
const router = require('express').Router();
const { query } = require('../db');
const F = require('../finance/fechas');
const { noEncontrado, rechazo } = require('../errores');
const { clienteYCuenta, resumenLinea } = require('../services/cuentas');
const corte = require('../services/corte');
const C = require('../services/consultas');
const ventas = require('../services/ventas');

const db = { query };

/** Resuelve el registro de cliente del usuario en una tienda activa (aislamiento estricto por usuario). */
async function miCliente(req) {
  const tid = req.query.tiendaId || req.body?.tiendaId;
  const { rows } = await query(
    `SELECT c.id, c.tienda_id
       FROM cliente c JOIN tienda t ON t.id = c.tienda_id
      WHERE c.usuario_id = $1 AND c.activo AND t.activo
        AND ($2::int IS NULL OR c.tienda_id = $2)
      ORDER BY c.id LIMIT 1`,
    [req.usuario.id, tid ? Number(tid) : null]);
  if (!rows[0]) throw noEncontrado('No tiene una cuenta activa en esa tienda');
  return rows[0];
}

router.get('/tiendas', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT t.id, t.nombre_comercial, t.giro_negocio FROM cliente c JOIN tienda t ON t.id = c.tienda_id
        WHERE c.usuario_id = $1 AND c.activo AND t.activo ORDER BY t.nombre_comercial`, [req.usuario.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/resumen', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const [c, estados, tiendaRes] = await Promise.all([
      clienteYCuenta(db, mc.tienda_id, mc.id),
      C.listarEstadosCuenta(db, mc.tienda_id, mc.id),
      query('SELECT nombre_comercial, giro_negocio, direccion, telefono FROM tienda WHERE id = $1', [mc.tienda_id]),
    ]);
    const resumen = await resumenLinea(db, c, req.query.fecha || F.hoy());
    const ultimo = estados[0] || null;
    const tienda = tiendaRes.rows[0];
    res.json({ cliente: c, tienda: tienda.nombre_comercial, tiendaInfo: tienda, resumen, ultimoEstadoCuenta: ultimo });
  } catch (e) { next(e); }
});

router.get('/estados-cuenta', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarEstadosCuenta(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/estados-cuenta/:id', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const ec = await corte.detalleEstadoCuenta(db, mc.tienda_id, Number(req.params.id));
    if (!ec || ec.cliente_id !== mc.id) throw noEncontrado('Estado de cuenta no encontrado');
    res.json(ec);
  } catch (e) { next(e); }
});
router.get('/compras', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarCompras(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/compras/:id', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const compra = await C.detalleCompra(db, mc.tienda_id, Number(req.params.id), mc.id);
    // No exponer métricas internas de rentabilidad del comercio (VAN/TIR) al cliente.
    const { van_referencial, tir_calculada, ...soloCliente } = compra;
    res.json(soloCliente);
  } catch (e) { next(e); }
});
router.get('/pagos', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.listarPagos(db, mc.tienda_id, mc.id)); } catch (e) { next(e); }
});
router.get('/pagos/:id', async (req, res, next) => {
  try { const mc = await miCliente(req); res.json(await C.detallePago(db, mc.tienda_id, Number(req.params.id), mc.id)); } catch (e) { next(e); }
});

/** Catálogo activo de la tienda para simulación referencial (solo lectura). */
router.get('/productos', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const { rows } = await query(
      `SELECT id, codigo, descripcion, marca, unidad_medida, precio_contado, precio_credito,
              permite_fin_de_mes, permite_cuotas
         FROM producto
        WHERE tienda_id = $1 AND activo
        ORDER BY descripcion`,
      [mc.tienda_id],
    );
    res.json(rows);
  } catch (e) { next(e); }
});

/** Simulador referencial de compra al crédito (solo lectura, no persiste en BD). */
router.post('/simular', async (req, res, next) => {
  try {
    const mc = await miCliente(req);
    const { items, modalidad, nCuotas, fechaHora } = req.body || {};
    if (!['FIN_DE_MES', 'CUOTAS'].includes(modalidad)) {
      throw rechazo('Modalidad inválida', 'modalidad');
    }
    const sim = await ventas.simularVenta(
      db,
      { id: req.usuario.id, tiendaId: mc.tienda_id },
      { clienteId: mc.id, items, modalidad, nCuotas, fechaHora },
    );
    const { van, tir, ...soloCliente } = sim;
    res.json({ ...soloCliente, soloReferencial: true });
  } catch (e) { next(e); }
});

module.exports = router;
