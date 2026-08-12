function crearTransaccion({ numeroTarjeta, monto, pais, hora, codigoComercio }) {
  return {
    id: generarId(),
    numeroTarjeta,
    monto: Number(monto),
    pais,
    hora: Number(hora),
    codigoComercio,
    fecha: new Date().toISOString()
  };
}

function generarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

module.exports = { crearTransaccion, generarId };