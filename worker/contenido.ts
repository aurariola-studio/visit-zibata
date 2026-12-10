/**
 * El contenido comercial visto y editado desde el panel.
 *
 * Lee los tres archivos de `data/commercial` (o los carga del bundle en desarrollo), valida el
 * cambio con los mismos esquemas que el build y lo manda a una rama con PR. No hay una segunda
 * fuente: lo que se edita aquí es lo que publica la guía después de fusionar.
 *
 * Las decisiones que no son obvias:
 *
 *  - **`id` y `slug` no se editan aquí.** El id nunca cambia. El slug es la URL de la ficha y cambiarlo
 *    pide una redirección: tiene su propio paso en `cambio-slug.ts`. En un local nuevo se derivan del
 *    nombre y se comprueba que no choquen.
 *  - **Los campos derivados de la plaza se recalculan.** `placeIds` y `categories` no se escriben
 *    a mano: se sincronizan con los locales, igual que hace `data:validate --fix`.
 *  - **La verificación no se actualiza sola.** Guardar una errata no afirma nada: la fecha y las fuentes
 *    solo cambian con evidencia declarada (la casilla "Lo comprobé yo" o una URL nueva). Ver `verificacion.ts`.
 *  - **El diff se mantiene pequeño.** Se reemplaza solo el local tocado y los campos derivados de
 *    su plaza, en vez de volver a serializar todo el archivo desde los objetos de Zod.
 */

import { z } from 'zod'
import categoriasJson from '../data/commercial/categories.json' with { type: 'json' }
import lugaresJson from '../data/commercial/places.json' with { type: 'json' }
import plazasJson from '../data/commercial/plazas.json' with { type: 'json' }
import redirectsJson from '../data/commercial/redirects.json' with { type: 'json' }
import ajustesJson from '../data/geographic/ajustes-edificios.json' with { type: 'json' }
import extent from '../data/geographic/extent.json' with { type: 'json' }
import volumenesJson from '../data/geographic/volumenes-plaza.json' with { type: 'json' }
import { type AjusteEdificio, leerAjustes } from '../src/data/ajustes-edificios.ts'
import type { ClaseDeLugar } from '../src/data/puntos.ts'
import { esPunto } from '../src/data/puntos.ts'
import {
  type CommercialDataset,
  syncPlazaDerivedFields,
  validateRelations,
  validateTranslations,
} from '../src/data/relations.ts'
import { FIELD_SOURCE_PATTERN, NOMBRE_DE_PORTADA } from '../src/data/rules.ts'
import {
  CategoriesFileSchema,
  PlaceSchema,
  PlacesFileSchema,
  PlazasFileSchema,
  UnitSchema,
} from '../src/data/schemas.ts'
import { TITULOS_RESERVADOS } from '../src/data/titulos-reservados.ts'
import { leerVolumenes, type VolumenesPlazaFile } from '../src/data/volumenes-plaza.ts'
import { ANCHOS_DE_VARIANTE } from '../src/lib/image-variants.ts'
import type { Category, Photo, Place, Sector } from '../src/types/domain.ts'
import { fechaLocal } from './analitica.ts'
import {
  type EntornoGitHub,
  existeArchivo,
  leerArchivo,
  type Publicacion,
  prAbierta,
  publicar,
  ramaDe,
} from './github.ts'
import { slugDe, unico } from './slug.ts'
import { SUFIJO_TITULO, TOPE_TITULO } from './titulos.ts'
import { EntradaVerificacionSchema, resolverVerificacion } from './verificacion.ts'

/** Lo que manda el formulario. Los nombres van en español porque son los de la interfaz. */
export const EntradaNegocioSchema = z.object({
  /** Vacío al crear. Con valor, es el local que se edita. */
  id: z.string().trim().optional(),
  nombre: z
    .string()
    .trim()
    .min(1, 'El nombre no puede ir vacío')
    .max(160)
    // El nombre va al título y al JSON-LD: sin saltos ni espacios dobles.
    .transform((valor) => valor.replace(/\s+/g, ' ')),
  plazaId: z.string().trim().min(1, 'Elige una plaza'),
  giros: z
    .array(z.string().trim().min(1))
    .min(1, 'Elige al menos un giro')
    .max(3, 'El tope son tres giros'),
  /** Las dos o ninguna: las cadenas grandes van sin descripción. */
  descripcionEs: z.string().trim().max(2000),
  descripcionEn: z.string().trim().max(2000),
  telefono: z.string().trim().max(40).optional().default(''),
  sitio: z.string().trim().max(500).optional().default(''),
  instagram: z.string().trim().max(500).optional().default(''),
  facebook: z.string().trim().max(500).optional().default(''),
  whatsapp: z.string().trim().max(300).optional().default(''),
  /*
   * TikTok y los enlaces de reparto no llevan valor por omisión, a diferencia de los de arriba: ausente
   * conserva el que ya había y vacío lo borra. Así un cliente que no los conoce no vacía los de 93 locales.
   */
  tiktok: z.string().trim().max(500).optional(),
  rappi: z.string().trim().max(500).optional(),
  uberEats: z.string().trim().max(500).optional(),
  didiFood: z.string().trim().max(500).optional(),
  googleMapsUri: z.string().trim().max(500).optional().default(''),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  horario: z.record(z.string(), z.array(z.string())).nullable().optional(),
  /** Dónde está dentro de la plaza (edificio, planta, locales). `null` lo quita; omitido conserva el que hubiera (el CSV no lo trae). */
  interior: UnitSchema.nullable().optional(),
  /** `null` limpia el cierre; omitido conserva el que hubiera. */
  cierre: z
    .strictObject({
      motivo: z.enum(['remodelacion', 'vacaciones', 'traspaso']),
      desde: z.iso.date(),
    })
    .nullable()
    .optional(),
  /** El orden de esta lista es el orden de la galería; la primera es la portada. */
  fotos: z
    .array(
      z.strictObject({
        src: z.string().trim().min(1).max(300),
        alt: z.string().trim().min(1, 'Cada foto necesita texto alternativo').max(300),
      }),
    )
    .max(20)
    .optional(),
  activo: z.boolean().optional().default(true),
  /** Ausente = no se toca la procedencia. Un local nuevo la necesita (ver `verificacion.ts`). */
  verificacion: EntradaVerificacionSchema.optional(),
})

/** Lo que manda el formulario de fotos: la imagen ya viene reducida desde el navegador. */
export const EntradaFotoSchema = z.strictObject({
  id: z.string().trim().min(1, 'Falta el negocio'),
  archivo: z.string().trim().max(160).optional().default(''),
  alt: z.string().trim().min(1, 'El texto alternativo es obligatorio').max(300),
  ancho: z.number().int().positive().max(6000),
  alto: z.number().int().positive().max(6000),
  placeholder: z.string().regex(/^#[0-9a-f]{6}$/, 'El color de relleno no es válido'),
  /** Base64 sin el prefijo `data:`. */
  datos: z.string().min(1),
})

/**
 * El tope de una foto ya reducida en el navegador. Cuatro megas dejan sitio a una foto de 1600 px
 * con calidad alta y mantienen el cuerpo por debajo del límite del Worker y de la API de GitHub.
 */
export const TOPE_FOTO = 4 * 1024 * 1024

/** El formato se decide por los bytes, no por la extensión que diga el archivo. */
export function formatoDeImagen(bytes: Uint8Array): 'webp' | 'jpg' | 'png' | null {
  if (bytes.length < 12) return null
  const texto = (inicio: number, fin: number) => String.fromCharCode(...bytes.slice(inicio, fin))
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'webp'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes[0] === 0x89 && texto(1, 4) === 'PNG') return 'png'
  return null
}

/** Bytes a base64 canónico, por trozos para no desbordar la pila con una foto grande. */
export function base64DeBytes(bytes: Uint8Array): string {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binario)
}
export function bytesDeBase64(datos: string): Uint8Array | null {
  const limpio = datos.replace(/\s/g, '')
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(limpio) || limpio.length % 4 !== 0) return null
  try {
    const binario = atob(limpio)
    const bytes = new Uint8Array(binario.length)
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

export interface PlazaResumen {
  id: string
  slug: string
  name: string
  description: { es: string; en?: string } | null
  address: string | null
  coordinates: { lat: number; lng: number }
  googleMapsUri?: string
  active: boolean
  comingSoon?: boolean
  clase: ClaseDeLugar
}

export interface ResultadoContenido {
  ref: string
  seco: boolean
  pr: Publicacion | null
  categories: Category[]
  plazas: PlazaResumen[]
  places: Place[]
  /** Los ajustes de edificios del mapa; `valido: false` si el archivo no pasa el esquema (no se edita desde el panel). */
  edificios: { valido: boolean; ajustes: AjusteEdificio[] }
  /** Los sectores que agrupan las categorías; ausente si el archivo todavía no los declara. */
  sectors?: Sector[]
  /** El volumen provisional de las plazas; `null` si el archivo falta o no pasa el esquema (no se edita). */
  volumenes: VolumenesPlazaFile | null
}

export interface NegocioGuardado {
  id: string
  nombre: string
  nuevo: boolean
}

/**
 * Los archivos que puede tener una foto de un local, relativos a la raíz del repositorio. Son candidatos:
 * quien los borra comprueba antes cuáles existen. Solo cuenta una foto que cuelga de la carpeta del propio
 * local (`images/places/<id>/`); cualquier otra ruta no se toca, porque no es nuestra.
 */
export function archivosDeFoto(placeId: string, foto: { src: string }): string[] {
  const carpeta = `images/places/${placeId}/`
  if (!foto.src.startsWith(carpeta) || foto.src.slice(carpeta.length).includes('/')) return []
  const sinExtension = foto.src.replace(/\.[a-z0-9]+$/i, '')
  const nombre = foto.src.slice(carpeta.length)
  return [
    `public/${foto.src}`,
    `data/commercial/photos-src/${placeId}/${nombre}`,
    ...(['webp', 'avif'] as const).flatMap((formato) => [
      `public/${sinExtension}.${formato}`,
      ...ANCHOS_DE_VARIANTE.map((ancho) => `public/${sinExtension}-${ancho}.${formato}`),
    ]),
  ].filter((ruta, i, todas) => todas.indexOf(ruta) === i)
}

export type PreparadoFoto =
  | { ok: true; foto: Photo; lugares: Record<string, unknown> }
  | { ok: false; problemas: string[] }

/**
 * Valida una foto ya reducida y la deja lista para el commit. El archivo se guarda dos veces a
 * propósito: el original en `photos-src` para que `images:optimize` pueda generar variantes y AVIF
 * más adelante, y la copia que sirve la guía en `public/images/places`.
 */
export function prepararFoto(
  dataset: CommercialDataset,
  crudo: Cargado['crudo'],
  entrada: z.infer<typeof EntradaFotoSchema>,
  hoy: string,
): PreparadoFoto {
  const place = dataset.places.find((fila) => fila.id === entrada.id)
  if (!place) return { ok: false, problemas: ['Ese negocio ya no existe.'] }

  const bytes = bytesDeBase64(entrada.datos)
  if (!bytes) return { ok: false, problemas: ['La foto no llegó como base64 válido.'] }
  if (bytes.length > TOPE_FOTO) {
    return {
      ok: false,
      problemas: [`La foto pesa ${Math.round(bytes.length / 1024)} KB; el tope son 4096 KB.`],
    }
  }
  const formato = formatoDeImagen(bytes)
  if (!formato) {
    return { ok: false, problemas: ['El archivo no es una imagen WebP, JPEG o PNG.'] }
  }

  // Una sola foto por local, siempre con el mismo nombre: el del archivo que mandó la persona no cuenta.
  if (place.photos.length > 0) {
    return {
      ok: false,
      problemas: [
        'Este negocio ya tiene su foto de portada. Quítala, guarda el negocio y sube la nueva.',
      ],
    }
  }
  const src = `images/places/${place.id}/${NOMBRE_DE_PORTADA}.${formato}`
  const foto: Photo = {
    src,
    alt: entrada.alt,
    width: entrada.ancho,
    height: entrada.alto,
    placeholder: entrada.placeholder,
  }

  const placesCrudos = (crudo.places.places as Record<string, unknown>[] | undefined) ?? []
  const indice = placesCrudos.findIndex((fila) => String(fila.id) === place.id)
  if (indice < 0) return { ok: false, problemas: ['El negocio no está en places.json.'] }
  const placesNuevos = placesCrudos.map((fila, posicion) =>
    posicion === indice
      ? {
          ...fila,
          photos: [...((fila.photos as unknown[] | undefined) ?? []), foto],
        }
      : fila,
  )
  const lugares = { ...crudo.places, updatedAt: hoy, places: placesNuevos }
  const revisado = PlacesFileSchema.safeParse(lugares)
  if (!revisado.success) {
    return {
      ok: false,
      problemas: revisado.error.issues.map(
        (problema) => `${problema.path.join('.') || 'datos'}: ${problema.message}`,
      ),
    }
  }
  return { ok: true, foto, lugares }
}

export type ResultadoFoto =
  | {
      ok: true
      seco: boolean
      pr: Publicacion | null
      mensaje: string
      foto: Photo | null
    }
  | { ok: false; problemas: string[] }

/** Sube una foto: la valida y la manda a la misma rama con PR que el resto del contenido. */
export async function guardarFoto(
  entorno: EntornoGitHub & { PANEL_ABIERTO?: string },
  cuerpo: unknown,
): Promise<ResultadoFoto> {
  const entrada = EntradaFotoSchema.safeParse(cuerpo)
  if (!entrada.success) {
    return {
      ok: false,
      problemas: entrada.error.issues.map(
        (problema) => `${problema.path.join('.') || 'datos'}: ${problema.message}`,
      ),
    }
  }

  const cargado = await cargar(entorno)
  const hoy = fechaLocal(new Date())
  const preparado = prepararFoto(cargado.dataset, cargado.crudo, entrada.data, hoy)
  if (!preparado.ok) return preparado

  const negocio = cargado.dataset.places.find((fila) => fila.id === entrada.data.id)
  if (cargado.seco) {
    return {
      ok: true,
      seco: true,
      pr: null,
      mensaje: 'Foto validada. En desarrollo no se guarda el archivo.',
      foto: null,
    }
  }

  const bytes = bytesDeBase64(entrada.data.datos)
  if (!bytes) return { ok: false, problemas: ['La foto no llegó como base64 válido.'] }
  const nombre = preparado.foto.src.split('/').pop() ?? 'foto'
  const contenido = base64DeBytes(bytes)

  const pr = await publicar(
    entorno,
    [
      {
        ruta: `data/commercial/photos-src/${entrada.data.id}/${nombre}`,
        contenido,
        codificacion: 'base64',
      },
      {
        ruta: `public/${preparado.foto.src}`,
        contenido,
        codificacion: 'base64',
      },
      {
        ruta: 'data/commercial/places.json',
        contenido: `${JSON.stringify(preparado.lugares, null, 2)}\n`,
      },
    ],
    `Panel: foto en "${negocio?.name ?? entrada.data.id}"`,
  )

  return {
    ok: true,
    seco: false,
    pr,
    mensaje: 'Foto enviada a la PR.',
    foto: preparado.foto,
  }
}

export type ResultadoGuardado =
  | {
      ok: true
      seco: boolean
      pr: Publicacion | null
      mensaje: string
      negocio: NegocioGuardado
      avisos: string[]
    }
  | { ok: false; problemas: string[] }

export type Crudo = Record<string, unknown> & { [clave: string]: unknown }

export interface Cargado {
  ref: string
  seco: boolean
  pr: Publicacion | null
  /** `redirects` falta en una rama que se abrió antes de que existiera el archivo. */
  crudo: {
    categories: Crudo
    plazas: Crudo
    places: Crudo
    redirects?: Crudo
    /** `data/geographic/ajustes-edificios.json`; falta en una rama anterior a su creación. */
    ajustesEdificios?: Crudo
    /** `data/geographic/volumenes-plaza.json`; falta en una rama anterior a su creación. */
    volumenesPlaza?: Crudo
  }
  dataset: CommercialDataset
}

const ENLACES_VACIOS = {
  website: null,
  instagram: null,
  facebook: null,
  tiktok: null,
  whatsapp: null,
  rappi: null,
  uberEats: null,
  didiFood: null,
}

/**
 * Los slugs e ids ya borrados o abandonados de un tipo (locales o plazas): uno nuevo no puede heredar
 * sus marcas ni competir con su redirección. Cada tipo tiene su propio espacio de nombres.
 */
export const slugsRedirigidos = (
  crudo: Cargado['crudo'],
  tipo: 'place' | 'plaza' = 'place',
): string[] =>
  (
    (crudo.redirects?.redirects as
      | { kind?: unknown; id?: unknown; slug?: unknown }[]
      | undefined) ?? []
  )
    .filter((fila) => fila.kind === tipo || fila.kind === `${tipo}-slug`)
    .flatMap((fila) =>
      [fila.slug, fila.id].filter((valor): valor is string => typeof valor === 'string'),
    )

const [oeste, sur, este, norte] = extent.areaBbox as [number, number, number, number]
export const LIMITES = { west: oeste, south: sur, east: este, north: norte }
/** El anillo exterior del contorno de Zibatá: dentro de él tiene que caer el contorno de una plaza. */
export const CONTORNO_DE_ZIBATA: number[][] =
  (extent.boundary as { coordinates: number[][][] }).coordinates[0] ?? []

const local = (): Cargado['crudo'] => ({
  categories: categoriasJson as unknown as Crudo,
  plazas: plazasJson as unknown as Crudo,
  places: lugaresJson as unknown as Crudo,
  redirects: redirectsJson as unknown as Crudo,
  ajustesEdificios: ajustesJson as unknown as Crudo,
  volumenesPlaza: volumenesJson as unknown as Crudo,
})

function datasetDe(crudo: Cargado['crudo']): CommercialDataset {
  const archivoCategorias = CategoriesFileSchema.parse(crudo.categories)
  return {
    ...(archivoCategorias.sectors && { sectors: archivoCategorias.sectors }),
    categories: archivoCategorias.categories,
    plazas: PlazasFileSchema.parse(crudo.plazas).plazas,
    places: PlacesFileSchema.parse(crudo.places).places,
  }
}

/**
 * Los datos de trabajo: los del bundle en desarrollo, o los de GitHub cuando hay testigo. Si hay
 * una PR abierta se lee su rama, para no pisar un cambio anterior que aún no se ha fusionado.
 */
export async function cargar(
  entorno: EntornoGitHub & { PANEL_ABIERTO?: string },
): Promise<Cargado> {
  if (!entorno.GITHUB_TOKEN) {
    if (entorno.PANEL_ABIERTO !== 'si') throw new Error('falta GITHUB_TOKEN')
    const crudo = local()
    return { ref: 'local', seco: true, pr: null, crudo, dataset: datasetDe(crudo) }
  }

  const pr = await prAbierta(entorno)
  const ref = pr ? ramaDe(entorno) : 'main'
  const [categorias, plazas, lugares, redirecciones, ajustes, volumenes] = await Promise.all([
    leerArchivo(entorno, 'data/commercial/categories.json', ref),
    leerArchivo(entorno, 'data/commercial/plazas.json', ref),
    leerArchivo(entorno, 'data/commercial/places.json', ref),
    leerArchivo(entorno, 'data/commercial/redirects.json', ref),
    leerArchivo(entorno, 'data/geographic/ajustes-edificios.json', ref),
    leerArchivo(entorno, 'data/geographic/volumenes-plaza.json', ref),
  ])
  if (!categorias || !plazas || !lugares) {
    throw new Error(`faltan los archivos de contenido en ${ref}`)
  }
  const crudo = {
    categories: JSON.parse(categorias) as Crudo,
    plazas: JSON.parse(plazas) as Crudo,
    places: JSON.parse(lugares) as Crudo,
    ...(redirecciones ? { redirects: JSON.parse(redirecciones) as Crudo } : {}),
    ...(ajustes ? { ajustesEdificios: JSON.parse(ajustes) as Crudo } : {}),
    ...(volumenes ? { volumenesPlaza: JSON.parse(volumenes) as Crudo } : {}),
  }
  return { ref, seco: false, pr, crudo, dataset: datasetDe(crudo) }
}

/** Lo que el panel necesita para listar y editar. */
export async function contenido(
  entorno: EntornoGitHub & { PANEL_ABIERTO?: string },
): Promise<ResultadoContenido> {
  const cargado = await cargar(entorno)
  return {
    ref: cargado.ref,
    seco: cargado.seco,
    pr: cargado.pr,
    categories: cargado.dataset.categories,
    plazas: cargado.dataset.plazas.map(
      ({
        id,
        slug,
        name,
        description,
        address,
        coordinates,
        googleMapsUri,
        tipo,
        geometry,
        active,
        comingSoon,
        verification,
        clase,
      }) => ({
        id,
        slug,
        name,
        description,
        address,
        coordinates,
        googleMapsUri,
        // El panel tiene que saber que es un punto de interés: no lleva contorno ni página.
        tipo,
        // El contorno viaja al panel para poder editarlo: son unos cientos de bytes por plaza.
        geometry,
        active,
        comingSoon,
        verification,
        // Decide la dirección web de la zona.
        clase,
      }),
    ),
    places: cargado.dataset.places,
    ...(cargado.dataset.sectors && { sectors: cargado.dataset.sectors }),
    edificios: leerAjustes(cargado.crudo.ajustesEdificios),
    volumenes: (() => {
      const leido = leerVolumenes(cargado.crudo.volumenesPlaza)
      return leido.valido ? leido.archivo : null
    })(),
  }
}

/** Un teléfono en E.164. Si son diez dígitos se asume México; si no, se deja que el esquema decida. */
function telefonoDe(valor: string): string | null {
  const limpio = valor.replace(/[\s().-]/g, '')
  if (!limpio) return null
  if (limpio.startsWith('+')) return limpio
  const digitos = limpio.replace(/\D/g, '')
  if (digitos.length === 10) return `+52${digitos}`
  if (digitos.length === 12 && digitos.startsWith('52')) return `+${digitos}`
  return `+${digitos}`
}

const urlDe = (valor: string): string | null => (valor ? valor : null)

/** WhatsApp es un teléfono o, en una cuenta de empresa, un enlace: el enlace no pasa por `telefonoDe`, que lo convertiría en un número roto. */
const whatsappDe = (valor: string): string | null =>
  valor.startsWith('https://') ? valor : telefonoDe(valor)

/** Día ausente = no se sabe; lista vacía = cerrado. Una cadena vacía del formulario es "no se sabe". */
function horarioDe(
  horario: Record<string, string[]> | null | undefined,
  conservar: { note?: string; byClasses?: true; byAppointment?: true; paidAccess?: true } = {},
): Record<string, string[] | string | boolean> | null {
  // La nota del horario y las marcas de "por clases", "con cita" y "de pago" no tienen campo en el formulario:
  // se conservan, porque perderlas es perder un dato.
  const fijo: Record<string, string | boolean> = {}
  if (conservar.note) fijo.note = conservar.note
  if (conservar.byClasses) fijo.byClasses = true
  if (conservar.byAppointment) fijo.byAppointment = true
  if (conservar.paidAccess) fijo.paidAccess = true
  if (!horario) return Object.keys(fijo).length > 0 ? fijo : null
  const salida: Record<string, string[] | string | boolean> = { ...fijo }
  for (const [dia, rangos] of Object.entries(horario)) {
    const limpios = rangos.map((rango) => rango.trim()).filter(Boolean)
    if (limpios.length > 0 || rangos.length === 0) salida[dia] = limpios
  }
  return Object.keys(salida).length > 0 ? salida : null
}

/** Arma el objeto completo y lo valida. Los campos que el formulario no toca se conservan. */
function construir(
  entrada: z.infer<typeof EntradaNegocioSchema>,
  existente: Place | undefined,
  ids: Set<string>,
  hoy: string,
): { place?: Place; problemas?: string[] } {
  /*
   * El orden de `giros` no es decorativo: el primero decide el icono de la ficha y la prioridad en
   * la búsqueda. El formulario manda la lista ya ordenada y se respeta tal cual.
   */
  const problemasDeGiros: string[] = []
  const pedidos = [...new Set(entrada.giros)]
  if (pedidos.length !== entrada.giros.length) {
    problemasDeGiros.push('Hay un giro repetido.')
  }
  if (pedidos.length > 3) {
    problemasDeGiros.push('El tope son tres giros.')
  }
  const giros = pedidos.slice(0, 3)
  if (problemasDeGiros.length > 0) return { problemas: problemasDeGiros }

  if ((entrada.lat == null) !== (entrada.lng == null)) {
    return { problemas: ['Indica las dos coordenadas o ninguna'] }
  }

  if (Boolean(entrada.descripcionEs) !== Boolean(entrada.descripcionEn)) {
    return { problemas: ['Escribe la descripción en español y en inglés, o ninguna'] }
  }

  if (entrada.cierre && entrada.cierre.desde > hoy) {
    return { problemas: ['El cierre temporal no puede empezar en el futuro.'] }
  }

  /*
   * Las fotos se suben antes que el negocio, así que aquí solo se reordena la galería y se corrige
   * el texto alternativo. Un `src` que ya no exista se rechaza: adivinarlo sería pisar otra foto.
   */
  let photos = existente?.photos ?? []
  if (entrada.fotos) {
    const disponibles = new Map(photos.map((foto) => [foto.src, foto]))
    const vistas = new Set<string>()
    const problemasDeFotos: string[] = []
    const elegidas = []
    for (const foto of entrada.fotos) {
      const previa = disponibles.get(foto.src)
      if (!previa) {
        problemasDeFotos.push(`La foto "${foto.src}" ya no existe; recarga el panel.`)
        continue
      }
      if (vistas.has(foto.src)) {
        problemasDeFotos.push('Hay una foto repetida en la galería.')
        continue
      }
      vistas.add(foto.src)
      elegidas.push({ ...previa, alt: foto.alt })
    }
    if (problemasDeFotos.length > 0) return { problemas: problemasDeFotos }
    photos = elegidas
  }

  const id = existente?.id ?? unico(slugDe(entrada.nombre), ids)
  /*
   * La procedencia no se fabrica: sin evidencia nueva declarada (la casilla o una URL), editar no toca
   * `verification`. Un local nuevo, o uno que se hace visible sin un estado que lo publique, la exige.
   */
  const previa = existente?.verification
  const declarada = entrada.verificacion ?? {
    comprobadoPorMi: false,
    fuentes: (previa?.sources ?? []).filter((fuente) => !FIELD_SOURCE_PATTERN.test(fuente)),
    confianza: previa?.confidence ?? 'medium',
  }
  const resuelta = resolverVerificacion({
    previa,
    entrada: declarada,
    hoy,
    visible: entrada.activo,
    promover: true,
  })
  if (!resuelta.ok) return { problemas: resuelta.problemas }
  const verification = resuelta.verification

  const place = {
    id,
    slug: existente?.slug ?? id,
    name: entrada.nombre,
    plazaId: entrada.plazaId,
    giros,
    description: entrada.descripcionEs
      ? { es: entrada.descripcionEs, en: entrada.descripcionEn }
      : null,
    hours: horarioDe(entrada.horario, {
      note: existente?.hours?.note,
      byClasses: existente?.hours?.byClasses,
      byAppointment: existente?.hours?.byAppointment,
      paidAccess: existente?.hours?.paidAccess,
    }),
    location:
      entrada.lat != null && entrada.lng != null ? { lat: entrada.lat, lng: entrada.lng } : null,
    googleMapsUri: urlDe(entrada.googleMapsUri),
    googlePlaceId: existente?.googlePlaceId ?? null,
    phone: telefonoDe(entrada.telefono),
    photos,
    links: {
      ...(existente?.links ?? ENLACES_VACIOS),
      website: urlDe(entrada.sitio),
      instagram: urlDe(entrada.instagram),
      facebook: urlDe(entrada.facebook),
      whatsapp: whatsappDe(entrada.whatsapp),
      // Ausente conserva el que ya había (el `...existente.links` de arriba); vacío lo borra.
      ...(entrada.tiktok !== undefined && { tiktok: urlDe(entrada.tiktok) }),
      ...(entrada.rappi !== undefined && { rappi: urlDe(entrada.rappi) }),
      ...(entrada.uberEats !== undefined && { uberEats: urlDe(entrada.uberEats) }),
      ...(entrada.didiFood !== undefined && { didiFood: urlDe(entrada.didiFood) }),
    },
    // `null` lo quita, omitido conserva el que hubiera.
    ...(entrada.interior === null
      ? {}
      : entrada.interior
        ? { unit: entrada.interior }
        : existente?.unit
          ? { unit: existente.unit }
          : {}),
    active: entrada.activo,
    // `null` lo quita, `undefined` conserva el que hubiera: el formulario decide, no una heurística.
    ...(entrada.cierre === null
      ? {}
      : entrada.cierre
        ? { cierre: entrada.cierre }
        : existente?.cierre
          ? { cierre: existente.cierre }
          : {}),
    verification,
  }

  const revisado = PlaceSchema.safeParse(place)
  if (!revisado.success) {
    return {
      problemas: revisado.error.issues.map(
        (problema) => `${problema.path.join('.') || 'datos'}: ${problema.message}`,
      ),
    }
  }
  return { place: revisado.data }
}

export type Preparado =
  | {
      ok: true
      place: Place
      nuevo: boolean
      lugares: Record<string, unknown>
      plazas: Record<string, unknown>
      avisos: string[]
      /** Fotos que estaban en la galería y ya no: al guardar se borran también sus archivos. */
      fotosQuitadas: Photo[]
    }
  | { ok: false; problemas: string[] }

/**
 * La parte pura: valida el formulario, arma el local y deja los dos archivos listos. Va aparte de
 * la red para poder probarla sin GitHub y para que la publicación no mezcle validación y commit.
 */
export function prepararNegocio(
  dataset: CommercialDataset,
  crudo: Cargado['crudo'],
  cuerpo: unknown,
  hoy: string,
): Preparado {
  const entrada = EntradaNegocioSchema.safeParse(cuerpo)
  if (!entrada.success) {
    return {
      ok: false,
      problemas: entrada.error.issues.map(
        (problema) => `${problema.path.join('.') || 'datos'}: ${problema.message}`,
      ),
    }
  }

  const existente = entrada.data.id
    ? dataset.places.find((place) => place.id === entrada.data.id)
    : undefined
  if (entrada.data.id && !existente) {
    return { ok: false, problemas: ['Ese negocio ya no existe'] }
  }
  /*
   * Un local nuevo nace visible. `active: false` es la baja definitiva de uno que ya existía: crear uno
   * así sería guardar un registro del que no se sabe nada (nunca se publicaría y quedaría `uncertain`).
   * Si no se sabe si el local existe, todavía no se puede añadir.
   */
  if (!existente && !entrada.data.activo) {
    return {
      ok: false,
      problemas: [
        'activo: Un local nuevo se crea visible en la guía. Si todavía no sabes si existe, no se puede añadir.',
      ],
    }
  }

  // También los slugs: un id nuevo no debe chocar con la URL de un local existente.
  const ids = new Set([
    ...dataset.places.flatMap((place) => [place.id, place.slug]),
    ...slugsRedirigidos(crudo),
  ])
  const construido = construir(entrada.data, existente, ids, hoy)
  if (!construido.place) {
    return { ok: false, problemas: construido.problemas ?? ['No se pudo armar el negocio'] }
  }
  const place = construido.place

  const places = existente
    ? dataset.places.map((actual) => (actual.id === place.id ? place : actual))
    : [...dataset.places, place]
  const plazas = syncPlazaDerivedFields({ ...dataset, places })
  const conPlazas: CommercialDataset = { ...dataset, places, plazas }
  const asuntos = [...validateRelations(conPlazas, LIMITES), ...validateTranslations(conPlazas)]
  const problemas = asuntos
    .filter((asunto) => asunto.level === 'error')
    .map((asunto) => asunto.message)

  /*
   * El prerender exige títulos y descripciones distintos. El título de una ficha es el nombre, y
   * cuando se repite en la misma plaza no hay zona que lo distinga; la descripción se desambigua
   * por zona, así que solo choca dentro de la misma plaza. Dos cadenas en plazas distintas sí
   * pueden compartir nombre y descripción: el contexto ya las separa.
   */
  const normalizar = (valor: string): string =>
    valor.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
  const plazaActiva = (id: string): boolean =>
    dataset.plazas.find((plaza) => plaza.id === id)?.active === true
  if (place.active && plazaActiva(place.plazaId)) {
    const visibles = dataset.places.filter(
      (fila) =>
        fila.id !== place.id &&
        fila.active &&
        fila.plazaId === place.plazaId &&
        plazaActiva(fila.plazaId),
    )
    const nombre = normalizar(place.name)
    const mismoNombre = visibles.find((fila) => normalizar(fila.name) === nombre)
    if (mismoNombre) {
      problemas.push(
        `Ya hay un local activo con el nombre "${mismoNombre.name}" en esta plaza; la ficha y el título se repetirían.`,
      )
    }
    // El prerender recorta la descripción; dos textos distintos a partir del carácter 161 dejan
    // el mismo metadato. Se comparan ya recortados.
    const recorte = (valor: string): string => normalizar(valor).slice(0, 160)
    const descripcionEs = recorte(place.description?.es ?? '')
    const descripcionEn = recorte(place.description?.en ?? '')
    // Sin descripción no hay texto que repetir; el prerender distingue esas fichas por el nombre.
    const mismaDescripcion =
      place.description &&
      visibles.find(
        (fila) =>
          recorte(fila.description?.es ?? '') === descripcionEs ||
          recorte(fila.description?.en ?? '') === descripcionEn,
      )
    if (mismaDescripcion) {
      problemas.push(
        `La descripción coincide con la de "${mismaDescripcion.name}" en esta plaza; los metadatos de las dos fichas se repetirían.`,
      )
    }

    const plaza = dataset.plazas.find((fila) => fila.id === place.plazaId)
    // El prerender pone la zona en el título cuando el nombre se repite en cualquier plaza, no
    // solo en la misma. El título con zona es más largo y también tiene que caber.
    const visiblesGlobal = dataset.places.filter(
      (fila) => fila.id !== place.id && fila.active && plazaActiva(fila.plazaId),
    )
    const nombreRepetido = visiblesGlobal.some((fila) => normalizar(fila.name) === nombre)
    const titulos =
      nombreRepetido && plaza && !esPunto(plaza)
        ? [
            `${place.name} en ${plaza.name}${SUFIJO_TITULO}`,
            `${place.name} in ${plaza.name}${SUFIJO_TITULO}`,
          ]
        : [`${place.name}${SUFIJO_TITULO}`]
    for (const titulo of titulos) {
      if (titulo.length > TOPE_TITULO) {
        problemas.push(
          `El nombre no cabe en el título de la página: ${titulo.length} de ${TOPE_TITULO} caracteres.`,
        )
      }
    }
    // La ficha de una plaza usa el mismo patrón de título que la de un local. Un local llamado
    // como una plaza, o con su descripción, deja dos páginas con el mismo metadato.
    const tituloReservado = TITULOS_RESERVADOS.find((titulo) => normalizar(titulo) === nombre)
    if (tituloReservado) {
      problemas.push(
        `El nombre coincide con el de la página de información "${tituloReservado}"; los títulos se repetirían.`,
      )
    }
    // Un punto de interés suele llamarse como su negocio y no tiene página: no cuenta.
    const zonas = dataset.plazas.filter((fila) => !esPunto(fila))
    const plazaMismoNombre = zonas.find((fila) => normalizar(fila.name) === nombre)
    if (plazaMismoNombre) {
      problemas.push(
        `El nombre coincide con el de la plaza "${plazaMismoNombre.name}"; los títulos de las dos páginas se repetirían.`,
      )
    }
    const plazaMismaDescripcion =
      place.description &&
      zonas.find(
        (fila) =>
          recorte(fila.description?.es ?? '') === descripcionEs ||
          recorte(fila.description?.en ?? '') === descripcionEn,
      )
    if (plazaMismaDescripcion) {
      problemas.push(
        `La descripción coincide con la de la plaza "${plazaMismaDescripcion.name}"; los metadatos de las dos páginas se repetirían.`,
      )
    }
  }

  if (problemas.length > 0) return { ok: false, problemas }

  // Solo los avisos de este local. El dataset tiene avisos propios que no vienen a cuento al
  // editar un negocio, y devolverlos todos convertiría el formulario en un muro.
  const avisos = asuntos
    .filter((asunto) => asunto.level === 'warning' && asunto.id === place.id)
    .map((asunto) => asunto.message)

  /*
   * El archivo se escribe desde el JSON crudo y se reemplaza solo la entrada tocada. Serializar los
   * objetos de Zod reordenaría las claves de los 103 locales y el diff de la PR sería ilegible.
   */
  const placesCrudos = (crudo.places.places as Record<string, unknown>[] | undefined) ?? []
  const indice = placesCrudos.findIndex((fila) => String(fila.id) === place.id)
  const placesNuevos =
    indice >= 0
      ? placesCrudos.map((fila, posicion) =>
          posicion === indice ? (place as unknown as Record<string, unknown>) : fila,
        )
      : [...placesCrudos, place as unknown as Record<string, unknown>]

  const plazasCrudas = (crudo.plazas.plazas as Record<string, unknown>[] | undefined) ?? []
  const plazasNuevas = plazasCrudas.map((fila, posicion) => ({
    ...fila,
    placeIds: plazas[posicion]?.placeIds ?? [],
    categories: plazas[posicion]?.categories ?? [],
  }))

  return {
    ok: true,
    place,
    nuevo: !existente,
    lugares: { ...crudo.places, updatedAt: hoy, places: placesNuevos },
    plazas: { ...crudo.plazas, updatedAt: hoy, plazas: plazasNuevas },
    avisos,
    fotosQuitadas: (existente?.photos ?? []).filter(
      (previa) => !place.photos.some((foto) => foto.src === previa.src),
    ),
  }
}

/**
 * Guarda un negocio: lo valida, sincroniza su plaza y lo manda a la PR. En desarrollo, sin
 * testigo de GitHub, valida y devuelve un aviso en vez de commitear.
 */
export async function guardarNegocio(
  entorno: EntornoGitHub & { PANEL_ABIERTO?: string },
  cuerpo: unknown,
): Promise<ResultadoGuardado> {
  const cargado = await cargar(entorno)
  const hoy = fechaLocal(new Date())
  const preparado = prepararNegocio(cargado.dataset, cargado.crudo, cuerpo, hoy)
  if (!preparado.ok) return preparado

  const negocio: NegocioGuardado = {
    id: preparado.place.id,
    nombre: preparado.place.name,
    nuevo: preparado.nuevo,
  }

  if (cargado.seco) {
    return {
      ok: true,
      seco: true,
      pr: null,
      mensaje: 'Cambio validado. En desarrollo no se commitea.',
      negocio,
      avisos: preparado.avisos,
    }
  }

  // Quitar una foto de la galería borra también sus archivos, en el mismo commit. Solo los que existen:
  // un borrado de una ruta que no está en el árbol lo rechazaría GitHub. Siguen en el historial de git.
  const candidatos = preparado.fotosQuitadas.flatMap((foto) => archivosDeFoto(negocio.id, foto))
  const existentes = (
    await Promise.all(
      candidatos.map(async (ruta) =>
        (await existeArchivo(entorno, ruta, cargado.ref)) ? ruta : null,
      ),
    )
  ).filter((ruta): ruta is string => ruta !== null)
  const avisos =
    existentes.length > 0
      ? [
          ...preparado.avisos,
          `Se borraron ${existentes.length} ${existentes.length === 1 ? 'archivo' : 'archivos'} de fotos que se quitaron de la galería. Siguen en el historial de git.`,
        ]
      : preparado.avisos

  const pr = await publicar(
    entorno,
    [
      {
        ruta: 'data/commercial/places.json',
        contenido: `${JSON.stringify(preparado.lugares, null, 2)}\n`,
      },
      {
        ruta: 'data/commercial/plazas.json',
        contenido: `${JSON.stringify(preparado.plazas, null, 2)}\n`,
      },
      ...existentes.map((ruta) => ({ ruta, borrar: true as const })),
    ],
    `Panel: ${negocio.nuevo ? 'nuevo' : 'editar'} negocio "${negocio.nombre}"`,
  )

  return {
    ok: true,
    seco: false,
    pr,
    mensaje: negocio.nuevo ? 'Negocio enviado a la PR.' : 'Cambio enviado a la PR.',
    negocio,
    avisos,
  }
}
