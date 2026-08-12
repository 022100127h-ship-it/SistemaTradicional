const http = require("http");
const fs = require("fs");
const path = require("path");

const { crearTransaccion } = require("./src/transaccion.js");
const SistemaFraude = require("./src/sistema.js");
const { OTP_DEMO } = require("./src/reglas.js");

const PUERTO = process.env.PORT || 3000;
const DATOS = JSON.parse(fs.readFileSync(path.join(__dirname, "datos.json"), "utf8"));
const sistema = new SistemaFraude(DATOS);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function leerBody(req) {
  return new Promise((resolve, reject) => {
    let cuerpo = "";
    req.on("data", (chunk) => {
      cuerpo += chunk;
      if (cuerpo.length > 1e6) {
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(cuerpo ? JSON.parse(cuerpo) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function responder(res, codigo, objeto) {
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(objeto));
}

function servirEstatico(ruta, res) {
  const archivo = path.join(__dirname, "public", ruta === "/" ? "index.html" : ruta);
  fs.readFile(archivo, (error, datos) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No encontrado");
      return;
    }
    const ext = path.extname(archivo).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(datos);
  });
}

async function manejarRuta(req, res) {
  const url = new URL(req.url, "http://localhost");
  const ruta = url.pathname;

  if (req.method === "GET" && (ruta === "/" || ruta === "/styles.css" || ruta === "/app.js")) {
    return servirEstatico(ruta, res);
  }

  if (req.method === "GET" && ruta === "/api/datos") {
    return responder(res, 200, {
      clientes: DATOS.clientes,
      tarjetas: DATOS.tarjetas,
      comercios: DATOS.comercios,
      otpDemo: OTP_DEMO
    });
  }

  if (req.method === "GET" && ruta === "/api/tarjetas") {
    return responder(res, 200, sistema.estadoTarjetas());
  }

  if (req.method === "GET" && ruta === "/api/bitacora") {
    return responder(res, 200, sistema.bitacora());
  }

  if (req.method === "POST" && ruta === "/api/transacciones") {
    const body = await leerBody(req);
    if (
      !body.numeroTarjeta ||
      body.monto === undefined ||
      !body.pais ||
      body.hora === undefined ||
      !body.codigoComercio
    ) {
      return responder(res, 400, { error: "Faltan datos de la transaccion" });
    }
    const transaccion = crearTransaccion(body);
    const resultado = sistema.registrar(transaccion);
    return responder(res, resultado.error ? 400 : 200, resultado);
  }

  if (req.method === "POST" && ruta === "/api/otp") {
    const body = await leerBody(req);
    if (!body.transaccionId || !body.codigo) {
      return responder(res, 400, { error: "Faltan datos del OTP" });
    }
    const resultado = sistema.confirmarOtp(body.transaccionId, String(body.codigo));
    return responder(res, resultado.error ? 400 : 200, resultado);
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Ruta no encontrada");
}

const os = require("os");

function obtenerIPLocal() {
  const interfaces = os.networkInterfaces();
  for (const nombre in interfaces) {
    for (const red of interfaces[nombre]) {
      if (red.family === "IPv4" && !red.internal) {
        return red.address;
      }
    }
  }
  return "127.0.0.1";
}

const server = http.createServer((req, res) => {
  manejarRuta(req, res).catch((error) => {
    console.error(error);
    responder(res, 500, { error: "Error interno del servidor" });
  });
});

server.listen(PUERTO, "0.0.0.0", () => {
  console.log("Sistema de deteccion de fraude disponible en:");
  console.log("  Local:   http://localhost:" + PUERTO);
  console.log("  Red:     http://" + obtenerIPLocal() + ":" + PUERTO);
});