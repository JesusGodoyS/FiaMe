// Pruebas de punta a punta (E2E) de FiaMe en el navegador.
// Requiere la app corriendo en BASE_URL con los datos de `npm run seed -- --e2e`.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 90000,
  expect: { timeout: 8000 },
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'reporte' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:4000',
    viewport: { width: 1440, height: 900 },
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    channel: process.env.PW_CHANNEL || 'chrome',
    launchOptions: { args: ['--lang=es-PE'] },
    screenshot: 'only-on-failure',
    actionTimeout: 10000,
  },
});
