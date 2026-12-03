'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { autenticar, requiereRol } = require('./middleware/auth');
const { ErrorNegocio } = require('./errores');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/salud', (req, res) => res.json({ ok: true, app: 'FiaMe', version: '1.0.0' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', autenticar, requiereRol('ADMIN_SISTEMA'), require('./routes/admin'));
app.use('/api/productos', autenticar, requiereRol('ADMIN_NEGOCIO'), require('./routes/productos'));
app.use('/api/clientes', autenticar, requiereRol('ADMIN_NEGOCIO'), require('./routes/clientes'));
app.use('/api/mi', autenticar, requiereRol('CLIENTE'), require('./routes/mi'));
app.use('/api', autenticar, requiereRol('ADMIN_NEGOCIO'), require('./routes/operaciones'));

// En producción el backend también sirve el frontend compilado.
const dist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Manejo centralizado de errores.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ErrorNegocio) return res.status(err.status).json({ error: err.message, campo: err.campo });
  if (err.code === '23505') return res.status(409).json({ error: 'El registro ya existe (dato duplicado)' });
  if (err.code === '23514') return res.status(400).json({ error: `Dato no válido (${err.constraint})` });
  if (err.code === '22P02') return res.status(400).json({ error: 'Identificador o parámetro no válido' });
  if (err.message && /Fecha inválida|Capitalización inválida|tasa/.test(err.message)) return res.status(400).json({ error: err.message });
  console.error(err);
  return res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = app;
