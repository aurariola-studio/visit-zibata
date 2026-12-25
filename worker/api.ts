/**
 * La API de la guía. Hoy solo da identidad; los datos vienen después (ver docs/CUENTAS.md).
 *
 * Todo lo que sale de aquí es `Cache-Control: no-store`: son respuestas de una persona concreta y no
 * tienen nada que hacer en una caché compartida.
 *
 * Dos cosas que no hay y que conviene que se note: no hay endpoint de lectura de nada ajeno, y no
 * hay cookies. La identidad viaja en una cabecera que el navegador manda a propósito, no en algo que
 * se adjunte solo a cada petición.
 */
import { base64url, cumpleLaPrueba, digestDe } from '../src/lib/prueba-de-trabajo.ts'
import { type EntornoAcceso, puedeVerElPanel } from './acceso.ts'
import { fechaLocal } from './analitica.ts'
import { borrarNegocio } from './borrado.ts'
import { borrarCategoria } from './borrado-categoria.ts'
import { borrarGiro } from './borrado-giro.ts'
import { borrarPlaza } from './borrado-plaza.ts'
import { cambiarSlug } from './cambio-slug.ts'
import { LUGARES } from './catalogo.ts'
import { guardarCategorias } from './categorias.ts'
import { contenido, guardarFoto, guardarNegocio, TOPE_FOTO } from './contenido.ts'
import { ALTA, type Base, huella, nuevaCuenta, RESOLVER, secretoDe } from './cuenta.ts'
import { leerCuerpo, TOPE_POR_DEFECTO } from './cuerpo.ts'
import { quitarAjuste } from './edificios.ts'
import { APUNTE_EVENTO_VARIAS, agruparEventos, envioDe, MAXIMO_BYTES } from './eventos.ts'
import {
  ANADIR,
  CUANTOS_TIENE,
  cambioDe,
  EDAD_MINIMA_MS,
  MAXIMO_POR_CUENTA,
  MIOS,
  QUITAR,
} from './favoritos.ts'
import { guardarContorno } from './geometria-plaza.ts'
import type { EntornoGitHub } from './github.ts'
import { guardarImportacion, TOPE_DE_BYTES_CSV } from './importar.ts'
import { versionDelMapa } from './mapa.ts'
import {
  calificacionesDe,
  MARCAR_VISITA,
  MIS_NOTAS,
  MIS_VISITAS,
  OLVIDAR_VISITAS,
  PONER_NOTA,
  QUITAR_NOTA,
  visitasDe,
} from './marcas.ts'
import {
  COMPARTIDAS,
  desdeHace,
  diasDe,
  MAS_CALIFICADOS,
  MAS_GUARDADOS,
  origenPropio,
  POR_DIA,
  POR_IDIOMA,
  POR_PAGINA,
  RESUMEN,
} from './panel.ts'
import { crearPlaza } from './plaza-nueva.ts'
import { guardarPlaza } from './plazas.ts'
import {
  ANADIR_POR_VISITAR,
  CUANTOS_POR_VISITAR,
  MIS_POR_VISITAR,
  QUITAR_POR_VISITAR,
} from './por-visitar.ts'
import { descartarPr, retirarUltimo, verPr } from './pr.ts'
import {
  CONTEO_CORAZONES,
  CONTEO_NOTAS,
  type FilaCorazones,
  type FilaNotas,
  senalesDe,
} from './senales.ts'
import {
  ATENDER,
  GUARDAR,
  ID_DE_SUGERENCIA,
  SIN_ATENDER,
  sugerenciaDe,
  ULTIMAS,
} from './sugerencias.ts'
import { guardarVolumen } from './volumen-plaza.ts'

export interface EntornoApi extends EntornoAcceso, EntornoGitHub {
  ANALITICA?: Base
}

/** Un fallo que no es del usuario sino de la configuración o de GitHub. */
function falloDeContenido(error: unknown): Response {
  const mensaje = error instanceof Error ? error.message : String(error)
  console.error('[contenido]', mensaje)
  if (mensaje.includes('GITHUB_TOKEN') || mensaje.includes('GITHUB_REPO')) {
    return json({ error: 'El panel no tiene configurado el acceso a GitHub.' }, 503)
  }
  return json({ error: 'No se pudo guardar el contenido. Revisa el registro.' }, 500)
}

/** El texto como JSON, o `undefined` si no lo es. Quien llama ya rechaza lo que no reconoce. */
function cuerpoDe(texto: string): unknown {
  try {
    return JSON.parse(texto)
  } catch {
    return undefined
  }
}

/**
 * Cuántos bytes admite cada ruta de escritura. Sale del máximo legítimo de cada una, no del típico:
 * el de las visitas es cien lugares de setecientas treinta fechas, que es lo que sube un dispositivo
 * con dos años de historial en la primera sincronización. Una ruta que no está aquí admite el
 * tope por defecto.
 */
const TOPES_DE_CUERPO: Record<string, number> = {
  '/api/evento': MAXIMO_BYTES,
  '/api/visitas': 1_300_000,
  '/api/panel/contenido/negocio': 128 * 1024,
  // El CSV va dentro de un JSON: las comillas y los saltos de línea se escapan y lo agrandan.
  '/api/panel/contenido/importar': TOPE_DE_BYTES_CSV * 2,
  '/api/panel/contenido/pr/retirar': 4 * 1024,
  '/api/panel/contenido/pr/descartar': 4 * 1024,
  '/api/panel/contenido/negocio/borrar': 4 * 1024,
  '/api/panel/contenido/negocio/slug': 4 * 1024,
  '/api/panel/contenido/plaza': 16 * 1024,
  '/api/panel/contenido/plaza/borrar': 4 * 1024,
  '/api/panel/contenido/plaza/contorno': 16 * 1024,
  '/api/panel/contenido/edificio': 4 * 1024,
  '/api/panel/contenido/plaza/volumen': 4 * 1024,
  '/api/panel/contenido/plaza/nueva': 16 * 1024,
  '/api/panel/contenido/plaza/slug': 4 * 1024,
  '/api/panel/contenido/categoria/slug': 4 * 1024,
  '/api/panel/contenido/categorias': 128 * 1024,
  '/api/panel/contenido/categoria/borrar': 4 * 1024,
  '/api/panel/contenido/giro/borrar': 4 * 1024,
  '/api/panel/contenido/foto': Math.ceil(TOPE_FOTO * 1.5),
}

/** Cuánto vive en memoria del isolate el conteo público antes de volver a preguntarle a la base. */
const VIDA_DE_SENALES_MS = 60_000
const senalesGuardadas = new WeakMap<object, { hasta: number; cuerpo: string }>()

const CABECERAS_DE_SENALES = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=300',
}

const json = (datos: unknown, estado = 200, cache = 'no-store'): Response =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  })

/** La cuenta de quien hace esta petición, o `null` si no trae una credencial que exista. */
export async function cuentaDe(peticion: Request, base: Base): Promise<string | null> {
  const secreto = secretoDe(peticion.headers)
  if (!secreto) return null
  const fila = await base
    .prepare(RESOLVER)
    .bind('dispositivo', await huella(secreto))
    .first<{ cuenta_id: string }>()
  return fila?.cuenta_id ?? null
}

/**
 * Atiende `/api/*`, o devuelve `null` si la ruta no es suya (y entonces se sirve el archivo).
 *
 * Devolver `null` en vez de un 404 es lo que deja convivir la API con los 232 archivos del sitio sin
 * que ninguna de las dos tenga que saber de la otra.
 */
export async function atenderApi(peticion: Request, entorno: EntornoApi): Promise<Response | null> {
  const ruta = new URL(peticion.url).pathname
  if (!ruta.startsWith('/api/')) return null

  // Sin base no hay identidad posible. Se dice, en vez de fallar de una forma rara.
  if (!entorno.ANALITICA) return json({ error: 'sin base de datos' }, 503)

  /*
   * Las escrituras del panel pasan por Access y por el origen ANTES de leer una sola línea del
   * cuerpo: quien no es de la casa no hace que el Worker baje seis megas de una foto. Cada
   * manejador repite las dos comprobaciones, a propósito (ninguno depende de que esta se mantenga).
   */
  if (peticion.method === 'POST' && ruta.startsWith('/api/panel/')) {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
  }

  /*
   * El cuerpo de toda escritura se lee aquí, una sola vez y con tope en bytes, antes de la prueba de
   * trabajo y de la cuenta: ninguna ruta baja a memoria más de lo que le toca, venga o no
   * `Content-Length`. Los manejadores de abajo solo interpretan el texto.
   */
  let texto = ''
  if (peticion.method === 'POST') {
    const leido = await leerCuerpo(peticion, TOPES_DE_CUERPO[ruta] ?? TOPE_POR_DEFECTO)
    if (leido === null) {
      if (ruta === '/api/evento') return new Response(null, { status: 413 })
      if (ruta === '/api/panel/contenido/foto') {
        return json({ error: 'La foto es demasiado grande; el navegador debe reducirla.' }, 413)
      }
      return json({ error: 'cuerpo demasiado grande' }, 413)
    }
    texto = leido
  }

  /*
   * Los eventos de uso (ver worker/eventos.ts). No piden cuenta ni miran quién los manda: ni la
   * credencial ni el user agent ni la IP entran en la cuenta, y lo que se guarda es un contador por
   * día. Responde 204 aunque no haya nada que guardar o la tabla no exista todavía: contar es lo
   * accesorio, y quien lo envía (un `sendBeacon`) ni siquiera lee la respuesta.
   */
  if (ruta === '/api/evento' && peticion.method === 'POST') {
    let cuerpo: unknown
    try {
      cuerpo = JSON.parse(texto)
    } catch {
      return new Response(null, { status: 400 })
    }
    const envio = envioDe(cuerpo)
    if (!envio) return new Response(null, { status: 400 })
    if (envio.eventos.length > 0) {
      const fecha = fechaLocal(new Date())
      try {
        // Los eventos idénticos de un envío se juntan: una escritura por evento distinto, con su cuenta.
        await entorno.ANALITICA.batch(
          agruparEventos(envio.eventos).map(({ evento, veces }) =>
            (entorno.ANALITICA as Base)
              .prepare(APUNTE_EVENTO_VARIAS)
              .bind(fecha, evento.tipo, evento.destino, evento.detalle, envio.idioma, veces),
          ),
        )
      } catch (error) {
        console.error('[eventos]', error)
      }
    }
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }

  /*
   * El alta. El secreto lo trae el navegador, no lo reparte el servidor, porque es él quien tuvo que
   * buscarlo hasta que su huella empezó por ceros (ver src/lib/prueba-de-trabajo.ts). Aquí solo se
   * comprueba, que es un hash.
   *
   * Que cada prueba valga una sola vez sale gratis: la huella es la clave primaria de `credencial`,
   * así que repetir un secreto ya usado choca contra el índice y no crea nada. Sin tabla de sellos,
   * sin caducidades y sin limpieza periódica.
   */
  if (ruta === '/api/cuenta' && peticion.method === 'POST') {
    const secreto = secretoDe(peticion.headers)
    if (!secreto) return json({ error: 'falta el secreto' }, 400)
    const digest = await digestDe(secreto)
    if (!cumpleLaPrueba(digest)) return json({ error: 'prueba de trabajo no válida' }, 403)
    const sujeto = base64url(digest)
    const id = nuevaCuenta()
    const ahora = new Date().toISOString()
    try {
      await entorno.ANALITICA.batch([
        entorno.ANALITICA.prepare(ALTA[0]).bind(id, ahora),
        entorno.ANALITICA.prepare(ALTA[1]).bind('dispositivo', sujeto, id, ahora),
      ])
    } catch {
      // Casi siempre es la huella repetida, que es la prueba reutilizada. No se distingue a propósito:
      // decir cuál de los dos fue solo le sirve a quien lo está intentando.
      return json({ error: 'no se pudo crear la cuenta' }, 409)
    }
    return json({ ok: true }, 201)
  }

  if (ruta === '/api/cuenta' && peticion.method === 'GET') {
    const cuenta = await cuentaDe(peticion, entorno.ANALITICA)
    return cuenta ? json({ cuenta }) : json({ error: 'sin cuenta' }, 401)
  }

  /*
   * El conteo público. Es lo único de esta API que no lleva identidad y lo único que se cachea: lo
   * pide cada visita y cambia despacio, así que cinco minutos de caché en el navegador ahorran casi
   * todas las consultas sin que nadie note el retraso.
   *
   * Sin `caches.default`: es una extensión de Cloudflare que obligaría a traer sus tipos enteros, y
   * a esta escala una consulta por visita a D1 no se nota (el plan gratuito da millones al día).
   */
  if (ruta === '/api/senales' && peticion.method === 'GET') {
    const ahora = Date.now()
    const guardado = senalesGuardadas.get(entorno.ANALITICA)
    if (guardado && guardado.hasta > ahora) {
      return new Response(guardado.cuerpo, { headers: CABECERAS_DE_SENALES })
    }
    const limite = new Date(ahora - EDAD_MINIMA_MS).toISOString()
    const [corazones, notas] = await Promise.all([
      entorno.ANALITICA.prepare(CONTEO_CORAZONES).bind(limite).all<FilaCorazones>(),
      entorno.ANALITICA.prepare(CONTEO_NOTAS).bind(limite).all<FilaNotas>(),
    ])
    // Solo cuentan los lugares del catálogo: lo que ya hubiera en la base sobre un slug inventado ni
    // entra en el divisor ni en la media con la que se calibra el resto.
    const delCatalogo = <T extends { lugar: string }>(filas: T[]): T[] =>
      filas.filter((fila) => LUGARES.has(fila.lugar))
    const cuerpo = JSON.stringify(
      senalesDe(delCatalogo(corazones.results ?? []), delCatalogo(notas.results ?? [])),
    )
    senalesGuardadas.set(entorno.ANALITICA, { hasta: ahora + VIDA_DE_SENALES_MS, cuerpo })
    return new Response(cuerpo, { headers: CABECERAS_DE_SENALES })
  }

  /*
   * Las sugerencias. No piden cuenta: mandar un recado no es guardar algo tuyo, y pedir identidad
   * para avisar de un horario mal puesto seria pedir mas de lo que hace falta. Lo que las frena es
   * la prueba de trabajo del sello, y que el sello sea unico hace que cada una valga una vez.
   */
  if (ruta === '/api/sugerencia' && peticion.method === 'POST') {
    const sugerencia = sugerenciaDe(cuerpoDe(texto))
    if (!sugerencia) return json({ error: 'sugerencia no valida' }, 400)
    if (!cumpleLaPrueba(await digestDe(sugerencia.sello))) {
      return json({ error: 'prueba de trabajo no valida' }, 403)
    }
    try {
      await entorno.ANALITICA.prepare(GUARDAR)
        .bind(
          nuevaCuenta(),
          new Date().toISOString(),
          sugerencia.quien,
          sugerencia.lugar,
          sugerencia.mensaje,
          sugerencia.contacto,
          base64url(await digestDe(sugerencia.sello)),
        )
        .run()
    } catch {
      // Casi siempre es el sello repetido. No se distingue: decirlo solo le sirve a quien insiste.
      return json({ error: 'no se pudo guardar' }, 409)
    }
    return json({ ok: true }, 201)
  }

  /*
   * Marcar una sugerencia como atendida. Es la única escritura del panel, y por eso lleva dos cosas
   * que las lecturas no necesitan: la puerta de Access y la comprobación de que la petición salió de
   * esta misma página (ver `origenPropio`).
   */
  const atender = ruta.match(/^\/api\/panel\/sugerencias\/([A-Za-z0-9_-]+)$/)
  if (atender && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    const id = atender[1] as string
    if (!ID_DE_SUGERENCIA.test(id)) return json({ error: 'identificador no válido' }, 400)
    try {
      await entorno.ANALITICA.prepare(ATENDER).bind(id).run()
    } catch (error) {
      console.error('[panel]', error)
      return json({ error: 'no se pudo guardar' }, 500)
    }
    const pendientes = await entorno.ANALITICA.prepare(SIN_ATENDER).first<{ total: number }>()
    return json({ ok: true, sinAtender: pendientes?.total ?? 0 })
  }

  /*
   * El contenido comercial. La lectura llena el formulario; la escritura valida y manda el cambio a
   * una rama con PR, nunca a producción. Las dos repiten las dos puertas del panel: Access y que la
   * petición salga de esta misma página.
   */
  if (ruta === '/api/panel/contenido' && peticion.method === 'GET') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    try {
      return json(await contenido(entorno))
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  if (ruta === '/api/panel/contenido/negocio' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarNegocio(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // La PR del panel: verla, retirar su último cambio o descartarla (ver worker/pr.ts).
  if (ruta === '/api/panel/contenido/pr' && peticion.method === 'GET') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    try {
      return json(await verPr(entorno))
    } catch (error) {
      return falloDeContenido(error)
    }
  }
  // ¿Hay una versión de Overture más nueva que la del mapa? Solo lee; ver worker/mapa.ts.
  if (ruta === '/api/panel/mapa/version' && peticion.method === 'GET') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    try {
      return json(await versionDelMapa(entorno))
    } catch (error) {
      return falloDeContenido(error)
    }
  }
  for (const [rutaPr, accion] of [
    ['/api/panel/contenido/pr/retirar', retirarUltimo],
    ['/api/panel/contenido/pr/descartar', descartarPr],
  ] as const) {
    if (ruta === rutaPr && peticion.method === 'POST') {
      if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
      if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
      try {
        const resultado = await accion(entorno, cuerpoDe(texto))
        return json(resultado, resultado.ok ? 200 : 400)
      } catch (error) {
        return falloDeContenido(error)
      }
    }
  }

  // Carga masiva de locales desde un CSV, en dos pasos (ver worker/importar.ts).
  if (ruta === '/api/panel/contenido/importar' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarImportacion(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Editar una plaza: si cambia lo que se ve, primero responde con el impacto (ver worker/plazas.ts).
  if (ruta === '/api/panel/contenido/plaza' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarPlaza(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Borrar va en dos pasos (impacto y confirmación) por la misma ruta; ver worker/borrado.ts.
  if (ruta === '/api/panel/contenido/negocio/borrar' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await borrarNegocio(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Cambiar la dirección de un negocio o de una plaza, en dos pasos; ver worker/cambio-slug.ts.
  for (const [rutaCambio, tipo] of [
    ['/api/panel/contenido/negocio/slug', 'place'],
    ['/api/panel/contenido/plaza/slug', 'plaza'],
    ['/api/panel/contenido/categoria/slug', 'category'],
  ] as const) {
    if (ruta === rutaCambio && peticion.method === 'POST') {
      if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
      if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
      try {
        const resultado = await cambiarSlug(entorno, tipo, cuerpoDe(texto))
        return json(resultado, resultado.ok ? 200 : 400)
      } catch (error) {
        return falloDeContenido(error)
      }
    }
  }

  // Lo mismo para una plaza vacía; ver worker/borrado-plaza.ts.
  if (ruta === '/api/panel/contenido/plaza/borrar' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await borrarPlaza(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Crear una plaza (inactiva, con su procedencia); ver worker/plaza-nueva.ts.
  if (ruta === '/api/panel/contenido/plaza/nueva' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await crearPlaza(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // El contorno de una plaza, con vista de impacto; ver worker/geometria-plaza.ts.
  if (ruta === '/api/panel/contenido/plaza/contorno' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarContorno(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Quitar un ajuste de edificio, con vista previa; ver worker/edificios.ts.
  if (ruta === '/api/panel/contenido/edificio' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await quitarAjuste(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // El volumen provisional de una plaza, con vista previa; ver worker/volumen-plaza.ts.
  if (ruta === '/api/panel/contenido/plaza/volumen' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarVolumen(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Lo mismo para una categoría sin locales; ver worker/borrado-categoria.ts.
  if (ruta === '/api/panel/contenido/categoria/borrar' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await borrarCategoria(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  // Lo mismo para un giro suelto que ningún local usa; ver worker/borrado-giro.ts.
  if (ruta === '/api/panel/contenido/giro/borrar' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await borrarGiro(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  if (ruta === '/api/panel/contenido/categorias' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      const resultado = await guardarCategorias(entorno, cuerpoDe(texto))
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  /*
   * Una foto viaja en base64 y se queda por debajo de los seis megas. El tope en bytes ya se aplicó
   * arriba, antes de leer el cuerpo entero: una imagen de un móvil sin reducir no debería llegar aquí.
   */
  if (ruta === '/api/panel/contenido/foto' && peticion.method === 'POST') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    if (!origenPropio(peticion)) return json({ error: 'origen no permitido' }, 403)
    try {
      let cuerpo: unknown
      try {
        cuerpo = JSON.parse(texto)
      } catch {
        return json({ error: 'El cuerpo de la foto no es JSON.' }, 400)
      }
      const resultado = await guardarFoto(entorno, cuerpo)
      return json(resultado, resultado.ok ? 200 : 400)
    } catch (error) {
      return falloDeContenido(error)
    }
  }

  /*
   * El panel privado. Va antes de la identidad porque no la usa: quien entra aquí ya pasó por
   * Cloudflare Access, que es otra puerta y no la de las cuentas anónimas (ver worker/panel.ts).
   */
  if (ruta === '/api/panel' && peticion.method === 'GET') {
    if (!(await puedeVerElPanel(peticion, entorno))) return json({ error: 'sin permiso' }, 403)
    const url = new URL(peticion.url)
    const dias = diasDe(url)
    const desde = desdeHace(dias)
    const consulta = <T>(sql: string) =>
      (entorno.ANALITICA as Base).prepare(sql).bind(desde).all<T>()

    const [resumen, porDia, porPagina, porIdioma, compartidas, guardados, calificados] =
      await Promise.all([
        entorno.ANALITICA.prepare(RESUMEN).bind(desde).first<Record<string, number>>(),
        consulta<{ fecha: string; visitas: number }>(POR_DIA),
        consulta<{ ruta: string; idioma: string; visitas: number }>(POR_PAGINA),
        consulta<{ idioma: string; visitas: number }>(POR_IDIOMA),
        consulta<{ ruta: string; veces: number }>(COMPARTIDAS),
        entorno.ANALITICA.prepare(MAS_GUARDADOS).all<{ lugar: string; corazones: number }>(),
        entorno.ANALITICA.prepare(MAS_CALIFICADOS).all<{ lugar: string; notas: number }>(),
      ])
    const sugerencias = await entorno.ANALITICA.prepare(ULTIMAS).all<Record<string, unknown>>()
    const pendientes = await entorno.ANALITICA.prepare(SIN_ATENDER).first<{ total: number }>()

    return json({
      dias,
      desde,
      resumen: resumen ?? {},
      porDia: porDia.results ?? [],
      porPagina: porPagina.results ?? [],
      porIdioma: porIdioma.results ?? [],
      compartidas: compartidas.results ?? [],
      guardados: guardados.results ?? [],
      calificados: calificados.results ?? [],
      sugerencias: sugerencias.results ?? [],
      sinAtender: pendientes?.total ?? 0,
    })
  }

  // A partir de aquí hace falta cuenta.
  const cuenta = await cuentaDe(peticion, entorno.ANALITICA)

  if (ruta === '/api/favoritos' && peticion.method === 'GET') {
    if (!cuenta) return json({ lugares: [] })
    const filas = await entorno.ANALITICA.prepare(MIOS).bind(cuenta).all<{ lugar_id: string }>()
    return json({ lugares: (filas.results ?? []).map((fila) => fila.lugar_id) })
  }

  if (ruta === '/api/favoritos' && peticion.method === 'POST') {
    if (!cuenta) return json({ error: 'sin cuenta' }, 401)
    const cambio = cambioDe(cuerpoDe(texto))
    if (!cambio) return json({ error: 'cambio no válido' }, 400)

    if (cambio.anadir.length > 0) {
      const tiene = await entorno.ANALITICA.prepare(CUANTOS_TIENE)
        .bind(cuenta)
        .first<{ total: number }>()
      if ((tiene?.total ?? 0) + cambio.anadir.length > MAXIMO_POR_CUENTA) {
        return json({ error: 'demasiados favoritos' }, 409)
      }
    }

    const ahora = new Date().toISOString()
    try {
      await entorno.ANALITICA.batch([
        ...cambio.anadir.map((lugar) =>
          (entorno.ANALITICA as Base).prepare(ANADIR).bind(cuenta, lugar, ahora),
        ),
        ...cambio.quitar.map((lugar) =>
          (entorno.ANALITICA as Base).prepare(QUITAR).bind(cuenta, lugar),
        ),
      ])
    } catch {
      return json({ error: 'no se pudo guardar' }, 500)
    }
    return json({ ok: true })
  }

  /*
   * Las estrellas. Mismo patrón que los favoritos y misma promesa: lo que entra aquí alimenta el
   * orden de todos a través del empuje, y la media no vuelve a salir por ninguna ruta de esta API.
   */
  if (ruta === '/api/calificaciones' && peticion.method === 'GET') {
    if (!cuenta) return json({ notas: {} })
    const filas = await entorno.ANALITICA.prepare(MIS_NOTAS)
      .bind(cuenta)
      .all<{ lugar_id: string; estrellas: number }>()
    // Sin prototipo: un `lugar_id` llamado `constructor` o `__proto__` no puede tocar lo heredado.
    const notas: Record<string, number> = Object.create(null)
    for (const fila of filas.results ?? []) notas[fila.lugar_id] = fila.estrellas
    return json({ notas })
  }

  if (ruta === '/api/calificaciones' && peticion.method === 'POST') {
    if (!cuenta) return json({ error: 'sin cuenta' }, 401)
    const cambio = calificacionesDe(cuerpoDe(texto))
    if (!cambio) return json({ error: 'cambio no válido' }, 400)
    const ahora = new Date().toISOString()
    try {
      await entorno.ANALITICA.batch(
        Object.entries(cambio.notas).map(([lugar, estrellas]) =>
          estrellas === null
            ? (entorno.ANALITICA as Base).prepare(QUITAR_NOTA).bind(cuenta, lugar)
            : (entorno.ANALITICA as Base).prepare(PONER_NOTA).bind(cuenta, lugar, estrellas, ahora),
        ),
      )
    } catch {
      return json({ error: 'no se pudo guardar' }, 500)
    }
    return json({ ok: true })
  }

  /*
   * Las visitas. No alimentan ninguna señal pública: están para que el historial propio sobreviva a
   * un cambio de dispositivo. Se manda la lista entera de cada lugar y no un incremento, porque así
   * no hay nada que conciliar cuando dos dispositivos han marcado días distintos.
   */
  if (ruta === '/api/visitas' && peticion.method === 'GET') {
    if (!cuenta) return json({ fechas: {} })
    const filas = await entorno.ANALITICA.prepare(MIS_VISITAS)
      .bind(cuenta)
      .all<{ lugar_id: string; fecha: string }>()
    const fechas: Record<string, string[]> = Object.create(null)
    for (const fila of filas.results ?? []) {
      const lista = fechas[fila.lugar_id] ?? []
      lista.push(fila.fecha)
      fechas[fila.lugar_id] = lista
    }
    for (const lista of Object.values(fechas)) lista.sort()
    return json({ fechas })
  }

  if (ruta === '/api/visitas' && peticion.method === 'POST') {
    if (!cuenta) return json({ error: 'sin cuenta' }, 401)
    const cambio = visitasDe(cuerpoDe(texto))
    if (!cambio) return json({ error: 'cambio no válido' }, 400)
    try {
      await entorno.ANALITICA.batch(
        Object.entries(cambio.fechas).flatMap(([lugar, fechas]) => [
          // Se reemplaza el lugar entero: desmarcar el mismo día tiene que poder borrar una fecha.
          (entorno.ANALITICA as Base).prepare(OLVIDAR_VISITAS).bind(cuenta, lugar),
          ...(fechas ?? []).map((fecha) =>
            (entorno.ANALITICA as Base).prepare(MARCAR_VISITA).bind(cuenta, lugar, fecha),
          ),
        ]),
      )
    } catch {
      return json({ error: 'no se pudo guardar' }, 500)
    }
    return json({ ok: true })
  }

  /*
   * Por visitar. Privada del todo: no alimenta ninguna señal ni ningún conteo, solo se guarda para que
   * no se pierda al cambiar de dispositivo. Mismo patrón y mismos topes que los corazones.
   */
  if (ruta === '/api/por-visitar' && peticion.method === 'GET') {
    if (!cuenta) return json({ lugares: [] })
    const filas = await entorno.ANALITICA.prepare(MIS_POR_VISITAR)
      .bind(cuenta)
      .all<{ lugar_id: string }>()
    return json({ lugares: (filas.results ?? []).map((fila) => fila.lugar_id) })
  }

  if (ruta === '/api/por-visitar' && peticion.method === 'POST') {
    if (!cuenta) return json({ error: 'sin cuenta' }, 401)
    const cambio = cambioDe(cuerpoDe(texto))
    if (!cambio) return json({ error: 'cambio no válido' }, 400)

    if (cambio.anadir.length > 0) {
      const tiene = await entorno.ANALITICA.prepare(CUANTOS_POR_VISITAR)
        .bind(cuenta)
        .first<{ total: number }>()
      if ((tiene?.total ?? 0) + cambio.anadir.length > MAXIMO_POR_CUENTA) {
        return json({ error: 'demasiados por visitar' }, 409)
      }
    }

    const ahora = new Date().toISOString()
    try {
      await entorno.ANALITICA.batch([
        ...cambio.anadir.map((lugar) =>
          (entorno.ANALITICA as Base).prepare(ANADIR_POR_VISITAR).bind(cuenta, lugar, ahora),
        ),
        ...cambio.quitar.map((lugar) =>
          (entorno.ANALITICA as Base).prepare(QUITAR_POR_VISITAR).bind(cuenta, lugar),
        ),
      ])
    } catch {
      return json({ error: 'no se pudo guardar' }, 500)
    }
    return json({ ok: true })
  }

  return json({ error: 'no existe' }, 404)
}
