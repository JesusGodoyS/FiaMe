'use strict';
/** Administrador del negocio: alta / baja de clientes y sus condiciones de crédito. */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const config = require('../config');
const { query, tx } = require('../db');
const V = require('../validar');
const F = require('../finance/fechas');
const M = require('../finance/motor');
const { conflicto, noEncontrado, rechazo } = require('../errores');
const { registrar } = require('../auditoria');
const { clienteYCuenta, resumenLinea } = require('../services/cuentas');

function datosCliente(b) {
  const c = {
    dni: V.patron(b.dni, 'dni', 'El DNI', /^\d{8}$/, 'El DNI debe tener 8 dígitos'),
    nombres: V.texto(b.nombres, 'nombres', 'Los nombres', { min: 2, max: 80 }),
    apellidos: V.texto(b.apellidos, 'apellidos', 'Los apellidos', { min: 2, max: 80 }),
    direccion: V.texto(b.direccion, 'direccion', 'La dirección', { max: 200, requerido: false }),
    telefono: V.patron(b.telefono, 'telefono', 'El celular', /^9\d{8}$/, 'El celular debe tener 9 dígitos y empezar con 9', false),
    correo: V.patron(b.correo, 'correo', 'El correo', /^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Correo no válido', false),
    consentimiento: b.consentimientoDatos === true,
    moneda: V.uno(b.moneda, 'moneda', 'La moneda', ['PEN', 'USD']),
    limiteCredito: V.monto(b.limiteCredito, 'limiteCredito', 'El límite de crédito'),
    maxMeses: V.entero(b.maxMeses, 'maxMeses', 'El máximo de meses', 1, 36),
    tipoTasa: V.uno(b.tipoTasa, 'tipoTasa', 'El tipo de tasa', ['NOMINAL', 'EFECTIVA']),
    tasaInteres: V.tasaPorcentaje(b.tasaInteres, 'tasaInteres', 'La tasa compensatoria'),
    tipoTasaMora: V.uno(b.tipoTasaMora, 'tipoTasaMora', 'El tipo de tasa moratoria', ['NOMINAL', 'EFECTIVA']),
    tasaMora: V.tasaPorcentaje(b.tasaMora, 'tasaMora', 'La tasa moratoria'),
    diaCorte: V.entero(b.diaCorte, 'diaCorte', 'El día de corte', 1, 28),
    horaCorte: V.patron(b.horaCorte || '23:59', 'horaCorte', 'La hora de corte', /^([01]\d|2[0-3]):[0-5]\d$/, 'La hora de corte debe tener formato HH:mm'),
    diaPago: V.entero(b.diaPago, 'diaPago', 'El día de pago', 1, 28),
    estadoCuenta: V.uno(b.estadoCuenta || 'ACTIVA', 'estadoCuenta', 'El estado de la cuenta', ['ACTIVA', 'BLOQUEADA']),
  };
  // Si la tasa es nominal la capitalización es obligatoria (por defecto diaria = 1 día).
  c.capDias = c.tipoTasa === 'NOMINAL' ? V.entero(b.capDias || 1, 'capDias', 'La capitalización', 1, 360) : null;
  c.capDiasMora = c.tipoTasaMora === 'NOMINAL' ? V.entero(b.capDiasMora || 1, 'capDiasMora', 'La capitalización moratoria', 1, 360) : null;
  // Validación del tope máximo BCRP parametrizable (Art. 1243 C.C.).
  const teaComp = M.convertirTasas(c.tipoTasa, c.tasaInteres, M.BASE_ANIO, c.capDias).TEA;
  const teaMora = M.convertirTasas(c.tipoTasaMora, c.tasaMora, M.BASE_ANIO, c.capDiasMora).TEA;
  V.validarTopeBcrp(teaComp, 'tasaInteres', 'La tasa compensatoria', config.topeTeaCompensatoria);
  V.validarTopeBcrp(teaMora, 'tasaMora', 'La tasa moratoria', config.topeTeaMoratoria);
  if (!c.consentimiento) throw rechazo('Debe registrar el consentimiento del cliente para el tratamiento de sus datos (Ley 29733)', 'consentimientoDatos');
  if (c.diaCorte === c.diaPago) throw rechazo('El día de pago debe ser distinto del día de corte', 'diaPago');
  return c;
}

router.get('/', async (req, res, next) => {
  try {
    const q = `%${(req.query.q || '').trim()}%`;
    const fecha = req.query.fecha || F.hoy();
    const { rows } = await query(
      `SELECT c.*, cc.id AS cuenta_id, cc.moneda, cc.limite_credito, cc.max_meses, cc.tipo_tasa, cc.tasa_interes, cc.cap_dias,
              cc.tipo_tasa_mora, cc.tasa_mora, cc.cap_dias_mora, cc.dia_corte, to_char(cc.hora_corte,'HH24:MI') AS hora_corte,
              cc.dia_pago, cc.estado AS estado_cuenta,
              COALESCE((SELECT SUM(q.amortizacion) FROM cronograma_cuotas q JOIN compra cp ON cp.id = q.compra_id
                         WHERE cp.cuenta_credito_id = cc.id AND q.estado = 'PENDIENTE'), 0) AS _usado,
              EXISTS(SELECT 1 FROM cronograma_cuotas q JOIN compra cp ON cp.id = q.compra_id
                      WHERE cp.cuenta_credito_id = cc.id AND q.estado = 'PENDIENTE' AND q.fecha_vencimiento < $3) AS _en_mora
         FROM cliente c JOIN cuenta_credito cc ON cc.cliente_id = c.id
        WHERE c.tienda_id = $1 AND (c.dni ILIKE $2 OR (c.nombres || ' ' || c.apellidos) ILIKE $2)
        ORDER BY c.activo DESC, c.apellidos, c.nombres`, [req.usuario.tiendaId, q, fecha]);
    const out = rows.map(({ _usado, _en_mora, ...c }) => {
      const usado = M.r2(_usado);
      const enMora = Boolean(_en_mora);
      const tasas = M.convertirTasas(c.tipo_tasa, c.tasa_interes, M.BASE_ANIO, c.cap_dias);
      const tasasMora = M.convertirTasas(c.tipo_tasa_mora, c.tasa_mora, M.BASE_ANIO, c.cap_dias_mora);
      return {
        ...c,
        resumen: {
          limite: M.r2(c.limite_credito).toFixed(2),
          utilizado: usado.toFixed(2),
          disponible: M.r2(M.D(c.limite_credito).minus(usado)).toFixed(2),
          enMora,
          situacion: !c.activo ? 'DE_BAJA' : c.estado_cuenta === 'BLOQUEADA' ? 'BLOQUEADA' : enMora ? 'EN_MORA' : 'AL_DIA',
          tea: tasas.TEA.toFixed(7),
          tem: tasas.TEM.toFixed(7),
          ted: tasas.TED.toFixed(7),
          teaMora: tasasMora.TEA.toFixed(7),
        },
      };
    });
    const filtro = req.query.situacion || 'TODAS';
    res.json(filtro === 'TODAS' ? out : out.filter((c) => c.resumen.situacion === filtro));
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const c = await clienteYCuenta({ query }, req.usuario.tiendaId, req.params.id);
    const u = c.usuario_id ? (await query('SELECT username FROM usuario WHERE id = $1', [c.usuario_id])).rows[0] : null;
    res.json({ ...c, usuario: u?.username || null, resumen: await resumenLinea({ query }, c, req.query.fecha || F.hoy()) });
  } catch (e) { next(e); }
});

/** Crea o vincula el usuario de solo lectura del cliente (un vecino = un usuario para varias tiendas). */
async function usuarioCliente(db, tiendaId, c, username, password) {
  if (!username) return null;
  const user = V.usuario(username, 'usuarioCliente');
  const ex = (await db.query('SELECT * FROM usuario WHERE lower(username) = lower($1)', [user])).rows[0];
  if (ex) {
    const mismo = await db.query('SELECT 1 FROM cliente WHERE usuario_id = $1 AND dni = $2', [ex.id, c.dni]);
    if (ex.rol !== 'CLIENTE' || !mismo.rows[0]) throw conflicto('Ese usuario ya está en uso', 'usuarioCliente');
    return ex.id;
  }
  const pass = V.password(password, 'passwordCliente');
  const { rows } = await db.query("INSERT INTO usuario (username, password_hash, rol) VALUES ($1,$2,'CLIENTE') RETURNING id",
    [user, await bcrypt.hash(pass, config.bcryptRounds)]);
  return rows[0].id;
}

async function guardar(req, id) {
  const c = datosCliente(req.body);
  const t = req.usuario.tiendaId;
  return tx(async (db) => {
    const dup = await db.query('SELECT 1 FROM cliente WHERE tienda_id = $1 AND dni = $2 AND id <> $3', [t, c.dni, id || 0]);
    if (dup.rows[0]) throw conflicto('Ya existe un cliente con ese DNI en su tienda', 'dni');
    let clienteId = id;
    const general = [c.dni, c.nombres, c.apellidos, c.direccion, c.telefono, c.correo, c.consentimiento];
    if (id) {
      const r = await db.query(
        `UPDATE cliente SET dni=$1, nombres=$2, apellidos=$3, direccion=$4, telefono=$5, correo=$6, consentimiento_datos=$7
          WHERE id = $8 AND tienda_id = $9 RETURNING id, usuario_id`, [...general, id, t]);
      if (!r.rows[0]) throw noEncontrado('Cliente no encontrado');
      if (!r.rows[0].usuario_id && req.body.usuarioCliente) {
        const uid = await usuarioCliente(db, t, c, req.body.usuarioCliente, req.body.passwordCliente);
        await db.query('UPDATE cliente SET usuario_id = $1 WHERE id = $2', [uid, id]);
      } else if (r.rows[0].usuario_id && req.body.passwordCliente) {
        await db.query('UPDATE usuario SET password_hash = $1 WHERE id = $2',
          [await bcrypt.hash(V.password(req.body.passwordCliente, 'passwordCliente'), config.bcryptRounds), r.rows[0].usuario_id]);
      }
    } else {
      const uid = await usuarioCliente(db, t, c, req.body.usuarioCliente, req.body.passwordCliente);
      const r = await db.query(
        `INSERT INTO cliente (dni, nombres, apellidos, direccion, telefono, correo, consentimiento_datos, tienda_id, usuario_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [...general, t, uid]);
      clienteId = r.rows[0].id;
    }
    const cond = [c.moneda, c.limiteCredito, c.maxMeses, c.tipoTasa, c.tasaInteres, c.capDias, c.tipoTasaMora, c.tasaMora,
      c.capDiasMora, c.diaCorte, c.horaCorte, c.diaPago, c.estadoCuenta];
    if (id) {
      // Los cambios de condiciones solo rigen para compras futuras: cada compra ya guardó su tasa pactada.
      await db.query(
        `UPDATE cuenta_credito SET moneda=$1, limite_credito=$2, max_meses=$3, tipo_tasa=$4, tasa_interes=$5, cap_dias=$6,
           tipo_tasa_mora=$7, tasa_mora=$8, cap_dias_mora=$9, dia_corte=$10, hora_corte=$11, dia_pago=$12, estado=$13,
           fecha_actualizacion = now() WHERE cliente_id = $14`, [...cond, clienteId]);
    } else {
      await db.query(
        `INSERT INTO cuenta_credito (moneda, limite_credito, max_meses, tipo_tasa, tasa_interes, cap_dias, tipo_tasa_mora,
           tasa_mora, cap_dias_mora, dia_corte, hora_corte, dia_pago, estado, cliente_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`, [...cond, clienteId]);
    }
    await registrar(db, req.usuario, id ? 'EDITAR_CLIENTE' : 'ALTA_CLIENTE', 'cliente', clienteId, { dni: c.dni, tasa: c.tasaInteres, tipoTasa: c.tipoTasa });
    return clienteYCuenta(db, t, clienteId);
  });
}

router.post('/', async (req, res, next) => { try { res.status(201).json(await guardar(req, null)); } catch (e) { next(e); } });
router.put('/:id', async (req, res, next) => { try { res.json(await guardar(req, Number(req.params.id))); } catch (e) { next(e); } });

router.post('/:id/baja', async (req, res, next) => {
  try {
    const motivo = V.texto(req.body?.motivo, 'motivo', 'El motivo', { min: 5, max: 200 });
    const r = await tx(async (db) => {
      const c = await clienteYCuenta(db, req.usuario.tiendaId, req.params.id, { bloquear: true });
      const deuda = await db.query(
        `SELECT COUNT(*)::int AS n FROM cronograma_cuotas q JOIN compra cp ON cp.id = q.compra_id
          WHERE cp.cuenta_credito_id = $1 AND q.estado = 'PENDIENTE'`, [c.cuenta_id]);
      if (deuda.rows[0].n > 0) throw rechazo('No se puede dar de baja a un cliente con deuda pendiente');
      await db.query('UPDATE cliente SET activo = FALSE WHERE id = $1', [c.id]);
      await registrar(db, req.usuario, 'BAJA_CLIENTE', 'cliente', c.id, { motivo });
      return { ok: true };
    });
    res.json(r);
  } catch (e) { next(e); }
});

router.post('/:id/reactivar', async (req, res, next) => {
  try {
    const r = await tx(async (db) => {
      const c = await clienteYCuenta(db, req.usuario.tiendaId, req.params.id);
      await db.query('UPDATE cliente SET activo = TRUE WHERE id = $1', [c.id]);
      await registrar(db, req.usuario, 'REACTIVAR_CLIENTE', 'cliente', c.id, {});
      return { ok: true };
    });
    res.json(r);
  } catch (e) { next(e); }
});

module.exports = router;
