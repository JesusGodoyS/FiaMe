'use strict';
/**
 * Datos de demostración. Todo se carga a través de la API (mismas validaciones y
 * mismo motor financiero que usa la aplicación), reproduciendo los casos de
 * prueba de la Sección 6.d del informe.
 *
 * Usuarios:
 *   admin          / Admin2026!    -> administrador del sistema
 *   rosa.bodega    / Rosa2026!     -> administrador del negocio (Bodega Doña Rosa)
 *   panaderia.sm   / Pan2026!      -> administrador del negocio (Panadería San Martín)
 *   juan.perez     / Cliente2026!  -> cliente (Caso 1)
 *   carlos.ruiz    / Cliente2026!  -> cliente (Caso 2, compra en 2 tiendas)
 *   maria.quispe   / Cliente2026!  -> cliente (Caso 3)
 */
const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db');
const fs = require('fs');
const path = require('path');

const api = request(app);
async function call(token, method, url, body, esperado = [200, 201]) {
  const r = await api[method](url).set('Authorization', token ? `Bearer ${token}` : '').send(body || {});
  if (!esperado.includes(r.status)) throw new Error(`${method.toUpperCase()} ${url} -> ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
const login = async (username, password) => (await call(null, 'post', '/api/auth/login', { username, password })).token;

const condiciones36 = {
  moneda: 'PEN', maxMeses: 6, tipoTasa: 'NOMINAL', tasaInteres: '36', capDias: 30,
  tipoTasaMora: 'EFECTIVA', tasaMora: '36', diaCorte: 20, horaCorte: '23:59', diaPago: 26, consentimientoDatos: true,
};

async function main(opciones = {}) {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  await pool.query("INSERT INTO usuario (username, password_hash, rol) VALUES ('admin', $1, 'ADMIN_SISTEMA')", [await bcrypt.hash('Admin2026!', 10)]);
  const admin = await login('admin', 'Admin2026!');

  // --- Tiendas (alta por el administrador del sistema) ---
  await call(admin, 'post', '/api/admin/tiendas', { ruc: '10456789012', razonSocial: 'Rosa Elvira Mendoza Paredes', nombreComercial: 'Bodega Doña Rosa', giroNegocio: 'Bodega', direccion: 'Jr. Huanta 412, Cercado de Lima', telefono: '987654321', correo: 'bodegadonarosa@gmail.com', usuarioAdmin: 'rosa.bodega', passwordTemporal: 'Rosa2026!' });
  await call(admin, 'post', '/api/admin/tiendas', { ruc: '20601234567', razonSocial: 'Panificadora San Martín S.A.C.', nombreComercial: 'Panadería San Martín', giroNegocio: 'Panadería', direccion: 'Av. Tacna 815, Cercado de Lima', telefono: '912345678', correo: 'ventas@pansanmartin.pe', usuarioAdmin: 'panaderia.sm', passwordTemporal: 'Pan2026!' });
  const botica = await call(admin, 'post', '/api/admin/tiendas', { ruc: '10701122334', razonSocial: 'Luis Alberto Ramos Díaz', nombreComercial: 'Botica Salud Total', giroNegocio: 'Botica', direccion: 'Jr. Ica 230, Cercado de Lima', telefono: '956781234', usuarioAdmin: 'botica.salud', passwordTemporal: 'Botica2026!' });
  await call(admin, 'post', `/api/admin/tiendas/${botica.id}/baja`, { motivo: 'Cierre temporal del local por remodelación' });

  // --- Catálogo de la Bodega Doña Rosa ---
  const rosa = await login('rosa.bodega', 'Rosa2026!');
  const productos = [
    ['ARR-001', 'Arroz Costeño Extra 1 kg', 'Costeño', 'KG', 'Alicorp', '4.50', '4.80', true, false],
    ['AZU-001', 'Azúcar rubia 1 kg', 'Cartavio', 'KG', 'Distribuidora Norte', '3.80', '4.00', true, false],
    ['ACE-001', 'Aceite vegetal 1 L', 'Primor', 'LT', 'Alicorp', '7.60', '8.00', true, false],
    ['LEC-001', 'Leche evaporada 400 g', 'Gloria', 'UND', 'Gloria S.A.', '4.00', '4.20', true, false],
    ['HUE-015', 'Huevos pardos x 15 und', 'La Calera', 'PAQ', 'Avícola La Calera', '14.00', '15.00', true, false],
    ['DET-026', 'Detergente en polvo 2.6 kg', 'Bolívar', 'PAQ', 'Alicorp', '24.50', '26.00', true, false],
    ['PAP-004', 'Papel higiénico x 4 rollos', 'Suave', 'PAQ', 'Protisa', '9.20', '10.00', true, false],
    ['JAB-001', 'Jabón de tocador 150 g', 'Camay', 'UND', 'Distribuidora Norte', '4.60', '5.00', true, false],
    ['PAN-MOL', 'Pan de molde blanco 600 g', 'Bimbo', 'PAQ', 'Bimbo Perú', '8.50', '9.00', true, false],
    ['JAM-250', 'Jamonada 250 g', 'Razzeto', 'PAQ', 'Razzeto', '6.50', '7.00', true, false],
    ['COC-4H', 'Cocina a gas 4 hornillas', 'Mabe', 'UND', 'Importaciones Lima', '950.00', '1000.00', false, true],
    ['LIC-500', 'Licuadora 1.25 L', 'Oster', 'UND', 'Importaciones Lima', '180.00', '199.00', true, true],
  ];
  const P = {};
  for (const [codigo, descripcion, marca, unidadMedida, proveedor, precioContado, precioCredito, permiteFinDeMes, permiteCuotas] of productos) {
    P[codigo] = (await call(rosa, 'post', '/api/productos', { codigo, descripcion, marca, unidadMedida, proveedor, precioContado, precioCredito, permiteFinDeMes, permiteCuotas })).id;
  }
  const ant = await call(rosa, 'post', '/api/productos', { codigo: 'GAS-10K', descripcion: 'Balón de gas 10 kg', marca: 'Solgas', unidadMedida: 'UND', precioContado: '48.00', precioCredito: '52.00', permiteFinDeMes: true, permiteCuotas: false });
  await call(rosa, 'post', `/api/productos/${ant.id}/baja`, { motivo: 'Ya no se distribuye en la zona' });

  // --- Clientes con sus condiciones de crédito ---
  const juan = await call(rosa, 'post', '/api/clientes', { dni: '45892104', nombres: 'Juan Carlos', apellidos: 'Pérez Quispe', direccion: 'Jr. Huanta 420, Int. 3', telefono: '987654322', correo: 'juan.perez@ejemplo.com', limiteCredito: '1500', ...condiciones36, usuarioCliente: 'juan.perez', passwordCliente: 'Cliente2026!' });
  const carlos = await call(rosa, 'post', '/api/clientes', { dni: '43892109', nombres: 'Carlos', apellidos: 'Ruiz Silva', direccion: 'Jr. Ayacucho 315', telefono: '987111222', limiteCredito: '2000', ...condiciones36, usuarioCliente: 'carlos.ruiz', passwordCliente: 'Cliente2026!' });
  const maria = await call(rosa, 'post', '/api/clientes', { dni: '70214589', nombres: 'María Elena', apellidos: 'Quispe Huamán', direccion: 'Jr. Cusco 512', telefono: '965432187', limiteCredito: '1500', ...condiciones36, tipoTasa: 'EFECTIVA', tasaInteres: '20', capDias: null, tipoTasaMora: 'NOMINAL', tasaMora: '5', capDiasMora: 1, usuarioCliente: 'maria.quispe', passwordCliente: 'Cliente2026!' });
  const pedro = await call(rosa, 'post', '/api/clientes', { dni: '41237856', nombres: 'Pedro', apellidos: 'Flores Rojas', direccion: 'Jr. Junín 118', telefono: '998877665', limiteCredito: '300', ...condiciones36 });
  await call(rosa, 'post', '/api/clientes', { dni: '72345678', nombres: 'Lucía', apellidos: 'Torres Vega', telefono: '951753852', limiteCredito: '500', ...condiciones36, diaCorte: 5, diaPago: 15 });

  const venta = (cliente, fechaHora, modalidad, items, nCuotas = 1) => call(rosa, 'post', '/api/ventas', { clienteId: cliente.id, fechaHora, modalidad, nCuotas, items });
  // Caso 1 y Caso 3: compra en cuotas el 15/09/2026 (11 días de gracia total)
  await venta(juan, '2026-09-15T10:00', 'CUOTAS', [{ productoId: P['COC-4H'], cantidad: 1 }], 3);
  await venta(maria, '2026-09-15T10:00', 'CUOTAS', [{ productoId: P['COC-4H'], cantidad: 1 }], 3);
  // Caso 2: una compra en cuotas y cuatro a fin de mes (la del 22/09 es posterior al corte del 20/09)
  await venta(carlos, '2026-09-15T10:00', 'CUOTAS', [{ productoId: P['COC-4H'], cantidad: 1 }], 3);
  await venta(carlos, '2026-09-22T11:00', 'FIN_DE_MES', [{ productoId: P['ARR-001'], cantidad: 5 }, { productoId: P['AZU-001'], cantidad: 4 }, { productoId: P['ACE-001'], cantidad: 1 }]);
  await venta(carlos, '2026-10-05T09:30', 'FIN_DE_MES', [{ productoId: P['LEC-001'], cantidad: 5 }, { productoId: P['HUE-015'], cantidad: 1 }]);
  await venta(carlos, '2026-10-12T18:00', 'FIN_DE_MES', [{ productoId: P['DET-026'], cantidad: 1 }, { productoId: P['PAP-004'], cantidad: 1 }, { productoId: P['JAB-001'], cantidad: 2 }]);
  await venta(carlos, '2026-10-19T20:15', 'FIN_DE_MES', [{ productoId: P['PAN-MOL'], cantidad: 1 }, { productoId: P['JAM-250'], cantidad: 3 }]);
  // Cliente que entrará en mora (no paga el 26/10)
  await venta(pedro, '2026-10-05T17:40', 'FIN_DE_MES', [{ productoId: P['ARR-001'], cantidad: 3 }, { productoId: P['ACE-001'], cantidad: 1 }, { productoId: P['AZU-001'], cantidad: 2 }]);

  // Inmutabilidad: el 01/10 se sube la tasa de Juan a TNA 48 %; su compra del 15/09 conserva TNA 36 %.
  const fichaJuan = await call(rosa, 'get', `/api/clientes/${juan.id}`);
  await call(rosa, 'put', `/api/clientes/${juan.id}`, { ...condiciones36, dni: fichaJuan.dni, nombres: fichaJuan.nombres, apellidos: fichaJuan.apellidos, direccion: fichaJuan.direccion, telefono: fichaJuan.telefono, correo: fichaJuan.correo, limiteCredito: '1500', tasaInteres: '48' });

  // Cortes de septiembre y octubre (genera el listado de pago de cada cliente)
  await call(rosa, 'post', '/api/cortes', { fechaCorte: '2026-09-20' });
  await call(rosa, 'post', '/api/cortes', { fechaCorte: '2026-10-20' });
  // --- Segunda tienda: Carlos también compra fiado en la panadería (un solo usuario para ambas) ---
  const pan = await login('panaderia.sm', 'Pan2026!');
  const torta = await call(pan, 'post', '/api/productos', { codigo: 'TOR-CHO', descripcion: 'Torta de chocolate entera', marca: 'San Martín', unidadMedida: 'UND', precioContado: '55.00', precioCredito: '60.00', permiteFinDeMes: true, permiteCuotas: true });
  await call(pan, 'post', '/api/productos', { codigo: 'PAN-FRA', descripcion: 'Pan francés (bolsa x 10)', marca: 'San Martín', unidadMedida: 'PAQ', precioContado: '3.00', precioCredito: '3.20', permiteFinDeMes: true, permiteCuotas: false });
  const carlosPan = await call(pan, 'post', '/api/clientes', { dni: '43892109', nombres: 'Carlos', apellidos: 'Ruiz Silva', telefono: '987111222', limiteCredito: '400', ...condiciones36, diaCorte: 25, diaPago: 5, tipoTasa: 'EFECTIVA', tasaInteres: '30', capDias: null, usuarioCliente: 'carlos.ruiz' });
  await call(pan, 'post', '/api/ventas', { clienteId: carlosPan.id, fechaHora: '2026-11-14T19:00', modalidad: 'FIN_DE_MES', items: [{ productoId: torta.id, cantidad: 1 }] });

  // Para las pruebas E2E por navegador los pagos y el ciclo de noviembre se hacen desde la interfaz.
  if (opciones.e2e) return { juan, carlos, maria, pedro, carlosPan, P };

  // Pagos del 31/10/2026 (5 días de atraso)
  for (const c of [juan, carlos, maria]) {
    const prev = await call(rosa, 'post', '/api/pagos/previsualizar', { clienteId: c.id, fechaPago: '2026-10-31' });
    await call(rosa, 'post', '/api/pagos', { clienteId: c.id, fechaPago: '2026-10-31', montoRecibido: prev.totalAPagar, medioPago: c === carlos ? 'YAPE' : 'EFECTIVO' });
  }
  // Nuevas compras de noviembre y corte del 20/11
  await venta(carlos, '2026-11-03T08:45', 'FIN_DE_MES', [{ productoId: P['LEC-001'], cantidad: 6 }, { productoId: P['PAN-MOL'], cantidad: 1 }]);
  await venta(maria, '2026-11-10T12:10', 'FIN_DE_MES', [{ productoId: P['DET-026'], cantidad: 1 }]);
  await call(rosa, 'post', '/api/cortes', { fechaCorte: '2026-11-20' });

  return { juan, carlos, maria, pedro, carlosPan, P };
}

module.exports = { cargarDemo: main };

if (require.main === module) {
  main({ e2e: process.argv.includes('--e2e') })
    .then(async () => { console.log('Datos de demostración cargados.'); await pool.end(); })
    .catch(async (e) => { console.error(e.message); await pool.end(); process.exit(1); });
}
