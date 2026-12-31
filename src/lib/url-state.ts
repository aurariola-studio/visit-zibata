/**
 * Estado compartible en la ruta, con un árbol por idioma.
 *
 *   /es                               inicio
 *   /es/plaza/paseo-zibata            zona seleccionada; el segmento es su clase
 *   /es/deporte/zibata-golf
 *   /es/lugar/tomassa                 ficha de un lugar (su plaza se deduce)
 *   /es/categoria/italiana            una categoría sola: su propia página
 *   /es/plaza/paseo-zibata?categoria=italiana  una categoría dentro de una zona: un filtro
 *   /es?clase=parque                  todos los lugares de una clase (también dentro de una categoría)
 *   /es/info/privacidad               una página de información
 *
 *   /en                               lo mismo en inglés, con los segmentos traducidos
 *   /en/plaza/paseo-zibata
 *   /en/sports/zibata-golf
 *   /en/place/tomassa
 *   /en/category/italian
 *   /en/plaza/paseo-zibata?category=italian
 *   /en/info/privacy
 *
 * Cada idioma lleva su prefijo, el español también (decidido el 28 de octubre de 2026; antes era el
 * idioma sin prefijo). Las direcciones sin prefijo (`/lugar/tomassa`) son las de antes: el Worker las
 * redirige con un 301 a su `/es/...` y este módulo las sigue leyendo como español, para que también
 * sirvan donde no hay Worker (la vista previa de las pruebas, un subdirectorio).
 *
 * Hasta la v4.6.0 todo esto vivía en el hash (`#/lugar/tomassa`), porque GitHub Pages no sabe
 * reescribir rutas. Ya no: el sitio lo sirve un Worker con un archivo por ruta. El cambio no es
 * cosmético, es el requisito del SEO: **lo que va después de `#` nunca se envía al servidor**, así
 * que el robot de WhatsApp o de Google solo veía la portada y toda vista previa salía genérica.
 *
 * Este módulo es puro a propósito: no sabe de catálogo ni de React, recibe y devuelve texto. Por
 * eso trabaja con el **slug** de la categoría y no con su id: traducir uno en otro necesita el
 * catálogo, y eso es trabajo de `useUrlSync`.
 */
import {
  CLASES_DE_LUGAR,
  type ClaseDeLugar,
  type ClaseFiltrable,
  esClaseFiltrable,
} from '../data/puntos.ts'
import type { Locale } from '../i18n/index.ts'

export const INFO_TOPICS = ['acerca', 'privacidad', 'sugerir', 'tutorial'] as const
export type InfoTopic = (typeof INFO_TOPICS)[number]

/**
 * Los temas que son una página de texto. El tutorial también tiene ruta, para que se comparta y
 * para que el botón atrás lo cierre como a los otros tres, pero no es texto que leer: es la ventana
 * de cuatro pasos sobre gestos del mapa, y la dibuja otro componente.
 */
export type InfoPagina = Exclude<InfoTopic, 'tutorial'>

/**
 * Las familias de ruta. Una página se identifica por su familia y su slug; el segmento que se escribe
 * en la dirección depende del idioma. Añadir una familia es añadirla aquí y en nada más: de esta
 * tabla salen la expresión que valida el servidor de desarrollo, el recorte que separa una vista de
 * su filtro, las reglas de `robots.txt` y el patrón que comprueba el despliegue. Las zonas van aparte,
 * en `SEGMENTOS_DE_ZONA`, porque su segmento lo decide su clase.
 */
export const ROUTE_FAMILIES = ['place', 'category', 'sector', 'info'] as const
export type RouteFamily = (typeof ROUTE_FAMILIES)[number]

/**
 * Los segmentos de ruta por idioma. El tema de información se guarda siempre con su clave en
 * español (es el identificador interno) y se escribe traducido.
 */
export const SEGMENTS = {
  es: { place: 'lugar', category: 'categoria', sector: 'sector', info: 'info' },
  en: { place: 'place', category: 'category', sector: 'sector', info: 'info' },
} as const satisfies Record<Locale, Record<RouteFamily, string>>

export const SEGMENTOS_DE_ZONA = {
  es: {
    plaza: 'plaza',
    parque: 'parque',
    escuela: 'escuela',
    deporte: 'deporte',
    supermercado: 'supermercado',
    banco: 'banco',
    'centro-medico': 'centro-medico',
    comunidad: 'comunidad',
  },
  en: {
    plaza: 'plaza',
    parque: 'park',
    escuela: 'school',
    deporte: 'sports',
    supermercado: 'supermarket',
    banco: 'bank',
    'centro-medico': 'medical-center',
    comunidad: 'community',
  },
} as const satisfies Record<Locale, Record<ClaseDeLugar, string>>

/** Hasta el 9 de diciembre de 2026 toda zona era `/zona/`. Se sigue leyendo y el Worker la redirige. */
export const ZONA_ANTIGUA = { es: 'zona', en: 'area' } as const satisfies Record<Locale, string>

/** Sin clase sale la dirección antigua, que redirige a la buena: nunca una con la clase equivocada. */
export const segmentoDeZona = (locale: Locale, clase?: ClaseDeLugar): string =>
  clase ? SEGMENTOS_DE_ZONA[locale][clase] : ZONA_ANTIGUA[locale]

/** Todo lo que puede abrir una zona en un idioma, la forma antigua incluida. */
export const segmentosDeZona = (locale: Locale): string[] => [
  ...Object.values(SEGMENTOS_DE_ZONA[locale]),
  ZONA_ANTIGUA[locale],
]

/** El parámetro del filtro por clase de lugar. Su valor es el id de la clase, igual en los dos idiomas. */
const PARAM_CLASE = { es: 'clase', en: 'class' } as const satisfies Record<Locale, string>

const INFO_SLUGS = {
  es: { acerca: 'acerca', privacidad: 'privacidad', sugerir: 'sugerir', tutorial: 'tutorial' },
  en: { acerca: 'about', privacidad: 'privacy', sugerir: 'suggest', tutorial: 'tutorial' },
} as const satisfies Record<Locale, Record<InfoTopic, string>>

/** Prefijo de ruta de cada idioma. Todos llevan el suyo; el español sin prefijo es solo el formato anterior. */
export const PREFIX: Record<Locale, string> = { es: 'es', en: 'en' }

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Todos los segmentos publicados, sin repetir, para las expresiones que se construyen debajo. */
const TODOS_LOS_SEGMENTOS = [
  ...new Set([
    ...Object.values(SEGMENTS).flatMap((words) => Object.values(words)),
    ...(Object.keys(SEGMENTS) as Locale[]).flatMap(segmentosDeZona),
  ]),
]
const PREFIJOS = [...new Set(Object.values(PREFIX))]
/** El grupo va aparte del `/` a propósito: `(?:es|en)/` agrupa los dos prefijos, `(?:es|en/)?` no. */
const PREFIJO = `(?:${PREFIJOS.join('|')})`
/** Lo que filtra una vista sin cambiarla: la categoría y el sector. */
const SEGMENTO_DE_FILTRO = [
  ...new Set(Object.values(SEGMENTS).flatMap((words) => [words.category, words.sector])),
]

/**
 * Las rutas que la aplicación sirve, sin la base. La usa el servidor de desarrollo para entregar
 * `index.html`: en producción existe un archivo por ruta, pero en desarrollo no hay prerenderizado
 * y Vite va en modo `mpa` a propósito, sin reserva, para que un camino inventado dé 404 de verdad.
 * Acotarla a estas rutas conserva esa propiedad también mientras se desarrolla.
 *
 * El grupo de fuera no es decoración. Sin él la alternancia parte la expresión entera y un `^`
 * seguido de un grupo opcional casa con cualquier texto, de modo que el servidor entregaba
 * `index.html` también para `/src/main.tsx` y la aplicación se quedaba en blanco. Lo fija
 * `urls.test.ts`.
 */
export const APP_ROUTE = new RegExp(
  `^(?:(?:${PREFIJO}/)?(?:${TODOS_LOS_SEGMENTOS.join('|')})/[a-z0-9-]+|${PREFIJO}|)$`,
)

export interface UrlState {
  locale: Locale
  plazaSlug: string | null
  /** La clase de la zona, que es el segmento de su dirección. */
  plazaClase?: ClaseDeLugar
  placeSlug: string | null
  /** El slug de la categoría en el idioma de la URL, no su id. */
  categorySlug: string | null
  /** El slug del sector en el idioma de la URL. Con una categoría puesta vale `null`: ella ya lo implica. */
  sectorSlug: string | null
  /** Una clase entera de lugares ("todos los parques"): un filtro, como la categoría dentro de una zona. */
  claseId?: ClaseFiltrable | null
  infoTopic: InfoTopic | null
}

/** Quita la base de despliegue (`/` o `/subdirectorio/`) y deja los segmentos limpios. */
function segmentsOf(pathname: string, base: string): string[] {
  const root = base.endsWith('/') ? base : `${base}/`
  const relative = pathname.startsWith(root) ? pathname.slice(root.length) : pathname
  return relative.split('/').filter(Boolean)
}

/**
 * El idioma que pide la URL. Se usa antes de que exista el estado de la aplicación, en el arranque
 * de i18n, para que un enlace a `/en/place/x` o a `/es/lugar/x` mande sobre la preferencia guardada
 * del dispositivo. Una dirección sin prefijo (el formato anterior) no pide ninguno.
 */
export function localeFromPath(pathname: string, base: string): Locale | null {
  const first = segmentsOf(pathname, base)[0]
  return first === PREFIX.en ? 'en' : first === PREFIX.es ? 'es' : null
}

export function parsePath(pathname: string, search: string, base: string): UrlState {
  const segments = segmentsOf(pathname, base)
  const locale: Locale = segments[0] === PREFIX.en ? 'en' : 'es'
  // Se quita el prefijo de quien lo lleve; sin prefijo es el español del formato anterior.
  if (segments[0] === PREFIX.en || segments[0] === PREFIX.es) segments.shift()

  const words = SEGMENTS[locale]
  const params = new URLSearchParams(search)
  const category = params.get(words.category)
  const sector = params.get(words.sector)
  const state: UrlState = {
    locale,
    plazaSlug: null,
    placeSlug: null,
    categorySlug: category && SLUG.test(category) ? category : null,
    sectorSlug: !category && sector && SLUG.test(sector) ? sector : null,
    infoTopic: null,
  }

  const clase = params.get(PARAM_CLASE[locale])
  // Solo con clase: sin ella el objeto queda como siempre.
  if (esClaseFiltrable(clase)) state.claseId = clase

  const [kind, slug] = segments
  if (slug && SLUG.test(slug)) {
    const claseDeZona = CLASES_DE_LUGAR.find((c) => SEGMENTOS_DE_ZONA[locale][c] === kind)
    if (claseDeZona || kind === ZONA_ANTIGUA[locale]) state.plazaSlug = slug
    if (claseDeZona) state.plazaClase = claseDeZona
    if (kind === words.place) state.placeSlug = slug
    // Una categoría sola es una página, con su ruta. Dentro de una zona sigue siendo `?categoria=`.
    if (kind === words.category) state.categorySlug = slug
    if (kind === words.sector) state.sectorSlug = slug
    if (kind === words.info) {
      const topic = INFO_TOPICS.find((candidate) => INFO_SLUGS[locale][candidate] === slug)
      if (topic) state.infoTopic = topic
    }
  }
  return state
}

export function buildPath(state: UrlState, base: string): string {
  const { locale } = state
  const words = SEGMENTS[locale]
  const root = base.endsWith('/') ? base : `${base}/`
  // El prefijo del idioma va SIN barra final: cada ruta es un archivo `.html` plano (`es.html`,
  // `en.html`), y así se sirve tal cual en vez de redirigir al índice de una carpeta.
  const prefix = `${root}${PREFIX[locale]}`
  const inner = `${prefix}/`

  // Una página de información es su propia ruta: al cerrarla se vuelve a la plaza o ficha que sigue
  // en el estado, y el enlace se puede compartir tal cual.
  if (state.infoTopic) return `${inner}${words.info}/${INFO_SLUGS[locale][state.infoTopic]}`

  // La clase es un filtro: va como consulta detrás de cualquier vista, nunca es una página.
  const clase = state.claseId ? `${PARAM_CLASE[locale]}=${state.claseId}` : null
  const con = (url: string, ...filtros: (string | null)[]): string => {
    const consulta = [...filtros, clase].filter(Boolean).join('&')
    return consulta ? `${url}?${consulta}` : url
  }

  let path = prefix
  if (state.placeSlug) path = `${inner}${words.place}/${state.placeSlug}`
  else if (state.plazaSlug)
    path = `${inner}${segmentoDeZona(locale, state.plazaClase)}/${state.plazaSlug}`
  // Una categoría sola tiene una única dirección: su página. `?categoria=` se queda para el filtro de
  // una zona, que no es una página y cuyo canónico es el de la zona.
  else if (state.categorySlug) return con(`${inner}${words.category}/${state.categorySlug}`)
  else if (state.sectorSlug) return con(`${inner}${words.sector}/${state.sectorSlug}`)
  return con(
    path,
    state.categorySlug ? `${words.category}=${state.categorySlug}` : null,
    !state.categorySlug && state.sectorSlug ? `${words.sector}=${state.sectorSlug}` : null,
  )
}

/**
 * La vista a la que pertenece una ruta, sin la categoría que la filtra. Sirve para decidir si un
 * cambio de dirección es otra pantalla (una entrada de historial) o un ajuste de la misma: pasar de
 * `/` a `/categoria/italiana` es filtrar la portada, y atrás no debe recorrer las cápsulas.
 */
export function vistaDe(path: string): string {
  const sinConsulta = path.split('?')[0] ?? path
  const sinCategoria = sinConsulta.replace(
    new RegExp(`/(?:${SEGMENTO_DE_FILTRO.join('|')})/[a-z0-9-]+$`),
    '',
  )
  // Sin barra final: `/es` y `/es/` son la misma vista (y `/` es la portada del formato anterior).
  return sinCategoria.replace(/\/+$/, '') || '/'
}

/**
 * Traduce un enlace antiguo con hash a su ruta equivalente, o `null` si no lo es.
 *
 * El formato viejo era `#/lugar/x`, `#/plaza/x` o `#/info/x`: siempre en español, con `plaza` donde
 * ahora va `zona` y con el filtro en `?categoria=` **dentro** del hash. Los enlaces que ya circulan
 * tienen que seguir llevando a donde prometían, y esto es más barato que mantener dos formatos vivos.
 */
export function pathFromLegacyHash(hash: string, base: string): string | null {
  const raw = hash.replace(/^#/, '')
  if (!raw.startsWith('/')) return null
  const [path = '', query = ''] = raw.split('?')
  const [kind, slug] = path.split('/').filter(Boolean)
  if (!kind || !slug || !SLUG.test(slug)) return null

  const category = new URLSearchParams(query).get('categoria')
  const state: UrlState = {
    locale: 'es',
    plazaSlug: kind === 'plaza' ? slug : null,
    placeSlug: kind === 'lugar' ? slug : null,
    categorySlug: category && SLUG.test(category) ? category : null,
    sectorSlug: null,
    infoTopic: INFO_TOPICS.find((topic) => kind === 'info' && topic === slug) ?? null,
  }
  if (!state.plazaSlug && !state.placeSlug && !state.infoTopic) return null
  return buildPath(state, base)
}

/** Lo que hace falta de una zona para escribir su dirección. */
export type ZonaDeRuta = { slug: string; clase: ClaseDeLugar }

export const deZona = (zona: ZonaDeRuta | null) => ({
  plazaSlug: zona?.slug ?? null,
  plazaClase: zona?.clase,
})

/**
 * La dirección de un lugar o de una zona, para ponerla en un enlace de verdad.
 *
 * Abrir un lugar es navegar: la ruta existe, se puede compartir y funciona sin JavaScript porque
 * la guía la pinta también en el servidor. Mientras eso se abría con un botón, el navegador no
 * podía ofrecer lo que ofrece con cualquier enlace (abrir en otra pestaña, copiar la dirección,
 * ver el destino antes de pulsar) y un lector de pantalla anunciaba "botón" donde tocaba "enlace".
 *
 * El W3C lo dice sin rodeos: añadir el rol de enlace a otro elemento no hace que el navegador
 * añada el comportamiento de un enlace, y entonces proveerlo es responsabilidad de quien escribe.
 * Sale más barato usar el elemento que lo trae puesto.
 */
export const rutaDeLugar = (slug: string, locale: Locale, base: string): string =>
  buildPath(
    {
      locale,
      placeSlug: slug,
      plazaSlug: null,
      categorySlug: null,
      sectorSlug: null,
      infoTopic: null,
    },
    base,
  )

/**
 * La dirección tras elegir una categoría desde donde se está: sola, es su página; dentro de una zona,
 * el filtro de esa zona. Sin categoría es la vista a secas (zona o portada), que es lo que apunta la
 * cápsula elegida y "Todo".
 */
export const rutaDeCategoria = (
  categorySlug: string | null,
  zona: ZonaDeRuta | null,
  locale: Locale,
  base: string,
): string =>
  buildPath(
    { locale, placeSlug: null, ...deZona(zona), categorySlug, sectorSlug: null, infoTopic: null },
    base,
  )

/**
 * La dirección tras elegir un sector, con la misma regla que la categoría: sola, es su página; dentro de
 * una zona, el filtro de esa zona. Sin sector es la vista a secas.
 */
export const rutaDeSector = (
  sectorSlug: string | null,
  zona: ZonaDeRuta | null,
  locale: Locale,
  base: string,
): string =>
  buildPath(
    { locale, placeSlug: null, ...deZona(zona), categorySlug: null, sectorSlug, infoTopic: null },
    base,
  )

export const rutaDeZona = (zona: ZonaDeRuta, locale: Locale, base: string): string =>
  buildPath(
    {
      locale,
      placeSlug: null,
      ...deZona(zona),
      categorySlug: null,
      sectorSlug: null,
      infoTopic: null,
    },
    base,
  )

/**
 * Y la de una página de información, que también es una dirección de verdad.
 *
 * "Acerca", "Privacidad" y "Contacto" se abrían con un botón teniendo cada una su ruta
 * (`/info/privacidad` y las suyas), así que pasaba lo mismo: no se podían abrir aparte ni copiar,
 * y un buscador no encontraba ninguna.
 *
 * El tutorial entra igual que las otras tres. Se dibuja como una capa encima de lo que estés
 * viendo, pero tiene su propia ruta y se abre directamente desde ella, así que el enlace que lleva
 * a él es un enlace como los demás.
 */
export const rutaDeInfo = (topic: InfoTopic, locale: Locale, base: string): string =>
  buildPath(
    {
      locale,
      placeSlug: null,
      plazaSlug: null,
      categorySlug: null,
      sectorSlug: null,
      infoTopic: topic,
    },
    base,
  )
