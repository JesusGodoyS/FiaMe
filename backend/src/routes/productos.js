'use strict';
/** Administrador del negocio: alta / baja de productos y servicios (sin stock ni impuestos). */
const router = require('express').Router();
const { query, tx } = require('../db');
const V = require('../validar');
const { conflicto, noEncontrado, rechazo } = require('../errores');
const { registrar } = require('../auditoria');

const UNIDADES = ['UND', 'KG', 'LT', 'PAQ', 'CAJA', 'SERVICIO'];

function datosProducto(b) {
  const p = {
    codigo: V.patron(b.codigo, 'codigo', 'El código', /^[A-Za-z0-9-]{1,20}$/, 'El código admite hasta 20 letras, números o guiones'),
    descripcion: V.texto(b.descripcion, 'descripcion', 'La descripción', { min: 3, max: 120 }),
    marca: V.texto(b.marca, 'marca', 'La marca', { max: 60, requerido: false }),
    unidadMedida: V.uno(b.unidadMedida, 'unidadMedida', 'La unidad de medida', UNIDADES),
    proveedor: V.texto(b.proveedor, 'proveedor', 'El proveedor', { max: 100, requerido: false }),
    imagenUrl: V.texto(b.imagenUrl, 'imagenUrl', 'La imagen', { max: 255, requerido: false }),
    precioContado: V.monto(b.precioContado, 'precioContado', 'El precio contado', { estricto: true }),
    precioCredito: V.monto(b.precioCredito, 'precioCredito', 'El precio lista (crédito)', { estricto: true }),
    permiteFinDeMes: Boolean(b.permiteFinDeMes),
    permiteCuotas: Boolean(b.permiteCuotas),
  };
  if (Number(p.precioCredito) < Number(p.precioContado)) throw rechazo('El precio lista (crédito) debe ser mayor o igual al precio contado', 'precioCredito');
  if (!p.permiteFinDeMes && !p.permiteCuotas) throw rechazo('Marque al menos una modalidad de venta', 'permiteFinDeMes');
  return p;
}

router.get('/', async (req, res, next) => {
  try {
    const q = `%${(req.query.q || '').trim()}%`;
    const estado = req.query.estado || 'ACTIVOS';
    const modalidad = req.query.modalidad || 'TODAS';
    const { rows } = await query(
      `SELECT * FROM producto WHERE tienda_id = $1
          AND (codigo ILIKE $2 OR descripcion ILIKE $2 OR COALESCE(marca,'') ILIKE $2)
          AND ($3 = 'TODOS' OR ($3 = 'ACTIVOS' AND activo) OR ($3 = 'BAJA' AND NOT activo))
          AND ($4 = 'TODAS' OR ($4 = 'FIN_DE_MES' AND permite_fin_de_mes) OR ($4 = 'CUOTAS' AND permite_cuotas))
        ORDER BY descripcion`, [req.usuario.tiendaId, q, estado, modalidad]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM producto WHERE id = $1 AND tienda_id = $2', [req.params.id, req.usuario.tiendaId]);
    if (!rows[0]) throw noEncontrado('Producto no encontrado');
    res.json(rows[0]);
  } catch (e) { next(e); }
});

async function guardar(req, id) {
  const p = datosProducto(req.body);
  return tx(async (db) => {
    const dup = await db.query('SELECT 1 FROM producto WHERE tienda_id = $1 AND codigo = $2 AND id <> $3', [req.usuario.tiendaId, p.codigo, id || 0]);
    if (dup.rows[0]) throw conflicto('Ya existe un producto con ese código en su tienda', 'codigo');
    const vals = [p.codigo, p.descripcion, p.marca, p.unidadMedida, p.proveedor, p.imagenUrl, p.precioContado, p.precioCredito, p.permiteFinDeMes, p.permiteCuotas];
    let rows;
    if (id) {
      ({ rows } = await db.query(
        `UPDATE producto SET codigo=$1, descripcion=$2, marca=$3, unidad_medida=$4, proveedor=$5, imagen_url=$6,
           precio_contado=$7, precio_credito=$8, permite_fin_de_mes=$9, permite_cuotas=$10
         WHERE id = $11 AND tienda_id = $12 RETURNING *`, [...vals, id, req.usuario.tiendaId]));
      if (!rows[0]) throw noEncontrado('Producto no encontrado');
    } else {
      ({ rows } = await db.query(
        `INSERT INTO producto (codigo, descripcion, marca, unidad_medida, proveedor, imagen_url, precio_contado,
           precio_credito, permite_fin_de_mes, permite_cuotas, tienda_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [...vals, req.usuario.tiendaId]));
    }
    await registrar(db, req.usuario, id ? 'EDITAR_PRODUCTO' : 'ALTA_PRODUCTO', 'producto', rows[0].id, { codigo: p.codigo });
    return rows[0];
  });
}

router.post('/', async (req, res, next) => { try { res.status(201).json(await guardar(req, null)); } catch (e) { next(e); } });
router.put('/:id', async (req, res, next) => { try { res.json(await guardar(req, Number(req.params.id))); } catch (e) { next(e); } });

for (const [accion, activo] of [['baja', false], ['reactivar', true]]) {
  router.post(`/:id/${accion}`, async (req, res, next) => {
    try {
      const r = await tx(async (db) => {
        const { rows } = await db.query('UPDATE producto SET activo = $1 WHERE id = $2 AND tienda_id = $3 RETURNING *', [activo, req.params.id, req.usuario.tiendaId]);
        if (!rows[0]) throw noEncontrado('Producto no encontrado');
        await registrar(db, req.usuario, activo ? 'REACTIVAR_PRODUCTO' : 'BAJA_PRODUCTO', 'producto', rows[0].id, { motivo: req.body?.motivo || null });
        return rows[0];
      });
      res.json(r);
    } catch (e) { next(e); }
  });
}

module.exports = router;
