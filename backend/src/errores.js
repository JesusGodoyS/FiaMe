'use strict';
/** Error de negocio con código HTTP y mensaje para el usuario. */
class ErrorNegocio extends Error {
  constructor(mensaje, status = 400, campo = null) {
    super(mensaje);
    this.status = status;
    this.campo = campo;
  }
}
const rechazo = (msg, campo) => new ErrorNegocio(msg, 400, campo);
const noEncontrado = (msg = 'Registro no encontrado') => new ErrorNegocio(msg, 404);
const prohibido = (msg = 'No tiene permiso para esta operación') => new ErrorNegocio(msg, 403);
const conflicto = (msg, campo) => new ErrorNegocio(msg, 409, campo);

module.exports = { ErrorNegocio, rechazo, noEncontrado, prohibido, conflicto };
