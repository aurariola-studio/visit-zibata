import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Locator, Page } from '@playwright/test'
import type { ClaseDeLugar } from '../../src/data/puntos.ts'
import { SEGMENTOS_DE_ZONA } from '../../src/lib/url-state.ts'

/**
 * Conteos tomados del dataset publicado, no escritos a mano: los locales cambian cada vez que se
 * verifica la guía y las pruebas no deberían romperse por una alta o una baja, solo por un fallo.
 */
const dataPath = (file: string) =>
  fileURLToPath(new URL(`../../data/commercial/${file}`, import.meta.url))
const read = <T>(file: string): T => JSON.parse(readFileSync(dataPath(file), 'utf8')) as T

interface DatasetPlace {
  id: string
  slug: string
  plazaId: string
  name: string
  giros: string[]
  googleMapsUri: string | null
  active: boolean
  description: { es: string; en?: string } | null
  links: Record<string, string | null | undefined>
  hours: unknown
  phone: string | null
  location: unknown
}

interface DatasetPlaza {
  /** Un punto de interés comparte archivo con las zonas y no es una. */
  tipo?: 'punto'
  /** La clase del lugar: plaza, parque, escuela, deporte, supermercado o banco. */
  clase: ClaseDeLugar
  id: string
  slug: string
  name: string
  active: boolean
  coordinates: { lat: number; lng: number }
  address: string | null
  description: { es: string } | null
}

interface DatasetSector {
  id: string
  slug: { es: string; en: string }
  label: { es: string }
}

interface DatasetCategory {
  id: string
  sectorId?: string
  slug: { es: string; en: string }
  label: { es: string }
  synonyms: string[]
  giros: { id: string; label: { es: string }; synonyms: string[] }[]
}

export const dataset = {
  places: read<{ places: DatasetPlace[] }>('places.json').places,
  plazas: read<{ plazas: DatasetPlaza[] }>('plazas.json').plazas,
  categories: read<{ categories: DatasetCategory[] }>('categories.json').categories,
  sectors: read<{ sectors?: DatasetSector[] }>('categories.json').sectors ?? [],
}

/** La categoría de cada giro, que es de donde sale en qué pastillas aparece un local. */
const categoryOfGiro = new Map(
  dataset.categories.flatMap((category) =>
    category.giros.map((giro) => [giro.id, category.id] as const),
  ),
)

/** Nº de lugares publicados en una plaza, por su nombre visible. */
export function placesInPlaza(name: string): number {
  const plaza = dataset.plazas.find((candidate) => candidate.name === name)
  if (!plaza) throw new Error(`No hay ninguna plaza llamada "${name}" en el dataset`)
  return dataset.places.filter((place) => place.plazaId === plaza.id && place.active).length
}

/** Solo las zonas: sin página, sello ni marcador de zona, un punto no cuenta. */
const soloZonas = () => dataset.plazas.filter((plaza) => plaza.tipo !== 'punto')

export const activePlazas = () => soloZonas().filter((plaza) => plaza.active)

/** Las que aún no abrieron: en la hoja van detrás, apagadas. */
export const inactivePlazas = () => soloZonas().filter((plaza) => !plaza.active)

/*
 * Los ejemplares. Las pruebas no nombran un local ni una zona de la guía: borrar o cambiar la dirección de
 * uno desde el panel no puede poner en rojo la PR que abre el propio panel. Cada ejemplar sale de una
 * regla sobre el dataset, y a igualdad manda el id para que la elección sea estable entre ejecuciones.
 */
const deMenorId = <T extends { id: string }>(filas: T[]): T[] =>
  [...filas].sort((a, b) => a.id.localeCompare(b.id))
const conteoDeLocales = (plaza: DatasetPlaza) =>
  dataset.places.filter((place) => place.plazaId === plaza.id && place.active).length
const unico = <T>(valor: T | undefined, que: string): T => {
  if (valor === undefined) throw new Error(`El dataset no tiene ${que}`)
  return valor
}

/** La zona activa con más locales: la que nunca debe desaparecer del mapa ni de las listas. */
export const ZONA_GRANDE: DatasetPlaza = unico(
  deMenorId(activePlazas()).sort((a, b) => conteoDeLocales(b) - conteoDeLocales(a))[0],
  'ninguna zona activa',
)

/** Otra zona activa con locales, distinta de la grande: la que se abre cuando hace falta una segunda. */
export const ZONA_B: DatasetPlaza = unico(
  deMenorId(
    activePlazas().filter((plaza) => plaza.id !== ZONA_GRANDE.id && conteoDeLocales(plaza) > 0),
  ).sort((a, b) => conteoDeLocales(b) - conteoDeLocales(a))[0],
  'una segunda zona activa con locales',
)

/** La tercera zona activa por número de locales. */
export const ZONA_C: DatasetPlaza = unico(
  deMenorId(
    activePlazas().filter(
      (plaza) =>
        plaza.id !== ZONA_GRANDE.id && plaza.id !== ZONA_B.id && conteoDeLocales(plaza) > 0,
    ),
  ).sort((a, b) => conteoDeLocales(b) - conteoDeLocales(a))[0],
  'una tercera zona activa con locales',
)

/** Los locales activos de una zona, por id. */
export const localesDe = (zona: DatasetPlaza): DatasetPlace[] =>
  deMenorId(dataset.places.filter((place) => place.active && place.plazaId === zona.id))

/** Un local activo de la zona grande. */
export const LOCAL: DatasetPlace = unico(
  deMenorId(dataset.places.filter((place) => place.active && place.plazaId === ZONA_GRANDE.id))[0],
  'ningún local activo en la zona grande',
)

/** Un local activo de la segunda zona, con enlace de Google Maps (las pruebas abren "Cómo llegar"). */
export const LOCAL_B: DatasetPlace = unico(
  deMenorId(
    dataset.places.filter(
      (place) => place.active && place.plazaId === ZONA_B.id && place.googleMapsUri,
    ),
  )[0],
  'ningún local activo con enlace de Maps en la segunda zona',
)

/** El slug en español de la primera categoría de un local, para `?categoria=`. */
export const categoriaDe = (place: DatasetPlace): { id: string; slug: string; label: string } => {
  const id = unico(categoriesOf(place)[0], `categoría para ${place.id}`)
  const categoria = unico(
    dataset.categories.find((candidata) => candidata.id === id),
    `la categoría ${id}`,
  )
  return { id, slug: categoria.slug.es, label: categoria.label.es }
}

/**
 * Los locales de una categoría que dicen `palabra` en su nombre o su descripción: lo que una búsqueda de esa
 * palabra debe poner primero. La relevancia se prueba contra el dato, no contra un nombre fijo.
 */
export const queDicen = (categoriaId: string, palabra: string): DatasetPlace[] =>
  dataset.places.filter(
    (place) =>
      place.active &&
      categoriesOf(place).includes(categoriaId) &&
      new RegExp(palabra, 'i').test(`${place.name} ${place.description?.es ?? ''}`),
  )

/** Un local activo con exactamente dos giros: la frase de compartir los une con "y". */
export const LOCAL_DOS_GIROS: DatasetPlace = unico(
  deMenorId(dataset.places.filter((place) => place.active && place.giros.length === 2))[0],
  'ningún local activo con dos giros',
)

/** El local activo con más datos rellenos: el que enseña todos los bloques de la ficha. */
export const LOCAL_COMPLETO: DatasetPlace = (() => {
  const puntos = (place: DatasetPlace) =>
    [
      place.description,
      place.hours,
      place.phone,
      place.googleMapsUri,
      place.location,
      ...Object.values(place.links ?? {}),
    ].filter(Boolean).length
  return unico(
    deMenorId(dataset.places.filter((place) => place.active)).sort(
      (a, b) => puntos(b) - puntos(a),
    )[0],
    'ningún local activo',
  )
})()

/** Tres locales activos en tres zonas distintas: lo que hace falta para "has estrenado tres zonas". */
export const TRES_LOCALES: [DatasetPlace, DatasetPlace, DatasetPlace] = [
  LOCAL,
  unico(localesDe(ZONA_B)[0], 'un local en la segunda zona'),
  unico(localesDe(ZONA_C)[0], 'un local en la tercera zona'),
]

/**
 * Un local activo con WhatsApp, y el número en la forma de `wa.me` (solo dígitos). Solo los que dan un
 * número: un negocio con WhatsApp Business puede dar un enlace, que no pasa por `wa.me`.
 */
export const LOCAL_CON_WHATSAPP: { place: DatasetPlace; numero: string } = (() => {
  const place = unico(
    deMenorId(
      dataset.places.filter(
        (candidato) => candidato.active && candidato.links?.whatsapp?.startsWith('+'),
      ),
    )[0],
    'ningún local activo con WhatsApp',
  )
  return { place, numero: (place.links.whatsapp ?? '').replace(/\D/g, '') }
})()

/**
 * Locales cuyo nombre lleva un carácter especial (eñe, diéresis, tilde, `&`): para comprobar que llegan
 * enteros al HTML. Uno por clase, de las que haya en la guía.
 */
export const CON_ESPECIALES: DatasetPlace[] = (() => {
  const clases = [/ñ/i, /[äëïöü]/i, /[áéíóú]/i, /&/]
  const activos = deMenorId(dataset.places.filter((place) => place.active))
  return clases.flatMap((clase) => {
    const place = activos.find((candidato) => clase.test(candidato.name))
    return place ? [place] : []
  })
})()

/**
 * Dos sucursales activas de una misma cadena en zonas distintas. El nombre de cada una ya lleva su zona
 * ("Starbucks Centro Zibatá", "Starbucks Anáhuac"), así que se reconocen por lo que queda al quitársela.
 */
export const CADENA: [DatasetPlace, DatasetPlace] = (() => {
  const activos = deMenorId(dataset.places.filter((place) => place.active))
  const sinZona = (nombre: string) =>
    nombre.replace(/ (Paseo Zibatá|Centro Zibatá|Xentric Zibatá|Anáhuac)$/, '')
  for (const place of activos) {
    const otro = activos.find(
      (candidato) =>
        candidato.id !== place.id &&
        sinZona(candidato.name) === sinZona(place.name) &&
        candidato.plazaId !== place.plazaId,
    )
    if (otro) return [place, otro]
  }
  throw new Error('El dataset no tiene dos sucursales de una misma cadena en zonas distintas')
})()

/** Un local activo cuyo nombre no se repite en toda la guía: su título es solo `{nombre} · Visit Zibatá`. */
export const LOCAL_UNICO: DatasetPlace = unico(
  deMenorId(dataset.places.filter((place) => place.active)).find(
    (place) => dataset.places.filter((otro) => otro.name === place.name).length === 1,
  ),
  'ningún local con nombre único',
)

/** Un local activo para buscar por sus tres primeras letras (nombre que empieza por letras sin símbolos). */
export const LOCAL_BUSCABLE: DatasetPlace = unico(
  deMenorId(dataset.places.filter((place) => place.active)).find((place) =>
    /^[a-z]{3}/i.test(place.name),
  ),
  'ningún local activo con nombre que empiece por tres letras',
)

/**
 * La zona activa más lejana a otra: dos marcadores cuya separación en pantalla marca el zoom de la cámara.
 * Con la más cercana, un marcador que se levanta para no pisar a otro (la distancia entre dos zonas a
 * unos cien metros) desplaza la medición más que el propio zoom.
 */
export const lejanaDe = (zona: DatasetPlaza): DatasetPlaza => {
  const distancia = (a: DatasetPlaza, b: DatasetPlaza) =>
    Math.hypot(a.coordinates.lat - b.coordinates.lat, a.coordinates.lng - b.coordinates.lng)
  return unico(
    deMenorId(activePlazas().filter((plaza) => plaza.id !== zona.id)).sort(
      (a, b) => distancia(b, zona) - distancia(a, zona),
    )[0],
    'otra zona activa',
  )
}

/**
 * La categoría con más locales dentro de la zona grande (al menos dos, para que el recuento sea plural) y
 * uno de esos locales: lo que hace falta para filtrar una zona por una categoría que sí tiene.
 */
export const CATEGORIA_EN_ZONA: {
  id: string
  slug: string
  label: string
  local: DatasetPlace
} = (() => {
  const locales = localesDe(ZONA_GRANDE)
  const cuenta = new Map<string, number>()
  for (const place of locales) {
    for (const id of new Set(categoriesOf(place))) cuenta.set(id, (cuenta.get(id) ?? 0) + 1)
  }
  const [id] = unico(
    [...cuenta.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0],
    'una categoría con dos locales en la zona grande',
  )
  const categoria = unico(
    dataset.categories.find((candidata) => candidata.id === id),
    `la categoría ${id}`,
  )
  const local = unico(
    locales.find((place) => categoriesOf(place).includes(id)),
    `un local de ${id}`,
  )
  return { id, slug: categoria.slug.es, label: categoria.label.es, local }
})()

/** La zona de un local. */
export const plazaDe = (place: DatasetPlace): DatasetPlaza =>
  unico(
    dataset.plazas.find((plaza) => plaza.id === place.plazaId),
    `la zona de ${place.id}`,
  )

interface CategoriaDeEjemplo {
  id: string
  slug: string
  slugEn: string
  label: string
}

/** Las categorías por número de locales activos, de más a menos (a igualdad, por id). */
const categoriasPorTamano = (): CategoriaDeEjemplo[] => {
  const conteo = (id: string) =>
    dataset.places.filter((place) => place.active && categoriesOf(place).includes(id)).length
  return [...dataset.categories]
    .sort((a, b) => conteo(b.id) - conteo(a.id) || a.id.localeCompare(b.id))
    .map((categoria) => ({
      id: categoria.id,
      slug: categoria.slug.es,
      slugEn: categoria.slug.en,
      label: categoria.label.es,
    }))
}

/** La categoría con más locales activos: la que nunca debe quedarse sin página. */
export const CATEGORIA_GRANDE: CategoriaDeEjemplo = unico(
  categoriasPorTamano()[0],
  'ninguna categoría',
)

/** La segunda categoría por tamaño: para las pruebas que pasan de una categoría a otra. */
export const CATEGORIA_B: CategoriaDeEjemplo = unico(
  categoriasPorTamano()[1],
  'una segunda categoría',
)

/*
 * Los sectores. Con dos o más con locales, la barra enseña primero los sectores y las categorías están
 * dentro de uno; con uno solo, las categorías van directas. Las pruebas de categorías salen de las dos
 * formas: entran al sector de la categoría grande cuando hace falta.
 */
const sectorDeCategoria = (categoriaId: string) =>
  dataset.categories.find((categoria) => categoria.id === categoriaId)?.sectorId

/** Los sectores que tienen al menos un local activo: los mismos que decide la barra. */
export const SECTORES_CON_LOCALES: DatasetSector[] = dataset.sectors.filter((sector) =>
  dataset.places.some(
    (place) =>
      place.active &&
      place.giros[0] !== undefined &&
      sectorDeCategoria(categoryOfGiro.get(place.giros[0]) ?? '') === sector.id,
  ),
)
export const VARIOS_SECTORES = SECTORES_CON_LOCALES.length >= 2

/** El sector de la categoría grande: dentro de él están sus cápsulas cuando hay varios sectores. */
export const SECTOR_GRANDE: DatasetSector | undefined = dataset.sectors.find(
  (sector) => sector.id === sectorDeCategoria(CATEGORIA_GRANDE.id),
)

/** La dirección desde la que se ven las cápsulas de las categorías (la portada, o el sector de la grande). */
export const RAIZ_DE_CATEGORIAS =
  VARIOS_SECTORES && SECTOR_GRANDE ? `sector/${SECTOR_GRANDE.slug.es}` : ''

/** Entra al sector de la categoría grande desde donde se esté, si hace falta (con varios sectores). */
export async function entrarAlSectorGrande(page: Page): Promise<void> {
  if (!VARIOS_SECTORES || !SECTOR_GRANDE) return
  // La barra de arriba es la primera lista de sectores; con una zona abierta, el panel trae otra igual.
  await page
    .getByRole('list', { name: 'Sectores' })
    .first()
    .getByRole('link', { name: new RegExp(`^${SECTOR_GRANDE.label.es}`) })
    .click()
}

/** Los sectores que tienen locales en la zona grande, con las categorías de cada uno que esa zona tiene. */
export const SECTORES_EN_ZONA_GRANDE: { sector: DatasetSector; categorias: string[] }[] =
  SECTORES_CON_LOCALES.map((sector) => ({
    sector,
    categorias: [
      ...new Set(
        localesDe(ZONA_GRANDE)
          .flatMap((place) => categoriesOf(place))
          .filter((id) => sectorDeCategoria(id) === sector.id),
      ),
    ],
  })).filter((entrada) => entrada.categorias.length > 0)

/**
 * Con una zona abierta que tiene varios sectores, el panel no mezcla sus categorías: pregunta primero por
 * el sector. Elige el de la categoría dada (por omisión, la grande); si la zona solo tiene uno, no hay
 * nada que elegir.
 */
export async function elegirSectorEnLaZona(
  page: Page,
  categoriaId: string = CATEGORIA_GRANDE.id,
): Promise<void> {
  const sector = dataset.sectors.find(
    (candidato) => candidato.id === sectorDeCategoria(categoriaId),
  )
  if (!VARIOS_SECTORES || !sector) return
  const enlace = panel(page)
    .getByRole('list', { name: 'Sectores' })
    .getByRole('link', { name: new RegExp(`^${sector.label.es}`) })
  // El panel se pinta con la zona: se espera a su título antes de preguntar si trae la fila de sectores.
  await panel(page).getByRole('heading', { level: 2 }).first().waitFor()
  if ((await enlace.count()) > 0) await enlace.click()
}

/* ------------------------------------------------------------------------------------------ búsqueda
 * Las pruebas de la búsqueda tampoco nombran un local ni una palabra: salen de rasgos del dato. Un
 * "oráculo" dice qué texto tiene cada local (el mismo que indexa la búsqueda: nombre, zona, categoría,
 * giros, sinónimos y descripción) y de ahí se eligen, de forma determinista, un nombre con acento, un
 * sinónimo, un error de escritura y una palabra que una zona no tiene. Si el dato cambia, cambian ellos.
 */

const sinAcentos = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Las palabras de un texto, en minúsculas y sin acentos ni signos. */
export const palabrasDe = (texto: string): string[] =>
  sinAcentos(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

const giroPorId = new Map(
  dataset.categories.flatMap((categoria) =>
    categoria.giros.map((giro) => [giro.id, { giro, categoria }] as const),
  ),
)

/** Todo lo que la búsqueda sabe de un local, como una sola cadena de texto. */
export const textoBuscable = (place: DatasetPlace): string => {
  const giros = place.giros.flatMap((id) => {
    const encontrado = giroPorId.get(id)
    return encontrado ? [encontrado] : []
  })
  const categorias = [...new Set(giros.map(({ categoria }) => categoria))]
  return [
    place.name,
    plazaDe(place).name,
    ...categorias.flatMap((categoria) => [categoria.label.es, ...categoria.synonyms]),
    ...giros.flatMap(({ giro }) => [giro.label.es, ...giro.synonyms]),
    place.description?.es,
    place.description?.en,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Los locales que se ven en la guía (activos y en una zona activa). */
const visibles = (): DatasetPlace[] =>
  deMenorId(
    dataset.places.filter(
      (place) => place.active && dataset.plazas.find((zona) => zona.id === place.plazaId)?.active,
    ),
  )

/** Los locales visibles con alguna palabra que EMPIEZA por `termino`: lo que una búsqueda literal devuelve. */
export const conPalabraQueEmpieza = (termino: string): DatasetPlace[] => {
  const buscado = sinAcentos(termino)
  return visibles().filter((place) =>
    palabrasDe(textoBuscable(place)).some((palabra) => palabra.startsWith(buscado)),
  )
}

const soloLetras = (palabra: string): boolean => /^[a-z]+$/.test(palabra)

/** Un local cuya primera palabra lleva acento, y esa palabra escrita sin él: la búsqueda ignora acentos. */
export const CON_ACENTO: { place: DatasetPlace; consulta: string } = (() => {
  for (const place of visibles()) {
    const primera = place.name.split(/\s+/)[0] ?? ''
    const sin = sinAcentos(primera)
    if (sin.length >= 4 && soloLetras(sin) && sin !== primera.toLowerCase()) {
      return { place, consulta: sin }
    }
  }
  throw new Error('El dataset no tiene ningún local cuyo nombre empiece por una palabra con acento')
})()

/**
 * Un local que solo se encuentra por el sinónimo de su giro: la consulta es un sinónimo de una sola palabra
 * y ninguna palabra del nombre ni de la descripción del local empieza por ella.
 */
export const POR_SINONIMO: { place: DatasetPlace; consulta: string } = (() => {
  for (const place of visibles()) {
    const propias = [place.name, place.description?.es, place.description?.en]
      .filter(Boolean)
      .flatMap((texto) => palabrasDe(texto as string))
    for (const id of place.giros) {
      for (const sinonimo of giroPorId.get(id)?.giro.synonyms ?? []) {
        const consulta = sinAcentos(sinonimo)
        if (
          consulta.length >= 5 &&
          soloLetras(consulta) &&
          !propias.some((palabra) => palabra.startsWith(consulta))
        ) {
          return { place, consulta }
        }
      }
    }
  }
  throw new Error(
    'El dataset no tiene ningún local que solo se encuentre por el sinónimo de su giro',
  )
})()

/**
 * Un local y su nombre con una letra de menos: un error de escritura. Se escoge uno cuya versión con la
 * errata no está escrita, tal cual, en el texto de ningún local, para que la búsqueda no la encuentre por
 * coincidencia literal y tenga que recurrir a la tolerancia a errores.
 */
export const CON_ERROR: { place: DatasetPlace; consulta: string } = (() => {
  const todo = visibles().map((place) => sinAcentos(textoBuscable(place)))
  for (const place of visibles()) {
    const primera = sinAcentos(place.name.split(/\s+/)[0] ?? '')
    if (primera.length < 7 || !soloLetras(primera)) continue
    const consulta = primera.slice(0, 2) + primera.slice(3)
    if (!todo.some((texto) => texto.includes(consulta))) return { place, consulta }
  }
  throw new Error(
    'El dataset no tiene ningún local con un nombre que admita una errata sin coincidir',
  )
})()

/** Los trozos de cuatro letras de un texto: dos textos sin ninguno en común no se parecen para Fuse. */
const trozos = (texto: string): Set<string> => {
  const limpio = sinAcentos(texto).replace(/[^a-z0-9]/g, '')
  return new Set(
    Array.from({ length: Math.max(0, limpio.length - 3) }, (_, i) => limpio.slice(i, i + 4)),
  )
}

/**
 * Una zona y una palabra de un local de OTRA zona que nada de esa zona se parece: ni la contiene ni
 * comparte con ella un trozo de cuatro letras. Buscarla con la zona abierta no da nada, y al buscar en toda
 * la guía aparece el local.
 */
export const AJENA: { zona: DatasetPlaza; place: DatasetPlace; consulta: string } = (() => {
  const zonas = deMenorId(activePlazas())
    .map((zona) => ({ zona, locales: visibles().filter((place) => place.plazaId === zona.id) }))
    .filter(({ locales }) => locales.length > 0)
    .sort((a, b) => a.locales.length - b.locales.length)
  for (const { zona, locales } of zonas) {
    const suyos = new Set(locales.flatMap((place) => [...trozos(textoBuscable(place))]))
    for (const place of visibles().filter((otro) => otro.plazaId !== zona.id)) {
      for (const palabra of palabrasDe(place.name)) {
        if (palabra.length < 6 || !soloLetras(palabra)) continue
        if ([...trozos(palabra)].some((trozo) => suyos.has(trozo))) continue
        return { zona, place, consulta: palabra }
      }
    }
  }
  throw new Error('El dataset no tiene una zona a la que le falte una palabra de otra')
})()

/**
 * Palabras de las que buscar para comprobar que una coincidencia literal no arrastra parecidos lejanos:
 * la etiqueta más corta de una categoría y un par de sinónimos largos, todos con al menos un local.
 */
export const TERMINOS_LITERALES: string[] = (() => {
  const etiquetas = dataset.categories
    .map((categoria) => sinAcentos(categoria.label.es))
    .filter((etiqueta) => etiqueta.length >= 3 && soloLetras(etiqueta))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
  const sinonimos = dataset.categories
    .flatMap((categoria) => categoria.synonyms)
    .map(sinAcentos)
    .filter((sinonimo) => sinonimo.length >= 5 && soloLetras(sinonimo))
    .sort((a, b) => a.localeCompare(b))
  const candidatos = [etiquetas[0], ...sinonimos].filter((t): t is string => Boolean(t))
  const elegidos = [...new Set(candidatos)].filter((t) => conPalabraQueEmpieza(t).length >= 2)
  if (elegidos.length === 0)
    throw new Error('El dataset no tiene palabras con coincidencias literales')
  return elegidos.slice(0, 3)
})()

/** Texto literal dentro de una expresión regular. */
export const esc = (texto: string): string => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Los `n` locales de nombre más largo: el peor caso para un título que debe caber en su columna. */
export const longestPlaces = (n: number) =>
  [...dataset.places].sort((a, b) => b.name.length - a.name.length).slice(0, n)

/** Las `n` zonas activas de nombre más largo. */
export const longestPlazas = (n: number) =>
  [...activePlazas()].sort((a, b) => b.name.length - a.name.length).slice(0, n)

/** Las categorías en las que aparece un local: las de todos sus giros. */
function categoriesOf(place: DatasetPlace): string[] {
  return place.giros.map((giro) => categoryOfGiro.get(giro)).filter((id) => id !== undefined)
}

/** Nº de lugares de una categoría (opcionalmente dentro de una plaza), leído del dataset. */
export function placesInCategory(categoryId: string, plazaName?: string): number {
  const plazaId = plazaName
    ? dataset.plazas.find((plaza) => plaza.name === plazaName)?.id
    : undefined
  return dataset.places.filter(
    (place) => categoriesOf(place).includes(categoryId) && (!plazaId || place.plazaId === plazaId),
  ).length
}

/** Un local del dataset, por id: para no escribir a mano datos que cambian al verificarlos. */
export function placeById(id: string): DatasetPlace {
  const place = dataset.places.find((candidate) => candidate.id === id)
  if (!place) throw new Error(`No hay ningún local con id "${id}" en el dataset`)
  return place
}

/** La ruta de una zona sin el idioma (`plaza/condesa`): su primer tramo es su clase. */
export const rutaZona = (
  zona: { slug: string; clase: ClaseDeLugar },
  idioma: 'es' | 'en' = 'es',
): string => `${SEGMENTOS_DE_ZONA[idioma][zona.clase]}/${zona.slug}`

/**
 * La ruta con el prefijo de su idioma. Las pruebas escriben el español como siempre (`zona/condesa`,
 * `lugar/tomassa?categoria=x`, vacío para la portada) y el inglés con su `en/`; el español se abre en su
 * árbol (`es/zona/condesa`). Las direcciones sin prefijo, que ahora redirige el Worker, las cubre
 * `es-ruta.spec.ts` con `page.goto` directo.
 */
export function rutaConIdioma(path: string): string {
  if (/^(?:es|en)(?:[/?]|$)/.test(path)) return path
  if (path === '') return 'es'
  return path.startsWith('?') ? `es${path}` : `es/${path}`
}

/**
 * Abre la app sin el tutorial, salvo que se pida lo contrario.
 *
 * `path` va relativo a la base (`zona/condesa`, no `/zona/condesa`), que es lo que hace que la
 * suite valga igual publicada en la raíz que en un subdirectorio.
 */
export async function openApp(
  page: Page,
  {
    path = '',
    onboarding = false,
    waitUntil = 'load',
  }: { path?: string; onboarding?: boolean; waitUntil?: 'load' | 'commit' } = {},
): Promise<void> {
  if (!onboarding) {
    await page.addInitScript(() => window.localStorage.setItem('zibata:onboarding-visto', '1'))
  }
  await page.goto(`./${rutaConIdioma(path)}`, { waitUntil })
}

/** Espera a que el mapa haya cargado (los marcadores de plazas solo aparecen con el mapa listo). */
export async function waitForMap(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.querySelectorAll('button[data-mode]').length > 0,
    null,
    {
      timeout: 60_000,
    },
  )
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900

/**
 * Espera a que la hoja inferior deje de moverse. Su alto se anima (420 ms) y, con la máquina cargada,
 * medir o pulsar a media animación hace que el gesto caiga fuera del asa. No oculta ningún fallo del
 * producto: solo evita medir un elemento que todavía se mueve.
 */
export async function waitForSheet(page: Page): Promise<void> {
  let previous = -1
  for (let attempt = 0; attempt < 20; attempt++) {
    const height = await page.evaluate(
      () => document.querySelector('section[data-panel]')?.getBoundingClientRect().height ?? 0,
    )
    if (height > 0 && height === previous) return
    previous = height
    await page.waitForTimeout(150)
  }
}

/** El panel de lugares: lateral en escritorio, hoja inferior en móvil (misma región accesible). */
export const panel = (page: Page) =>
  page
    .getByRole('region', { name: 'Información de lugares' })
    .or(page.getByRole('complementary', { name: 'Información de lugares' }))

/** Cada tipo abre su lista, con esta fila que los elige enteros. */
export const TODO_EL_TIPO: Record<string, string> = {
  Plazas: 'Todas las plazas',
  Parques: 'Todos los parques',
  Escuelas: 'Todas las escuelas',
  Deporte: 'Todo el deporte',
  Súper: 'Todos los súper',
  Bancos: 'Todos los bancos',
}

/**
 * Elige una zona en la lista de zonas. `null` deja "Toda Zibatá".
 *
 * La lista es de la app y no un `select`: se abre con el botón y cada opción es un `option` del
 * listbox, así que se elige como cualquier otra opción y se espera a que la lista se cierre.
 */
export async function elegirZona(page: Page, nombre: string | null): Promise<void> {
  // A una zona concreta se llega como llegaría el historial del navegador, por su dirección, que es lo que hace también
  // tocar su marcador. Los tipos (Plazas, Parques, ...) se eligen en la lista.
  const zona = dataset.plazas.find((plaza) => plaza.name === nombre)
  if (zona) {
    const ruta = rutaZona(zona)
    await page.evaluate((destino) => {
      const base = location.pathname.replace(/\/(es|en)(\/.*)?$/, '/$1')
      history.pushState(null, '', `${base}/${destino}`)
      dispatchEvent(new PopStateEvent('popstate'))
    }, ruta)
    await page.waitForURL((url) => url.pathname.endsWith(`/${ruta}`))
    return
  }
  await page.getByRole('button', { name: 'Filtrar por zona' }).click()
  const lista = page.getByRole('listbox')
  await lista.waitFor()
  const todo = nombre ? TODO_EL_TIPO[nombre] : undefined
  if (todo) await lista.getByRole('option', { name: `${nombre}, Ver lista`, exact: true }).click()
  await lista.getByRole('option', { name: todo ?? nombre ?? 'Toda Zibatá', exact: true }).click()
  await lista.waitFor({ state: 'detached' })
}

/** La zona que muestra el botón ahora mismo. */
export const zonaElegida = (page: Page) =>
  page.getByRole('button', { name: 'Filtrar por zona' }).innerText()

/**
 * Marcador de una zona tal como lo alcanzaría una persona. Cuando el espacio no da ni para el punto
 * (pantallas muy estrechas con la vista alejada) se acerca la cámara con el selector de zonas, igual
 * que haría alguien que la busca, y se cierra el panel para dejar el mapa como estaba.
 */
export async function plazaMarker(page: Page, name: string): Promise<Locator> {
  const marker = page.locator(`button[data-mode][aria-label^="${name}, "]`)
  await marker.waitFor({ state: 'attached' })
  for (let attempt = 0; attempt < 3; attempt++) {
    // La colocación de marcadores se estabiliza cuando termina el movimiento de la cámara.
    await page.waitForTimeout(1200)
    if ((await marker.getAttribute('data-mode')) !== 'hidden') return marker
    await elegirZona(page, name)
    await page.waitForTimeout(1500)
    await page
      .getByRole('button', { name: 'Cerrar panel' })
      .first()
      .click({ timeout: 5000 })
      .catch(() => {})
  }
  throw new Error(`La plaza "${name}" no llega a tener marcador propio`)
}

/**
 * El mapa es el realista, pero se apaga con renderizado por software, y Playwright dibuja con SwiftShader
 * (sin GPU). Para probar el realismo, la página cree que hay una GPU de verdad: el nombre del renderizador
 * es lo único que se cambia, el dibujo sigue siendo en software.
 */
export async function conGpu(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const original = proto.getParameter
      proto.getParameter = function (this: WebGLRenderingContext, parametro: number) {
        // 0x9246 es UNMASKED_RENDERER_WEBGL
        return parametro === 0x9246
          ? 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)'
          : original.call(this, parametro)
      }
    }
  })
}

/**
 * El barrido de esquinas de la regla de docs/CATALOGO.md: por cada superficie redondeada y cada pieza
 * (botón, campo, imagen, otra superficie) a menos de un radio de una de sus esquinas, el radio de la
 * pieza tiene que ser el de fuera menos el margen y el margen igual por los dos lados.
 *
 * Tres casos con su propia regla, sin exenciones por nombre: lo redondo (pastilla, círculo o
 * `data-forma="redonda"`) pide el mismo hueco por los dos lados; una imagen recortada por
 * `overflow: hidden` pide estar a un borde; lo girado no tiene caja que medir.
 *
 * `malas` mira toda la página, pero `medidas` solo cuenta lo que está dentro de `raiz`: así una escena
 * puede exigir que su propia ventana haya pintado esquinas y no darse por buena con las del fondo.
 */
export function medirEsquinas(
  page: Page,
  raiz = 'body',
  alFinal = false,
): Promise<{ malas: string[]; medidas: number }> {
  return page.evaluate(
    ({ raiz, alFinal }) => {
      // Una superficie que se desplaza solo está en reposo en sus extremos: su borde de abajo cuenta con
      // el desplazamiento al final, y el de arriba con el desplazamiento al principio.
      if (alFinal) {
        for (const e of document.querySelectorAll('*')) {
          if (getComputedStyle(e).overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1) {
            e.scrollTop = e.scrollHeight
          }
        }
      }
      const num = (v: string) => Number.parseFloat(v) || 0
      const visible = (e: Element) => {
        const r = e.getBoundingClientRect()
        const s = getComputedStyle(e)
        return (
          r.width > 0 &&
          r.height > 0 &&
          s.visibility !== 'hidden' &&
          s.display !== 'none' &&
          Number(s.opacity) > 0.05
        )
      }
      const nombre = (e: Element) =>
        (e.getAttribute('aria-label') || e.textContent || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 20)
      const clase = (e: Element) =>
        String(e.getAttribute('class') ?? '')
          .split(' ')[0]
          ?.replace(/_[a-z0-9]{5,}_\d+$/i, '') || e.tagName.toLowerCase()
      const radios = (e: Element) => {
        const s = getComputedStyle(e)
        return {
          TL: num(s.borderTopLeftRadius),
          TR: num(s.borderTopRightRadius),
          BR: num(s.borderBottomRightRadius),
          BL: num(s.borderBottomLeftRadius),
        }
      }
      const tieneCaja = (e: Element) => {
        const s = getComputedStyle(e)
        const opaco =
          s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !/\/\s*0\)/.test(s.backgroundColor)
        return opaco || (num(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none')
      }
      const girado = (e: Element) => {
        const s = getComputedStyle(e)
        if (s.rotate !== 'none') return true
        const m = /matrix\(([^)]+)\)/.exec(s.transform)
        const v = m?.[1]?.split(',').map(Number) ?? []
        return Math.abs(v[1] ?? 0) > 0.01
      }
      const todos = [...document.querySelectorAll('body *')].filter(
        (e) => visible(e) && !e.closest('svg, canvas, [class*="maplibre"]') && !girado(e),
      )
      const superficies = new Set(
        todos.filter((e) => {
          const r = e.getBoundingClientRect()
          const R = Math.max(...Object.values(radios(e)))
          return (
            R >= 8 &&
            r.width > 80 &&
            r.height > 36 &&
            R < Math.min(r.width, r.height) / 2 - 1 &&
            tieneCaja(e) &&
            !e.matches('button, a, input, select, textarea')
          )
        }),
      )
      const piezas = todos.filter((e) => {
        const r = e.getBoundingClientRect()
        if (r.width < 12 || r.height < 12) return false
        // Una imagen dentro de un control es su contenido, y se mide el control.
        if (e.matches('img') && e.closest('a, button')) return false
        if (e.matches('button, input, select, textarea, img, a[href]')) {
          return e.matches('img, input, select, textarea, button') || tieneCaja(e)
        }
        return Math.max(...Object.values(radios(e))) > 0 && tieneCaja(e)
      })
      const malas: string[] = []
      let medidas = 0
      for (const pieza of piezas) {
        let p = pieza.parentElement
        let sup: Element | null = null
        let cortada = false
        let abajoNoEsReposo = false
        let arribaNoEsReposo = false
        const rc = pieza.getBoundingClientRect()
        while (p && p !== document.body) {
          // Lo que se desplaza (la superficie o la caja de dentro) solo está en reposo en sus extremos.
          if (getComputedStyle(p).overflowY !== 'visible' && p.scrollHeight > p.clientHeight + 1) {
            if (p.scrollTop + p.clientHeight < p.scrollHeight - 1) abajoNoEsReposo = true
            if (p.scrollTop > 1) arribaNoEsReposo = true
          }
          if (superficies.has(p)) {
            sup = p
            break
          }
          // Lo que un desplazamiento deja a medio ver (la última fila de una lista que se desplaza) no
          // está en reposo: su hueco con la esquina es el del recorte, no el del diseño.
          if (getComputedStyle(p).overflowY !== 'visible') {
            const c = p.getBoundingClientRect()
            if (rc.bottom > c.bottom + 0.5 || rc.top < c.top - 0.5) cortada = true
          }
          p = p.parentElement
        }
        if (!sup || cortada) continue
        const rs = sup.getBoundingClientRect()
        const Rs = radios(sup)
        const Rc = radios(pieza)
        const recortada = getComputedStyle(sup).overflow === 'hidden' && pieza.matches('img')
        const borde = num(getComputedStyle(sup).borderTopWidth)
        const lados = [
          ['TL', rc.left - rs.left, rc.top - rs.top],
          ['TR', rs.right - rc.right, rc.top - rs.top],
          ['BR', rs.right - rc.right, rs.bottom - rc.bottom],
          ['BL', rc.left - rs.left, rs.bottom - rc.bottom],
        ] as const
        for (const [k, gx, gy] of lados) {
          const R = Rs[k]
          if (R < 8 || gx < -0.5 || gy < -0.5 || gx >= R || gy >= R) continue
          if ((k[0] === 'B' && abajoNoEsReposo) || (k[0] === 'T' && arribaNoEsReposo)) continue
          const rad = Rc[k]
          // Solo cuenta lo de la escena: la tarjeta de búsqueda sigue detrás de cada ventana y daría
          // medidas aunque la ventana no hubiera pintado todavía.
          if (pieza.closest(raiz)) medidas += 1
          const quien = `${clase(sup)} R${R} ${k} <- ${clase(pieza)} "${nombre(pieza)}": margen ${gx.toFixed(1)} x ${gy.toFixed(1)}`
          if (recortada) {
            // Llena la superficie: su curva es la de fuera menos el borde, si el hueco es el borde.
            if (Math.max(gx, gy) > borde + 0.5)
              malas.push(`${quien}, recortada y a más que el borde`)
            continue
          }
          const redonda =
            rad >= Math.min(rc.width, rc.height) / 2 - 1 || pieza.matches('[data-forma="redonda"]')
          if (redonda) {
            if (Math.abs(gx - gy) > 1.5) malas.push(`${quien}, redonda con huecos distintos`)
            continue
          }
          const ideal = Math.max(0, R - Math.min(gx, gy))
          if (Math.abs(rad - ideal) > 1.5 || Math.abs(gx - gy) > 1.5) {
            malas.push(`${quien}, radio ${rad.toFixed(0)}, tocaba ${ideal.toFixed(0)}`)
          }
        }
      }
      return { malas, medidas }
    },
    { raiz, alFinal },
  )
}
