let datos = null;
let resultadoActual = null;

const $ = (id) => document.getElementById(id);

const PAISES = ["Mexico", "EE.UU.", "Argentina", "Espana", "Peru"];

const ETIQUETAS_DECISION = {
  permitida: "Transaccion permitida",
  sospechosa: "Marcada como sospechosa",
  alerta: "Alerta generada",
  requiere_otp: "Requiere verificacion OTP",
  rechazada: "Transaccion rechazada"
};

function pedir(url, opciones) {
  return fetch(url, opciones).then((r) => r.json());
}

function enJSON(cuerpo) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo)
  };
}

function asignarOpciones(selector, opciones) {
  selector.innerHTML = "";
  opciones.forEach((o) => {
    const opt = document.createElement("option");
    opt.value = o.valor;
    opt.textContent = o.texto;
    selector.appendChild(opt);
  });
}

async function inicializar() {
  datos = await pedir("/api/datos");
  $("demoOtp").textContent = datos.otpDemo;

  asignarOpciones($("tarjeta"), datos.tarjetas.map((t) => {
    const cliente = datos.clientes.find((c) => c.id === t.clienteId);
    return { valor: t.numero, texto: t.numero + " - " + cliente.nombre };
  }));

  asignarOpciones($("pais"), PAISES.map((p) => ({ valor: p, texto: p })));

  asignarOpciones($("comercio"), datos.comercios.map((c) => ({
    valor: c.id,
    texto: c.nombre + " (" + c.categoria + (c.altoRiesgo ? " - ALTO RIESGO" : "") + ")"
  })));

  actualizarPaneles();
}

function obtenerCuerpoFormulario() {
  return {
    numeroTarjeta: $("tarjeta").value,
    monto: $("monto").value,
    pais: $("pais").value,
    hora: Number($("hora").value.split(":")[0]),
    codigoComercio: $("comercio").value
  };
}

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

function pintarResultado(resultado) {
  const contenedor = $("resultado");
  contenedor.innerHTML = "";

  if (resultado.error) {
    contenedor.innerHTML = '<p class="motivo">Error: ' + escapar(resultado.error) + "</p>";
    $("panelResultado").hidden = false;
    return;
  }

  const mala = resultado.decision === "rechazada";
  const clase = mala ? "rechazada" : resultado.decision;

  const insignia = document.createElement("span");
  insignia.className = "insignia " + clase;
  insignia.textContent = ETIQUETAS_DECISION[resultado.decision] || resultado.decision;
  contenedor.appendChild(insignia);

  if (resultado.reglas && resultado.reglas.length) {
    const titulo = document.createElement("p");
    titulo.className = "pista";
    titulo.textContent = "Evaluacion de reglas de negocio:";
    contenedor.appendChild(titulo);

    resultado.reglas.forEach((regla) => {
      const div = document.createElement("div");
      div.className = "regla";
      const punto = document.createElement("span");
      punto.className = "punto " + (regla.disparada ? "disparada" : "no-disparada");
      div.appendChild(punto);
      const texto = document.createElement("div");
      texto.className = "texto";
      texto.innerHTML = "<strong>" + escapar(regla.id + ": " + regla.nombre) + "</strong><br>" +
        "<span>" + escapar(regla.descripcion) + (regla.detalle ? " — " + escapar(regla.detalle) : "") + "</span>";
      div.appendChild(texto);
      contenedor.appendChild(div);
    });
  }

  const motivo = document.createElement("div");
  motivo.className = "motivo";
  motivo.textContent = resultado.motivo || "";
  contenedor.appendChild(motivo);
}

async function registrarTransaccion(cuerpo, omitirModal) {
  const resultado = await pedir("/api/transacciones", enJSON(cuerpo));
  resultadoActual = resultado;

  if (resultado.decision === "requiere_otp" && !omitirModal) {
    abrirModalOtp(resultado);
  } else {
    pintarResultado(resultado);
  }

  actualizarPaneles();
}

function abrirModalOtp(transaccion) {
  $("otpInput").value = "";
  $("modalOtp").hidden = false;
  setTimeout(() => $("otpInput").focus(), 50);
}

function cerrarModalOtp() {
  $("modalOtp").hidden = true;
}

async function simularRafaga() {
  const tarjeta = datos.tarjetas.find((t) => t.numero === $("tarjeta").value);
  const cliente = datos.clientes.find((c) => c.id === tarjeta.clienteId);
  const base = {
    numeroTarjeta: $("tarjeta").value,
    monto: 100,
    pais: cliente.paisHabitual,
    hora: 12,
    codigoComercio: "m4"
  };
  $("panelResultado").hidden = false;
  for (let i = 0; i < 7; i++) {
    await registrarTransaccion(base, true);
    await new Promise((r) => setTimeout(r, 60));
  }
  const ultima = resultadoActual;
  const div = document.createElement("div");
  div.className = "motivo";
  div.textContent = "Rafaga simulada de 7 transacciones en segundos. " +
    (ultima && ultima.decision === "rechazada" ? ultima.motivo : "La tarjeta no llego a bloquearse.");
  $("resultado").appendChild(div);
}

async function actualizarPaneles() {
  const tarjetas = await pedir("/api/tarjetas");
  const bitacora = await pedir("/api/bitacora");
  pintarTarjetas(tarjetas);
  pintarBitacora(bitacora);
}

function pintarTarjetas(lista) {
  const contenedor = $("tarjetas");
  contenedor.innerHTML = "";
  if (!lista.length) {
    contenedor.innerHTML = '<p class="vacio">Sin tarjetas.</p>';
    return;
  }
  lista.forEach((t) => {
    const div = document.createElement("div");
    div.className = "tarjeta-item";
    const fila = document.createElement("div");
    fila.className = "fila";
    const num = document.createElement("strong");
    num.textContent = t.numero;
    fila.appendChild(num);
    const ins = document.createElement("span");
    ins.className = "insignia " + t.estado;
    ins.textContent = t.estado;
    fila.appendChild(ins);
    div.appendChild(fila);
    const detalle = document.createElement("div");
    detalle.className = "detalle";
    detalle.textContent = t.cliente + " - pais habitual: " + t.paisHabitual +
      (t.estado === "bloqueada" ? " - se desbloquea: " + t.desbloqueaA : "");
    div.appendChild(detalle);
    contenedor.appendChild(div);
  });
}

function pintarBitacora(lista) {
  const contenedor = $("bitacora");
  contenedor.innerHTML = "";
  if (!lista.length) {
    contenedor.innerHTML = '<p class="vacio">Sin transacciones registradas.</p>';
    return;
  }
  lista.forEach((t) => {
    const div = document.createElement("div");
    div.className = "transaccion-item";
    const fila = document.createElement("div");
    fila.className = "fila";
    const info = document.createElement("strong");
    info.textContent = "$" + t.monto.toLocaleString("es-MX") + " USD";
    fila.appendChild(info);
    const ins = document.createElement("span");
    const clase = t.decision === "rechazada" ? "rechazada" : t.decision;
    ins.className = "insignia " + clase;
    ins.textContent = ETIQUETAS_DECISION[t.decision] || t.decision;
    fila.appendChild(ins);
    div.appendChild(fila);
    const detalle = document.createElement("div");
    detalle.className = "detalle";
    detalle.textContent = t.numeroTarjeta + " - " + t.clienteNombre + " en " + t.comercioNombre +
      " (" + t.comercioCategoria + ") - pais: " + t.pais + " - hora: " + String(t.hora).padStart(2, "0") +
      ":00 - reglas activadas: " + (t.reglasActivadas.length ? t.reglasActivadas.map((r) => r.id).join(", ") : "ninguna");
    const fecha = document.createElement("span");
    fecha.className = "fecha";
    fecha.textContent = new Date(t.fecha).toLocaleString("es-MX");
    detalle.appendChild(fecha);
    div.appendChild(detalle);
    contenedor.appendChild(div);
  });
}

$("formulario").addEventListener("submit", (e) => {
  e.preventDefault();
  registrarTransaccion(obtenerCuerpoFormulario(), false);
});

$("simularRafaga").addEventListener("click", simularRafaga);

$("confirmarOtp").addEventListener("click", async () => {
  const resultado = await pedir("/api/otp", enJSON({
    transaccionId: resultadoActual.id,
    codigo: $("otpInput").value
  }));
  cerrarModalOtp();
  pintarResultado(resultado);
  actualizarPaneles();
});

$("cancelarOtp").addEventListener("click", cerrarModalOtp);

inicializar();