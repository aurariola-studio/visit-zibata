-- Visitas de la guía. Se aplica con `npm run analitica:crear` (ver docs/DESPLIEGUE.md).
--
-- Una fila por día, ruta e idioma, con un contador. No hay tabla de eventos ni de personas: nunca
-- existe una fila que diga "alguien hizo algo", solo "esta página se abrió N veces este día".
--
-- La clave primaria es la que hace posible el UPSERT de worker/analitica.ts, y de paso impide que
-- se dupliquen filas si dos visitas llegan a la vez.
CREATE TABLE IF NOT EXISTS visitas (
  fecha  TEXT    NOT NULL,            -- AAAA-MM-DD, hora de Querétaro
  ruta   TEXT    NOT NULL,            -- /lugar/tomassa
  idioma TEXT    NOT NULL,            -- es | en
  cuenta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, ruta, idioma)
);

-- Para la consulta de siempre: "lo más visitado del último mes".
CREATE INDEX IF NOT EXISTS visitas_por_fecha ON visitas (fecha);

-- Las veces que se pegó un enlace de la guía en algún sitio.
--
-- No es tráfico y por eso no está en `visitas`: una vista previa la pide el servidor de WhatsApp (o
-- de Telegram, o de Slack) para dibujar la tarjeta, la pide aunque nadie toque el enlace, y contarla
-- como visita inflaría el número con peticiones que nadie vio. Lo que sí dice es que alguien
-- compartió esa página, que es una señal distinta y hasta ahora se tiraba a la basura.
--
-- Es un piso, no una cuenta: algunas apps repiten la petición, otras no previsualizan, y cada una
-- se identifica a su manera. Dice la tendencia, no la cifra exacta.
CREATE TABLE IF NOT EXISTS comparticiones (
  fecha  TEXT NOT NULL,
  ruta   TEXT NOT NULL,
  cuenta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, ruta)
);

-- Lo que la gente hace dentro de la guía, contado.
--
-- Es la misma promesa que `visitas`: un contador por día, nunca un registro por evento. Cada fila dice
-- "el 5 de octubre, la ficha de tomassa se abrió 12 veces desde la aplicación, en español". No hay
-- identificador, ni cuenta, ni texto libre: `tipo` es una lista cerrada, `destino` es el id de un lugar,
-- de una zona o de una categoría del catálogo (nunca su slug, que en 68 locales es otro) o una palabra
-- de la lista de su tipo, y `detalle` solo existe en
-- las salidas (a dónde: maps, web, whatsapp… y maps-zona, "Cómo llegar" a una zona; antes del 2026-12-02
-- las zonas usaban maps y las filas de `intercepta` quedaron mezcladas con las de su local). Lo que no está en la lista no se guarda
-- (ver worker/eventos.ts).
--
-- `origen` lo apunta el servidor al servir una página: la clase de la que llegó la entrada (buscador,
-- redes, mensajeria, directo, otro). Se guarda la clase, nunca el sitio ni la dirección.
--
-- Los clics de salida son intención, no visita al local.
CREATE TABLE IF NOT EXISTS eventos (
  fecha   TEXT    NOT NULL,            -- AAAA-MM-DD, hora de Querétaro
  tipo    TEXT    NOT NULL,            -- ficha | salida | compartir | busqueda | filtro | mapa | idioma | origen
  destino TEXT    NOT NULL,            -- id de lugar, de zona o de categoría, o una palabra de la lista
  detalle TEXT    NOT NULL DEFAULT '', -- solo en las salidas
  idioma  TEXT    NOT NULL,            -- es | en
  cuenta  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, tipo, destino, detalle, idioma)
);

CREATE INDEX IF NOT EXISTS eventos_por_fecha ON eventos (fecha);

-- Las sugerencias de "Contacto".
--
-- No cuelgan de ninguna cuenta a proposito: mandar un recado no es guardar algo tuyo, y obligar a
-- crear identidad para avisar de un horario mal puesto seria pedir mas de lo que hace falta. Lo
-- unico que se guarda de quien escribe es lo que escribio y, si quiso, un contacto para responderle.
--
-- `sello` es la huella de la prueba de trabajo que costo mandarla (la huella, no el secreto), y es
-- UNIQUE: esa sola columna hace que cada prueba valga una vez, sin tabla aparte ni caducidades (el
-- mismo arreglo que ya usa `credencial`).
--
-- `atendida` la mueve el panel (POST /api/panel/sugerencias/:id, tras Access y la comprobacion de
-- origen), y al atender se borra `contacto`. El panel lista primero las pendientes, asi que una
-- racha de recados nuevos no esconde las viejas.
CREATE TABLE IF NOT EXISTS sugerencia (
  id       TEXT PRIMARY KEY,
  creada   TEXT NOT NULL,
  quien    TEXT NOT NULL,   -- 'vecino' | 'negocio' | 'otro'
  lugar    TEXT NOT NULL,   -- lo que escribio, no un identificador del catalogo
  mensaje  TEXT NOT NULL,
  contacto TEXT NOT NULL,   -- vacio si no quiso dejarlo
  atendida INTEGER NOT NULL DEFAULT 0,
  sello    TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS sugerencia_por_fecha ON sugerencia (creada DESC);
