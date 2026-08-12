const OTP_DEMO = "123456";

const LIMITE_MONTO_SOSPECHOSO = 5000;
const MAX_TRANSACCIONES_EN_VENTANA = 5;
const VENTANA_MINUTOS = 10;
const INICIO_NOCTURNO = 1;
const FIN_NOCTURNO = 5;

function regla1(transaccion, cliente) {
  const definicion = {
    id: "R1",
    nombre: "Monto alto en pais extranjero",
    descripcion: "IF monto > $5,000 AND pais != pais habitual THEN sospechosa"
  };
  if (transaccion.monto > LIMITE_MONTO_SOSPECHOSO && transaccion.pais !== cliente.paisHabitual) {
    return { ...definicion, disparada: true };
  } else {
    return { ...definicion, disparada: false };
  }
}

function regla2(sistema, transaccion) {
  const definicion = {
    id: "R2",
    nombre: "Rafaga de transacciones",
    descripcion: "IF mas de 5 transacciones de la misma tarjeta en menos de 10 minutos THEN bloquear tarjeta"
  };
  const cantidad = sistema.contarTransaccionesRecientes(transaccion.numeroTarjeta, VENTANA_MINUTOS);
  if (cantidad > MAX_TRANSACCIONES_EN_VENTANA) {
    return { ...definicion, disparada: true, detalle: cantidad + " transacciones en la ventana de " + VENTANA_MINUTOS + " minutos" };
  } else {
    return { ...definicion, disparada: false, detalle: cantidad + " transacciones en la ventana de " + VENTANA_MINUTOS + " minutos" };
  }
}

function regla3(transaccion, cliente) {
  const definicion = {
    id: "R3",
    nombre: "Actividad nocturna inusual",
    descripcion: "IF hora entre 1:00 a.m. y 5:00 a.m. AND cliente sin historial nocturno THEN alerta"
  };
  if (transaccion.hora >= INICIO_NOCTURNO && transaccion.hora < FIN_NOCTURNO && !cliente.historialNocturno) {
    return { ...definicion, disparada: true };
  } else {
    return { ...definicion, disparada: false };
  }
}

function regla4(transaccion, cliente, comercio) {
  const definicion = {
    id: "R4",
    nombre: "Comercio de alto riesgo",
    descripcion: "IF comercio de categoria alto riesgo AND monto > promedio historico THEN solicitar OTP"
  };
  if (comercio.altoRiesgo && transaccion.monto > cliente.promedioHistorico) {
    return { ...definicion, disparada: true };
  } else {
    return { ...definicion, disparada: false };
  }
}

function evaluarReglas(sistema, transaccion, cliente, comercio) {
  const reglas = [
    regla1(transaccion, cliente),
    regla2(sistema, transaccion),
    regla3(transaccion, cliente),
    regla4(transaccion, cliente, comercio)
  ];
  const activadas = reglas.filter((regla) => regla.disparada);
  return { reglas, activadas };
}

module.exports = { evaluarReglas, OTP_DEMO, LIMITE_MONTO_SOSPECHOSO, MAX_TRANSACCIONES_EN_VENTANA, VENTANA_MINUTOS };