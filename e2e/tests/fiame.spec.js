// Recorrido completo de FiaMe en el navegador: ejecuta los 3 casos de prueba de la
// Sección 6.d desde la interfaz, verifica las reglas de negocio y guarda capturas
// reales para el informe (Secciones 6.b y 9).
const { test, expect } = require('@playwright/test');
const path = require('path');

const DIR = process.env.CAPTURAS || path.join(__dirname, '..', '..', 'docs', 'capturas');
const shot = (page, nombre, full = true) => page.screenshot({ path: path.join(DIR, `${nombre}.png`), fullPage: full });
const tip = async (page, campo) => { await page.locator(`[data-campo="${campo}"] .tip`).first().hover(); await page.waitForTimeout(300); };

async function login(page, usuario, clave) {
  await page.goto('/login');
  await page.fill('#username', usuario);
  await page.fill('#password', clave);
  await page.getByRole('button', { name: 'Acceder al sistema' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}
async function salir(page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/login/);
}
const menu = (page, nombre) => page.getByRole('navigation').getByRole('link', { name: nombre, exact: true });
const opcion = (page, sel, texto) => page.locator(sel).selectOption({ label: texto });

test.describe.configure({ mode: 'serial' });

// Fecha de referencia fija de la demostración: las capturas no dependen del día en que se ejecutan las pruebas.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T10:00:00-05:00'));
});

test('01 Portada SaaS y login unificado 50/50: módulos, acceso, error y ayuda contextual', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Tu cuaderno de fiado/ })).toBeVisible();
  await shot(page, '00_landing', false);
  await page.locator('#modulos').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Venta al crédito/ }).click();
  await expect(page.getByText('TOTAL CRONOGRAMA')).toBeVisible();
  await page.getByRole('button', { name: /Resumen y flujo/ }).click();
  await shot(page, '00_landing_modulos', false);
  await page.getByRole('banner').getByRole('link', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('link', { name: 'Inscríbete aquí' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.locator('.login-foot .tip').first().hover();
  await page.waitForTimeout(300);
  await shot(page, '01_login', false);
  await page.fill('#username', 'rosa.bodega');
  await page.fill('#password', 'incorrecta');
  await page.getByRole('button', { name: 'Acceder al sistema' }).click();
  await expect(page.getByText('Usuario o contraseña incorrectos')).toBeVisible();
  await page.getByRole('button', { name: 'Ayuda de esta pantalla' }).click();
  await shot(page, '02_login_ayuda', false);
});

test('02 Administrador del sistema: redirección /login/admin, alta y baja de tienda', async ({ page }) => {
  await page.goto('/login/admin');
  await expect(page).toHaveURL(/\/login$/);
  await page.fill('#username', 'admin');
  await page.fill('#password', 'Admin2026!');
  await page.getByRole('button', { name: 'Acceder al sistema' }).click();
  await expect(page.getByRole('heading', { name: 'Gestión de tiendas' })).toBeVisible();
  await shot(page, '03_admin_tiendas');
  await page.getByRole('link', { name: '+ Nueva tienda' }).click();
  await page.fill('#ruc', '10445566778');
  await page.fill('#razonSocial', 'Jorge Luis Castillo Ramos');
  await page.fill('#nombreComercial', 'Carnicería El Buen Corte');
  await opcion(page, '#giroNegocio', 'Carnicería');
  await page.fill('#telefono', '976543210');
  await page.fill('#direccion', 'Mercado Central, puesto 45');
  await page.fill('#correo', 'elbuencorte@gmail.com');
  await page.fill('#usuarioAdmin', 'carniceria.bc');
  await page.fill('#passwordTemporal', 'Carne2026!');
  await tip(page, 'correo');
  await shot(page, '04_admin_tienda_alta');
  await page.getByRole('button', { name: 'Dar de alta la tienda' }).click();
  await expect(page.getByText('Carnicería El Buen Corte')).toBeVisible();
  await page.getByRole('row', { name: /El Buen Corte/ }).getByRole('button', { name: 'Dar de baja' }).click();
  await page.fill('#motivo', 'Tienda de prueba: cierre definitivo');
  await page.getByRole('dialog').locator('input[type=checkbox]').check();
  await shot(page, '05_admin_tienda_baja', false);
  await page.getByRole('button', { name: 'Confirmar baja' }).click();
  await expect(page.getByText(/dada de baja/)).toBeVisible();
  await menu(page, 'Auditoría').click();
  await expect(page.getByText('BAJA_TIENDA').first()).toBeVisible();
  await shot(page, '06_admin_auditoria', false);
});

test('04 Catálogo: listado y ficha de producto', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  await menu(page, 'Catálogo').click();
  await expect(page.getByText('Cocina a gas 4 hornillas')).toBeVisible();
  await shot(page, '12_catalogo');
  await page.getByRole('row', { name: /Licuadora/ }).getByRole('link', { name: 'Editar' }).click();
  await expect(page.locator('#diferencial')).toHaveValue('10.56 %');
  await tip(page, 'imagenUrl');
  await shot(page, '13_producto_form');
});

test('05 Caso 2: estado de cuenta 520.62 y pago con 5 días de atraso (522.85)', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  await menu(page, 'Estados de cuenta').click();
  await opcion(page, '#cliente', 'Ruiz Silva, Carlos');
  await page.getByRole('row', { name: /20\/10\/2026.*Ruiz Silva/ }).click();
  await expect(page.getByText('S/ 520.62').first()).toBeVisible();
  for (const [d, i] of [['34', '1.64'], ['21', '0.75'], ['14', '0.64'], ['7', '0.21']]) {
    await expect(page.getByRole('row', { name: new RegExp(`${d} .*${i}`) })).toBeVisible();
  }
  await page.locator('.kpi', { hasText: /^Fecha de pago/ }).locator('.tip').hover();
  await page.waitForTimeout(300);
  await shot(page, '14_estado_cuenta');
  await page.getByRole('main').getByRole('link', { name: 'Registrar pago' }).click();
  await page.fill('#fechaPago', '2026-10-31');
  await expect(page.getByText('S/ 522.85')).toBeVisible();
  await expect(page.getByText('5 días', { exact: true })).toBeVisible();
  await expect(page.getByText('S/ 2.23')).toBeVisible();
  // sin pagos parciales
  await page.fill('#montoRecibido', '500.00');
  await page.getByRole('button', { name: 'Confirmar pago' }).click();
  await expect(page.getByText(/no se permiten pagos parciales/).first()).toBeVisible();
  await tip(page, 'montoRecibido');
  await shot(page, '15_registrar_pago');
  await page.getByRole('button', { name: 'Usar monto exacto' }).click();
  await opcion(page, '#medioPago', 'Yape');
  await page.fill('#numeroOperacion', '81726354');
  await page.getByRole('button', { name: 'Confirmar pago' }).click();
  await expect(page.getByRole('heading', { name: 'Pago registrado' })).toBeVisible();
  await expect(page.getByText('S/ 2.23')).toBeVisible();
  await shot(page, '16_comprobante_pago');
});

test('06 Casos 1 y 3: pagos de la cuota 1 con 5 días de atraso (358.91 y 345.75)', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  for (const [cliente, total, mora] of [['45892104 · Pérez Quispe, Juan Carlos', '358.91', '1.53'], ['70214589 · Quispe Huamán, María Elena', '345.75', '0.24']]) {
    await page.goto('/negocio/pago');
    await opcion(page, '#cliente', cliente);
    await page.fill('#fechaPago', '2026-10-31');
    await expect(page.getByText(`S/ ${total}`)).toBeVisible();
    await expect(page.getByText(`S/ ${mora}`)).toBeVisible();
    await page.getByRole('button', { name: 'Usar monto exacto' }).click();
    await page.getByRole('button', { name: 'Confirmar pago' }).click();
    await expect(page.getByRole('heading', { name: 'Pago registrado' })).toBeVisible();
  }
  await menu(page, 'Pagos').click();
  await expect(page.getByText('S/ 358.91')).toBeVisible();
  await expect(page.getByText('S/ 345.75')).toBeVisible();
  await shot(page, '17_pagos', false);
});

test('03b Comerciante: panel con flujo de caja, clientes, ficha crediticia e inmutabilidad de la tasa', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  await expect(page.getByRole('heading', { name: /Bodega Doña Rosa/ })).toBeVisible();
  await expect(page.getByText('Proyección de flujo de caja')).toBeVisible();
  await expect(page.getByText(/VAN cartera/)).toBeVisible();
  await shot(page, '07_negocio_inicio', true);
  await menu(page, 'Clientes').click();
  await expect(page.getByText('Flores Rojas, Pedro')).toBeVisible();
  await tip(page, 'situacion');
  await shot(page, '08_clientes');
  await page.getByText('Pérez Quispe, Juan Carlos').click();
  await expect(page.locator('#tasaInteres')).toHaveValue('48');
  await expect(page.getByText(/Circular N\.° 0008-2021-BCRP/)).toBeVisible();
  await tip(page, 'diaPago');
  await shot(page, '09_ficha_cliente');
  // La compra del 15/09 conserva TNA 36 % aunque la ficha ahora diga 48 %
  await page.getByRole('row', { name: /Cuotas \(3\)/ }).click();
  await expect(page.getByText('TNA 36.00 % cap. mensual').first()).toBeVisible();
  await expect(page.getByText('0.4257609')).toBeVisible();
  await expect(page.getByText('0.4258348')).toBeVisible();
  await expect(page.getByText('S/ 43.06')).toBeVisible();
  await shot(page, '10_compra_cronograma');
  await page.goto('/negocio/clientes/nuevo');
  await tip(page, 'capDias');
  await shot(page, '11_cliente_alta');
});

test('07 Venta al crédito: fin de mes, cuotas, límite y mora', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  await menu(page, 'Venta al crédito').click();
  // Fin de mes de Carlos el 03/11 (ciclo con corte 20/11 y pago 26/11)
  await opcion(page, '#cliente', '43892109 · Ruiz Silva, Carlos');
  await page.fill('#fechaHora', '2026-11-03T08:45');
  await opcion(page, '#producto', 'LEC-001 · Leche evaporada 400 g · S/ 4.20');
  await page.fill('#cantidad', '6');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await opcion(page, '#producto', 'PAN-MOL · Pan de molde blanco 600 g · S/ 9.00');
  await page.fill('#cantidad', '1');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await expect(page.getByText('Corte 20/11/2026')).toBeVisible();
  await expect(page.getByText('Fecha de pago de referencia: 26/11/2026')).toBeVisible();
  await tip(page, 'nCuotas');
  await shot(page, '18_venta_fin_de_mes');
  await page.getByRole('button', { name: 'Confirmar y registrar venta al crédito' }).click();
  await expect(page.getByText(/Venta registrada: S\/ 34.20/)).toBeVisible();
  // María: fin de mes el 10/11
  await opcion(page, '#cliente', '70214589 · Quispe Huamán, María Elena');
  await page.fill('#fechaHora', '2026-11-10T12:10');
  await opcion(page, '#producto', 'DET-026 · Detergente en polvo 2.6 kg · S/ 26.00');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await expect(page.getByText('Corte 20/11/2026')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar y registrar venta al crédito' }).click();
  await expect(page.getByText(/Venta registrada: S\/ 26.00/)).toBeVisible();
  // Simulación en cuotas (sin confirmar): Juan, licuadora en 3 cuotas con su nueva tasa
  await opcion(page, '#cliente', '45892104 · Pérez Quispe, Juan Carlos');
  await page.fill('#fechaHora', '2026-11-24T10:00');
  await page.getByRole('button', { name: 'Cuotas', exact: true }).click();
  await opcion(page, '#producto', 'LIC-500 · Licuadora 1.25 L · S/ 199.00');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await expect(page.getByText('Días de gracia total')).toBeVisible();
  await expect(page.getByRole('cell', { name: '26/01/2027' })).toBeVisible();
  await expect(page.getByText(/Interés total S\/ 25\.32/)).toBeVisible();
  await expect(page.locator('p.muted', { hasText: /TCEA\/TIR/ })).toBeVisible();
  await shot(page, '19_venta_cuotas');
  // Límite de crédito: dos cocinas para Carlos
  await opcion(page, '#cliente', '43892109 · Ruiz Silva, Carlos');
  await page.getByRole('row', { name: /Licuadora/ }).getByRole('button', { name: 'Quitar' }).click();
  await opcion(page, '#producto', 'COC-4H · Cocina a gas 4 hornillas · S/ 1,000.00');
  await page.fill('#cantidad', '2');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await expect(page.getByText(/excede el crédito disponible/)).toBeVisible();
  await expect(page.getByText(/Interés total S\/ 189\.12/)).toBeVisible();
  await expect(page.locator('.kpi', { hasText: 'Crédito disponible' })).toContainText('S/ 1,281.95');
  await expect(page.locator('.alert.a-bad').first()).toContainText('S/ 1,281.95');
  await expect(page.getByRole('button', { name: 'Confirmar y registrar venta al crédito' })).toBeDisabled();
  await shot(page, '20_venta_excede_limite');
  // Cliente en mora: no se le puede vender
  await page.goto('/negocio/venta');
  await opcion(page, '#cliente', '41237856 · Flores Rojas, Pedro');
  await expect(page.getByText(/está en mora: no se le puede vender/)).toBeVisible();
  await shot(page, '21_venta_cliente_en_mora', false);
});

test('08 Corte del 20/11: listados de pago e ítem de intereses por mora', async ({ page }) => {
  await login(page, 'rosa.bodega', 'Rosa2026!');
  await menu(page, 'Corte del ciclo').click();
  await page.fill('#fechaCorte', '2026-11-20');
  await page.getByRole('button', { name: 'Generar estados de cuenta' }).click();
  await expect(page.getByText('S/ 392.36')).toBeVisible();
  await expect(page.getByText('S/ 371.72')).toBeVisible();
  await expect(page.getByText('S/ 357.38')).toBeVisible();
  await expect(page.getByText('S/ 31.87')).toBeVisible();
  await shot(page, '22_corte');
  await page.getByRole('row', { name: /31.87/ }).getByRole('link').click();
  await expect(page.getByText(/Intereses por mora \(31 días/)).toBeVisible();
  await expect(page.locator('.prel')).toContainText('S/ 0.83');
  await expect(page.locator('.prel')).toContainText('S/ 0.64');
  await expect(page.locator('.prel')).toContainText('S/ 30.40');
  await shot(page, '23_estado_cuenta_mora');
  await menu(page, 'Estados de cuenta').click();
  await shot(page, '24_estados_cuenta', false);
  await menu(page, 'Compras').click();
  await shot(page, '25_compras', false);
  await page.goto('/negocio/venta');
  await page.getByRole('button', { name: 'Ayuda de esta pantalla' }).click();
  await shot(page, '26_panel_ayuda', false);
});

test('09 Vista del cliente (solo lectura) en dos tiendas y simulador referencial', async ({ page }) => {
  await login(page, 'carlos.ruiz', 'Cliente2026!');
  await expect(page.getByRole('heading', { name: 'Hola, Carlos' })).toBeVisible();
  await expect(page.getByText('Portal de consulta · Solo lectura')).toBeVisible();
  await expect(page.locator('#tienda option')).toHaveCount(2);
  await opcion(page, '#tienda', 'Bodega Doña Rosa');
  await expect(page.getByText('S/ 392.36')).toBeVisible();
  await expect(page.getByText(/¿Cómo funciona tu crédito en Bodega Doña Rosa/)).toBeVisible();
  await tip(page, 'tienda');
  await shot(page, '27_cliente_resumen', false);
  await page.getByRole('link', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('heading', { name: 'Mi estado de cuenta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Registrar pago' })).toHaveCount(0);
  await shot(page, '28_cliente_estado_cuenta');
  await menu(page, 'Mis compras').click();
  await shot(page, '29_cliente_compras', false);
  // Abrir detalle de compra del cliente: muestra TCEA anual y NO expone VAN del comercio
  await page.locator('tbody tr.clic').first().click();
  await expect(page.getByText('TCEA anual')).toBeVisible();
  await expect(page.getByText(/VAN \(COK/)).toHaveCount(0);
  await menu(page, 'Mis pagos').click();
  await expect(page.getByText('S/ 522.85')).toBeVisible();
  await shot(page, '30_cliente_pagos', false);
  // Simulador referencial solo lectura (no genera deuda)
  await menu(page, 'Simular compra').click();
  await expect(page.getByText(/Simulación referencial:/)).toBeVisible();
  await opcion(page, '#producto', 'LIC-500 · Licuadora 1.25 L · S/ 199.00');
  await page.getByRole('button', { name: '+ Añadir producto' }).click();
  await expect(page.getByText('Resultado referencial de la simulación')).toBeVisible();
  await expect(page.getByText('TCEA anual (7 dec.)')).toBeVisible();
  await expect(page.getByText('TOTAL CRONOGRAMA')).toBeVisible();
  await expect(page.getByText(/VAN \(COK/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Confirmar/ })).toHaveCount(0);
  await shot(page, '31_cliente_simulador');
  // el cliente no puede entrar a pantallas del comerciante
  await page.goto('/negocio/clientes');
  await expect(page).toHaveURL(/\/mi$/);
  await salir(page);
});

test('10 Registro público: inscripción de nuevo comercio (login y password) y acceso inmediato', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Inscríbete aquí' }).click();
  await expect(page).toHaveURL(/\/registro$/);
  await page.fill('#ruc', '10489988776');
  await page.fill('#razonSocial', 'Elena Sofía Vargas Quintero');
  await page.fill('#nombreComercial', 'Bodega La Esquina');
  await opcion(page, '#giroNegocio', 'Bodega');
  await page.fill('#telefono', '984512369');
  await page.fill('#direccion', 'Av. Brasil 1420, Pueblo Libre');
  await page.fill('#correo', 'bodegalaesquina@ejemplo.com');
  await page.fill('#username', 'esquina.demo');
  await page.fill('#password', 'Esquina2026!');
  await page.fill('#confirmarPassword', 'Esquina2026!');
  await tip(page, 'confirmarPassword');
  await shot(page, '00_registro');
  await page.getByRole('button', { name: 'Registrar cuenta' }).click();
  await expect(page).toHaveURL(/\/login\?registrado=esquina\.demo/);
  await expect(page.getByText(/Cuenta registrada correctamente/)).toBeVisible();
  await page.fill('#password', 'Esquina2026!');
  await page.getByRole('button', { name: 'Acceder al sistema' }).click();
  await expect(page.getByRole('heading', { name: /Hola, Bodega La Esquina/ })).toBeVisible();
  await salir(page);
});
