'use strict';
module.exports = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://fiame:fiame@localhost:5432/fiame',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'cambia-este-secreto-en-produccion',
  jwtExpira: process.env.JWT_EXPIRA || '8h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  // Topes BCRP parametrizables (fracción anual TEA, Art. 1243 C.C. y Circular
  // N.° 0008-2021-BCRP, que actualizó las Circulares 021-2007 y 0018-2019-BCRP).
  // En producción, el tope legal moratorio es 15 % del tope compensatorio
  // (~16.98 % TEA, configurable vía TOPE_TEA_MORA_BCRP=0.1698); el valor por
  // defecto (113.21 % TEA) habilita los supuestos académicos del curso (36 %).
  topeTeaCompensatoria: Number(process.env.TOPE_TEA_BCRP || 1.1321),
  topeTeaMoratoria: Number(process.env.TOPE_TEA_MORA_BCRP || 1.1321),
  cokReferencialAnual: Number(process.env.COK_REFERENCIAL || 0.15),
  corsOrigin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
};
