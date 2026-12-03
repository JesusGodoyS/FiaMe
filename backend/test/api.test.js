'use strict';
/**
 * Pruebas de integración de la API contra PostgreSQL real (base fiame_test):
 * reglas de negocio del enunciado, RBAC y aislamiento multi-tienda.
 */
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://fiame:fiame@localhost:5432/fiame_test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db');
const { cargarDemo } = require('../db/seed');

const api = request(app);
let demo;
const tokens = {};
const login = async (u, p, perfil) => api.post('/api/auth/login').send({ username: u, password: p, perfil });
const as = (who) => (req) => req.set('Authorization', `Bearer ${tokens[who]}`);

test.before(async () => {
  demo = await cargarDemo();
  for (const [k, u, p] of [['admin', 'admin', 'Admin2026!'], ['rosa', 'rosa.bodega', 'Rosa2026!'], ['pan', 'panaderia.sm', 'Pan2026!'], ['carlos', 'carlos.ruiz', 'Cliente2026!'], ['juan', 'juan.perez', 'Cliente2026!']]) {
    tokens[k] = (await login(u, p)).body.token;
  }
});
test.after(async () => { await pool.end(); });

test('Login: contraseñas con bcrypt, perfil de acceso y tienda dada de baja', async () => {
  const hash = (await pool.query("SELECT password_hash FROM usuario WHERE username = 'rosa.bodega'")).rows[0].password_hash;
  assert.match(hash, /^\$2[aby]\$/);
  assert.equal((await login('rosa.bodega', 'incorrecta')).status, 401);
  assert.equal((await login('rosa.bodega', 'Rosa2026!', 'CLIENTE')).status, 403);
  assert.equal((await login('botica.salud', 'Botica2026!')).status, 403);
});

test('RBAC: cada perfil solo accede a sus funciones', async () => {
  assert.equal((await as('rosa')(api.get('/api/admin/tiendas'))).status, 403);
  assert.equal((await as('carlos')(api.get('/api/clientes'))).status, 403);
  assert.equal((await as('admin')(api.post('/api/ventas').send({}))).status, 403);
  assert.equal((await api.get('/api/clientes')).status, 401);
});

test('Multi-tienda: una tienda no ve ni opera clientes de otra', async () => {
  const lista = (await as('pan')(api.get('/api/clientes'))).body;
  assert.equal(lista.length, 1);
  assert.equal((await as('pan')(api.get(`/api/clientes/${demo.juan.id}`))).status, 404);
  const r = await as('pan')(api.post('/api/ventas').send({ clienteId: demo.juan.id, modalidad: 'FIN_DE_MES', items: [{ productoId: demo.P['ARR-001'], cantidad: 1 }] }));
  assert.equal(r.status, 404);
  // el mismo DNI puede registrarse en otra tienda (UNIQUE por tienda)
  assert.equal(lista[0].dni, '43892109');
});

test('Restricción: no se permiten compras que excedan el límite de crédito', async () => {
  const r = await as('rosa')(api.post('/api/ventas').send({ clienteId: demo.carlos.id, fechaHora: '2026-11-24T10:00', modalidad: 'CUOTAS', nCuotas: 3, items: [{ productoId: demo.P['COC-4H'], cantidad: 2 }] }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /excede el crédito disponible/);
});

test('Restricción: no se permiten compras si el cliente está en mora', async () => {
  const r = await as('rosa')(api.post('/api/ventas').send({ clienteId: demo.pedro.id, fechaHora: '2026-11-24T10:00', modalidad: 'FIN_DE_MES', items: [{ productoId: demo.P['ARR-001'], cantidad: 1 }] }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /mora/);
});

test('Restricción: modalidad permitida por producto y plazo máximo', async () => {
  const a = await as('rosa')(api.post('/api/ventas').send({ clienteId: demo.juan.id, fechaHora: '2026-11-24T10:00', modalidad: 'CUOTAS', nCuotas: 2, items: [{ productoId: demo.P['ARR-001'], cantidad: 1 }] }));
  assert.match(a.body.error, /no se vende en cuotas/);
  const b = await as('rosa')(api.post('/api/ventas').send({ clienteId: demo.juan.id, fechaHora: '2026-11-24T10:00', modalidad: 'CUOTAS', nCuotas: 12, items: [{ productoId: demo.P['LIC-500'], cantidad: 1 }] }));
  assert.match(b.body.error, /Plazo fuera del máximo/);
});

test('Restricción: no se permiten pagos parciales', async () => {
  const prev = (await as('rosa')(api.post('/api/pagos/previsualizar').send({ clienteId: demo.maria.id, fechaPago: '2026-11-26' }))).body;
  assert.equal(prev.totalAPagar, '371.72');
  const r = await as('rosa')(api.post('/api/pagos').send({ clienteId: demo.maria.id, fechaPago: '2026-11-26', montoRecibido: '300.00' }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /no se permiten pagos parciales/);
});

test('Inmutabilidad: el cambio de tasa del cliente no altera compras anteriores', async () => {
  const ficha = (await as('rosa')(api.get(`/api/clientes/${demo.juan.id}`))).body;
  assert.equal(ficha.tasa_interes, '0.4800000');
  const compras = (await as('rosa')(api.get(`/api/compras?clienteId=${demo.juan.id}`))).body;
  const det = (await as('rosa')(api.get(`/api/compras/${compras[0].id}`))).body;
  assert.equal(det.tasa_interes, '0.3600000');
  assert.equal(det.tea_aplicada, '0.4257609');
  assert.deepEqual(det.cronograma.map((q) => q.cuota_mensual), ['357.38', '357.38', '357.40']);
  // una compra nueva sí usa la nueva tasa
  const sim = (await as('rosa')(api.post('/api/ventas/simular').send({ clienteId: demo.juan.id, fechaHora: '2026-11-24T10:00', modalidad: 'FIN_DE_MES', items: [{ productoId: demo.P['ARR-001'], cantidad: 1 }] }))).body;
  assert.equal(sim.tea, '0.6010322');
});

test('Corte: listado con ítem de intereses por mora para deuda vencida', async () => {
  const ecs = (await as('rosa')(api.get(`/api/estados-cuenta?clienteId=${demo.pedro.id}`))).body;
  const nov = (await as('rosa')(api.get(`/api/estados-cuenta/${ecs[0].id}`))).body;
  assert.equal(nov.total_vencido, '31.04');
  assert.equal(nov.total_mora, '0.83');
  assert.equal(nov.total_exigible, '31.87');
  assert.equal(nov.vencidos.length, 1);
});

test('Vista del cliente: solo lectura, sus datos, en cada tienda', async () => {
  const tiendas = (await as('carlos')(api.get('/api/mi/tiendas'))).body;
  assert.equal(tiendas.length, 2);
  const res = (await as('carlos')(api.get(`/api/mi/resumen?tiendaId=${tiendas.find((t) => t.nombre_comercial.startsWith('Bodega')).id}`))).body;
  assert.equal(res.resumen.limite, '2000.00');
  const ajeno = await as('carlos')(api.get('/api/mi/compras/1'));
  assert.equal(ajeno.status, 404); // la compra 1 es de Juan
  assert.equal((await as('carlos')(api.post('/api/pagos').send({}))).status, 403);
});

test('Auditoría: todas las operaciones quedan registradas', async () => {
  const { rows } = await pool.query('SELECT accion, COUNT(*)::int n FROM auditoria GROUP BY accion');
  const m = Object.fromEntries(rows.map((r) => [r.accion, r.n]));
  for (const k of ['ALTA_TIENDA', 'BAJA_TIENDA', 'ALTA_PRODUCTO', 'ALTA_CLIENTE', 'REGISTRAR_VENTA', 'GENERAR_CORTE', 'REGISTRAR_PAGO', 'INICIAR_SESION']) {
    assert.ok(m[k] > 0, `falta ${k}`);
  }
});

test('Tope BCRP, TCEA/VAN en compra y flujo de caja proyectado en dashboard', async () => {
  // Rechaza tasa abusiva por encima del tope BCRP configurado
  const rTope = await as('rosa')(api.post('/api/clientes').send({
    dni: '99887766', nombres: 'Test', apellidos: 'Tope', consentimientoDatos: true,
    moneda: 'PEN', limiteCredito: '500', maxMeses: 6, tipoTasa: 'EFECTIVA', tasaInteres: '250',
    tipoTasaMora: 'EFECTIVA', tasaMora: '36', diaCorte: 20, horaCorte: '23:59', diaPago: 26,
  }));
  assert.equal(rTope.status, 400);
  assert.match(rTope.body.error, /tope máximo BCRP/);
  // Detalle de compra expone TCEA/TIR y VAN referencial
  const compras = (await as('rosa')(api.get(`/api/compras?clienteId=${demo.juan.id}`))).body;
  const det = (await as('rosa')(api.get(`/api/compras/${compras[0].id}`))).body;
  assert.equal(det.tcea_calculada, '0.4258348');
  assert.ok(Number(det.van_referencial) > 0);
  // Dashboard expone flujo de caja proyectado de la cartera
  const dash = (await as('rosa')(api.get('/api/dashboard?fecha=2026-11-25'))).body;
  assert.ok(dash.flujoCaja && Array.isArray(dash.flujoCaja.meses) && dash.flujoCaja.meses.length > 0);
});

test('Flujo completo desde auto-registro: registro -> login -> producto -> cliente -> venta -> corte -> pago', async () => {
  // 1. Registro público de nuevo usuario comerciante (login y password)
  const reg = await api.post('/api/auth/registro').send({
    ruc: '10498877665', razonSocial: 'Bodega Don Pepe E.I.R.L.', nombreComercial: 'Bodega Don Pepe',
    giroNegocio: 'Bodega', direccion: 'Av. Brasil 1200, Breña', telefono: '987000111', correo: 'pepe@bodega.pe',
    username: 'bodega.pepe', password: 'Password2026!', confirmarPassword: 'Password2026!',
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.usuario.username, 'bodega.pepe');
  // Rechaza usuario duplicado
  const dup = await api.post('/api/auth/registro').send({
    ruc: '10498877666', razonSocial: 'Otro', nombreComercial: 'Otro', giroNegocio: 'Bodega',
    direccion: 'Av. Lima 10', username: 'bodega.pepe', password: 'Password2026!',
  });
  assert.equal(dup.status, 409);

  // 2. Inicio de sesión con el usuario recién creado
  const lg = await login('bodega.pepe', 'Password2026!', 'COMERCIANTE');
  assert.equal(lg.status, 200);
  const authPepe = (req) => req.set('Authorization', `Bearer ${lg.body.token}`);

  // 3. Ejecución completa del proceso financiero registrado en BD
  const prod = await authPepe(api.post('/api/productos').send({
    codigo: 'REF-01', descripcion: 'Refrigeradora 250 L', marca: 'LG', unidadMedida: 'UND',
    precioContado: '950.00', precioCredito: '1000.00', permiteFinDeMes: false, permiteCuotas: true,
  }));
  assert.equal(prod.status, 201);

  const cli = await authPepe(api.post('/api/clientes').send({
    dni: '71223344', nombres: 'Ana', apellidos: 'Soto Paredes', consentimientoDatos: true,
    moneda: 'PEN', limiteCredito: '1500.00', maxMeses: 6,
    tipoTasa: 'NOMINAL', tasaInteres: '36', capDias: 30,
    tipoTasaMora: 'EFECTIVA', tasaMora: '36', diaCorte: 20, horaCorte: '23:59', diaPago: 26,
    usuarioCliente: 'ana.soto', passwordCliente: 'Cliente2026!',
  }));
  assert.equal(cli.status, 201);

  const vta = await authPepe(api.post('/api/ventas').send({
    clienteId: cli.body.id, fechaHora: '2026-09-15T10:00', modalidad: 'CUOTAS', nCuotas: 3,
    items: [{ productoId: prod.body.id, cantidad: 1 }],
  }));
  assert.equal(vta.status, 201);
  assert.equal(vta.body.capitalCapitalizado, '1010.90');
  assert.equal(vta.body.tcea, '0.4258348');

  const crt = await authPepe(api.post('/api/cortes').send({ fechaCorte: '2026-10-20' }));
  assert.equal(crt.status, 200);
  assert.equal(crt.body.generados[0].totalExigible, '357.38');

  const pago = await authPepe(api.post('/api/pagos').send({
    clienteId: cli.body.id, fechaPago: '2026-10-31', montoRecibido: '358.91', medioPago: 'YAPE', numeroOperacion: '99881122',
  }));
  assert.equal(pago.status, 201);
  assert.equal(pago.body.moraPagada, '1.53');
  assert.equal(pago.body.numeroOperacion, '99881122');

  // El cliente recién inscrito también inicia sesión y consulta su estado en solo lectura
  const lgAna = await login('ana.soto', 'Cliente2026!', 'CLIENTE');
  assert.equal(lgAna.status, 200);
});

test('Login unificado, cabeceras de seguridad, 22P02 -> 400 y simulador solo lectura del cliente', async () => {
  // 1. Login unificado (sin enviar perfil) resuelve automáticamente cada rol
  const lgAdmin = await login('admin', 'Admin2026!');
  const lgComercio = await login('rosa.bodega', 'Rosa2026!');
  const lgCliente = await login('carlos.ruiz', 'Cliente2026!');
  assert.equal(lgAdmin.body.usuario.rol, 'ADMIN_SISTEMA');
  assert.equal(lgComercio.body.usuario.rol, 'ADMIN_NEGOCIO');
  assert.equal(lgCliente.body.usuario.rol, 'CLIENTE');
  assert.equal(lgAdmin.headers['x-powered-by'], undefined);
  assert.equal(lgAdmin.headers['x-content-type-options'], 'nosniff');

  // 2. Parámetro numérico inválido devuelve 400 (no 500)
  const badId = await as('rosa')(api.get('/api/clientes/no-es-numero'));
  assert.equal(badId.status, 400);

  // 3. Vista de compra del cliente oculta VAN/TIR del comercio
  const tiendas = (await as('carlos')(api.get('/api/mi/tiendas'))).body;
  const bodega = tiendas.find((t) => t.nombre_comercial.startsWith('Bodega'));
  const misCompras = (await as('carlos')(api.get(`/api/mi/compras?tiendaId=${bodega.id}`))).body;
  assert.ok(misCompras.length > 0);
  const detCli = (await as('carlos')(api.get(`/api/mi/compras/${misCompras[0].id}?tiendaId=${bodega.id}`))).body;
  assert.ok(detCli.tcea_calculada);
  assert.equal(detCli.van_referencial, undefined);
  assert.equal(detCli.tir_calculada, undefined);

  // 4. Simulador solo lectura del cliente: calcula exactamente sin escribir en BD ni exponer VAN
  const prods = (await as('carlos')(api.get(`/api/mi/productos?tiendaId=${bodega.id}`))).body;
  const licuadora = prods.find((p) => p.codigo === 'LIC-500');
  assert.ok(licuadora);
  const antes = Number((await pool.query('SELECT COUNT(*)::int AS n FROM compra')).rows[0].n);
  const sim = await as('carlos')(api.post(`/api/mi/simular?tiendaId=${bodega.id}`).send({
    clienteId: demo.juan.id, // intento malicioso de suplantar otro cliente: debe ignorarse
    fechaHora: '2026-11-24T10:00',
    modalidad: 'CUOTAS',
    nCuotas: 3,
    items: [{ productoId: licuadora.id, cantidad: 1 }],
  }));
  assert.equal(sim.status, 200);
  assert.equal(sim.body.soloReferencial, true);
  assert.equal(sim.body.monto, '199.00');
  assert.equal(sim.body.cronograma.length, 3);
  assert.ok(sim.body.tcea);
  assert.equal(sim.body.van, undefined);
  assert.equal(sim.body.tir, undefined);
  const despues = Number((await pool.query('SELECT COUNT(*)::int AS n FROM compra')).rows[0].n);
  assert.equal(despues, antes);
});
