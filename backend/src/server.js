'use strict';
const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`FiaMe API escuchando en http://localhost:${config.port}`);
});
