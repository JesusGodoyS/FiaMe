'use strict';
module.exports = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://fiame:fiame@localhost:5432/fiame',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'cambia-este-secreto-en-produccion',
  jwtExpira: process.env.JWT_EXPIRA || '8h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
};
