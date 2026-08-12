const { evaluarReglas, OTP_DEMO } = require("./reglas.js");

const TIEMPO_BLOQUEO_MS = 60 * 60 * 1000;

class SistemaFraude {
  constructor(datos) {
    this.datos = datos;
    this.transacciones = [];
    this.bloqueos = new Map();
  }

  buscarTarjeta(numeroTarjeta) {
    return this.datos.tarjetas.find((t) => t.numero === numeroTarjeta);
  }

  buscarCliente(clienteId) {
    return this.datos.clientes.find((c) => c.id === clienteId);
  }

  buscarComercio(codigoComercio) {
    return this.datos.comercios.find((c) => c.id === codigoComercio);
  }

  tarjetaBloqueada(numeroTarjeta) {
    const hasta = this.bloqueos.get(numeroTarjeta) || 0;
    return hasta > Date.now();
  }

  bloquearTarjeta(numeroTarjeta) {
    this.bloqueos.set(numeroTarjeta, Date.now() + TIEMPO_BLOQUEO_MS);
  }

  contarTransaccionesRecientes(numeroTarjeta, minutos) {
    const limite = Date.now() - minutos * 60 * 1000;
    return this.transacciones.filter(
      (t) => t.numeroTarjeta === numeroTarjeta && new Date(t.fecha).getTime() >= limite
    ).length;
  }

  registrar(transaccion) {
    const tarjeta = this.buscarTarjeta(transaccion.numeroTarjeta);
    if (!tarjeta) {
      return { error: "Tarjeta no registrada en el sistema" };
    }
    const cliente = this.buscarCliente(tarjeta.clienteId);
    if (!cliente) {
      return { error: "Cliente no encontrado" };
    }
    const comercio = this.buscarComercio(transaccion.codigoComercio);
    if (!comercio) {
      return { error: "Comercio no registrado en el sistema" };
    }

    if (this.tarjetaBloqueada(transaccion.numeroTarjeta)) {
      const registro = this.construirRegistro(transaccion, cliente, comercio, null);
      registro.decision = "rechazada";
      registro.estado = "rechazada";
      registro.motivo = "Tarjeta bloqueada temporalmente. La transaccion fue rechazada.";
      this.transacciones.push(registro);
      return registro;
    }

    const { reglas, activadas } = evaluarReglas(this, transaccion, cliente, comercio);
    const registro = this.construirRegistro(transaccion, cliente, comercio, { reglas, activadas });

    if (activadas.some((r) => r.id === "R2")) {
      this.bloquearTarjeta(transaccion.numeroTarjeta);
      registro.decision = "rechazada";
      registro.motivo = "Regla R2: mas de 5 transacciones con la misma tarjeta en menos de 10 minutos. " +
        "La tarjeta quedo bloqueada temporalmente.";
    } else if (activadas.some((r) => r.id === "R4")) {
      registro.decision = "requiere_otp";
      registro.motivo = "Regla R4: comercio de alto riesgo y monto superior al promedio historico. " +
        "Se solicita verificacion adicional (OTP).";
    } else if (activadas.some((r) => r.id === "R1")) {
      registro.decision = "sospechosa";
      registro.motivo = "Regla R1: monto mayor a $5,000 y pais distinto al habitual. " +
        "La transaccion fue marcada como sospechosa.";
    } else if (activadas.some((r) => r.id === "R3")) {
      registro.decision = "alerta";
      registro.motivo = "Regla R3: transaccion nocturna (1:00-5:00 a.m.) sin historial de compras nocturnas. " +
        "Se genero una alerta.";
    } else {
      registro.decision = "permitida";
      registro.motivo = "Ninguna regla de negocio se activo. Transaccion permitida.";
    }

    registro.estado = registro.decision;
    this.transacciones.push(registro);
    return registro;
  }

  construirRegistro(transaccion, cliente, comercio, evaluacion) {
    return {
      id: transaccion.id,
      numeroTarjeta: transaccion.numeroTarjeta,
      clienteNombre: cliente.nombre,
      monto: transaccion.monto,
      pais: transaccion.pais,
      hora: transaccion.hora,
      comercioNombre: comercio.nombre,
      comercioCategoria: comercio.categoria,
      fecha: transaccion.fecha,
      reglas: evaluacion ? evaluacion.reglas : [],
      reglasActivadas: evaluacion ? evaluacion.activadas : [],
      decision: "pendiente",
      motivo: "",
      estado: "pendiente"
    };
  }

  confirmarOtp(transaccionId, codigo) {
    const registro = this.transacciones.find(
      (t) => t.id === transaccionId && t.decision === "requiere_otp"
    );
    if (!registro) {
      return { error: "Transaccion pendiente de OTP no encontrada" };
    }
    if (codigo === OTP_DEMO) {
      registro.decision = "permitida";
      registro.estado = "permitida";
      registro.motivo = "Regla R4: OTP verificado correctamente. Transaccion permitida.";
      return registro;
    } else {
      registro.decision = "rechazada";
      registro.estado = "rechazada";
      registro.motivo = "Regla R4: codigo OTP incorrecto. Transaccion rechazada.";
      return registro;
    }
  }

  estadoTarjetas() {
    return this.datos.tarjetas.map((t) => {
      const cliente = this.buscarCliente(t.clienteId);
      const bloqueada = this.tarjetaBloqueada(t.numero);
      return {
        numero: t.numero,
        cliente: cliente.nombre,
        paisHabitual: cliente.paisHabitual,
        estado: bloqueada ? "bloqueada" : "activa",
        desbloqueaA: bloqueada ? new Date(this.bloqueos.get(t.numero)).toLocaleString("es-MX") : null
      };
    });
  }

  bitacora() {
    return this.transacciones.slice().reverse();
  }
}

module.exports = SistemaFraude;