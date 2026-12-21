/**
 * Validación de relaciones entre colecciones (lo que Zod no puede ver archivo por archivo):
 * IDs duplicados, referencias inexistentes, campos derivados desincronizados y coordenadas
 * fuera de Zibatá. La usan la app en runtime y `npm run data:validate` en build.
 */
import type { Category, LatLng, Place, Plaza, Sector, Zona } from '../types/domain.ts'
import { esPunto } from './puntos.ts'
import { PUBLISHABLE_STATUS } from './rules.ts'
import type { Redirect } from './schemas.ts'

export type IssueLevel = 'error' | 'warning'
export type DatasetName =
  | 'categories'
  | 'plazas'
  | 'places'
  | 'redirects'
  | 'ajustes-edificios'
  | 'volumenes-plaza'
  | 'volumenes-propios'

export interface DataIssue {
  level: IssueLevel
  dataset: DatasetName
  id?: string
  message: string
}

export interface CommercialDataset {
  /** Los sectores que agrupan las categorías; ausente si el archivo todavía no los declara. */
  sectors?: Sector[]
  categories: Category[]
  plazas: Plaza[]
  places: Place[]
}

export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export function isWithinBounds({ lat, lng }: LatLng, bounds: Bounds): boolean {
  return lng >= bounds.west && lng <= bounds.east && lat >= bounds.south && lat <= bounds.north
}

type Ring = readonly (readonly number[])[]

/** Punto dentro de un anillo (ray casting, lng/lat planos: suficiente a escala de una plaza). */
function insideRing([lng, lat]: readonly number[], ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i] ?? []
    const [xj = 0, yj = 0] = ring[j] ?? []
    if (
      yi > (lat ?? 0) !== yj > (lat ?? 0) &&
      (lng ?? 0) < ((xj - xi) * ((lat ?? 0) - yi)) / (yj - yi) + xi
    ) {
      inside = !inside
    }
  }
  return inside
}

/** ¿Está el punto dentro de la geometría de la plaza (respetando huecos)? */
export function isInsidePlazaGeometry({ lat, lng }: LatLng, geometry: Zona['geometry']): boolean {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polygons.some(
    ([outer, ...holes]) =>
      outer !== undefined &&
      insideRing([lng, lat], outer) &&
      !holes.some((hole) => insideRing([lng, lat], hole)),
  )
}

function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value)
    seen.add(value)
  }
  return [...duplicates]
}

/** Categorías de los locales activos de una plaza, en el orden de la taxonomía. */
export function deriveCategoryIds(
  placesOfPlaza: readonly Pick<Place, 'active' | 'giros'>[],
  categories: readonly Category[],
): string[] {
  const categoryOfGiro = new Map(
    categories.flatMap((category) => category.giros.map((giro) => [giro.id, category.id] as const)),
  )
  const used = new Set(
    placesOfPlaza
      .filter((place) => place.active)
      .flatMap((place) => place.giros.map((giro) => categoryOfGiro.get(giro)))
      .filter((id): id is string => id !== undefined),
  )
  return [...categories]
    .sort((a, b) => a.order - b.order)
    .filter((category) => used.has(category.id))
    .map((category) => category.id)
}

/**
 * Recalcula los campos derivados de cada plaza (`placeIds`, `categories`) a partir de los locales.
 * Conserva el orden existente de `placeIds` y añade al final los locales nuevos.
 */
export function syncPlazaDerivedFields(dataset: CommercialDataset): Plaza[] {
  return dataset.plazas.map((plaza) => {
    const placesOfPlaza = dataset.places.filter((place) => place.plazaId === plaza.id)
    const ids = new Set(placesOfPlaza.map((place) => place.id))
    const kept = plaza.placeIds.filter((id) => ids.has(id))
    const added = placesOfPlaza.map((place) => place.id).filter((id) => !kept.includes(id))
    return {
      ...plaza,
      placeIds: [...kept, ...added],
      categories: deriveCategoryIds(placesOfPlaza, dataset.categories),
    }
  })
}

function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value))
}

/**
 * Los sectores y su relación con las categorías. O el archivo declara sectores y **toda** categoría tiene el suyo,
 * o no declara ninguno y ninguna categoría lo menciona: un estado a medias dejaría categorías sin lugar en el filtro.
 */
function validarSectores(
  { sectors, categories }: CommercialDataset,
  error: (d: DatasetName, message: string, id?: string) => void,
  warn: (d: DatasetName, message: string, id?: string) => void,
): void {
  if (sectors === undefined) {
    for (const category of categories) {
      if (category.sectorId) {
        error(
          'categories',
          `La categoría "${category.id}" tiene sectorId, pero el archivo no declara sectores`,
          category.id,
        )
      }
    }
    return
  }
  for (const dup of findDuplicates(sectors.map((s) => s.id))) {
    error('categories', `ID de sector duplicado: "${dup}"`, dup)
  }
  // Los slugs de sector, como los de categoría, van a la URL: únicos dentro de cada idioma.
  for (const locale of ['es', 'en'] as const) {
    for (const dup of findDuplicates(sectors.map((s) => s.slug[locale]))) {
      error('categories', `Slug de sector duplicado en ${locale}: "${dup}"`, dup)
    }
  }
  const ids = new Set(sectors.map((s) => s.id))
  const usados = new Set<string>()
  for (const category of categories) {
    if (!category.sectorId) {
      error('categories', `La categoría "${category.id}" no tiene sector`, category.id)
    } else if (!ids.has(category.sectorId)) {
      error(
        'categories',
        `La categoría "${category.id}" apunta al sector "${category.sectorId}", que no existe`,
        category.id,
      )
    } else {
      usados.add(category.sectorId)
    }
  }
  for (const sector of sectors) {
    // Aviso y no error: un sector recién creado puede esperar su primera categoría sin atascar el guardado.
    if (!usados.has(sector.id))
      warn('categories', `El sector "${sector.id}" no tiene categorías`, sector.id)
  }
}

export function validateRelations(dataset: CommercialDataset, bounds?: Bounds): DataIssue[] {
  const issues: DataIssue[] = []
  const error = (d: DatasetName, message: string, id?: string) =>
    issues.push({ level: 'error', dataset: d, id, message })
  const warn = (d: DatasetName, message: string, id?: string) =>
    issues.push({ level: 'warning', dataset: d, id, message })

  const { categories, plazas, places } = dataset

  for (const dup of findDuplicates(categories.map((c) => c.id))) {
    error('categories', `ID de categoría duplicado: "${dup}"`, dup)
  }
  // Los slugs van a la URL, así que deben ser únicos DENTRO de cada idioma: dos categorías con el
  // mismo slug en inglés harían ambigua /en/area/x?category=…, y el filtro resolvería a la primera.
  // Entre idiomas no importa que se repitan: viven en árboles distintos.
  for (const locale of ['es', 'en'] as const) {
    for (const dup of findDuplicates(categories.map((c) => c.slug[locale]))) {
      error('categories', `Slug de categoría duplicado en ${locale}: "${dup}"`, dup)
    }
  }
  validarSectores(dataset, error, warn)
  for (const category of categories) {
    for (const dup of findDuplicates(category.giros.map((giro) => giro.id))) {
      error('categories', `Giro duplicado "${dup}" en "${category.id}"`, category.id)
    }
  }
  for (const dup of findDuplicates(plazas.map((p) => p.id))) {
    error('plazas', `ID de plaza duplicado: "${dup}"`, dup)
  }
  for (const dup of findDuplicates(plazas.map((p) => p.slug))) {
    error('plazas', `Slug de plaza duplicado: "${dup}"`, dup)
  }
  for (const dup of findDuplicates(places.map((p) => p.id))) {
    error('places', `ID de local duplicado: "${dup}"`, dup)
  }
  for (const dup of findDuplicates(places.map((p) => p.slug))) {
    error('places', `Slug de local duplicado: "${dup}"`, dup)
  }

  const giroIds = new Set(categories.flatMap((c) => c.giros.map((giro) => giro.id)))
  for (const dup of findDuplicates(categories.flatMap((c) => c.giros.map((giro) => giro.id)))) {
    error('categories', `El giro "${dup}" está en más de una categoría`)
  }
  const plazaById = new Map(plazas.map((p) => [p.id, p]))
  const placeById = new Map(places.map((p) => [p.id, p]))

  for (const place of places) {
    const plaza = plazaById.get(place.plazaId)
    if (!plaza) {
      error('places', `La plaza "${place.plazaId}" no existe`, place.id)
    } else if (place.active && !plaza.active) {
      // Un error y no un aviso: un local abierto en una plaza que no abre es un dato incoherente, y
      // vale en los dos sentidos (crear o mover el local, y desactivar la plaza con locales dentro).
      error(
        'places',
        `El local "${place.name}" está visible y su plaza "${plaza.name}" no está activa. Una plaza que no abre no puede tener locales abiertos: oculta o mueve el local, o activa la plaza.`,
        place.id,
      )
    }

    for (const giro of place.giros) {
      if (!giroIds.has(giro)) error('places', `El giro "${giro}" no existe`, place.id)
    }
    for (const dup of findDuplicates(place.giros)) {
      error('places', `Giro repetido "${dup}"`, place.id)
    }

    if (place.active && !place.verification) {
      warn('places', 'Local activo sin verificación (estado, confianza, fecha y fuentes)', place.id)
    } else if (place.active && place.verification) {
      if (!PUBLISHABLE_STATUS.includes(place.verification.status)) {
        error(
          'places',
          `Un local con estado "${place.verification.status}" no puede publicarse como activo`,
          place.id,
        )
      }
    }

    if (bounds && place.location && !isWithinBounds(place.location, bounds)) {
      error('places', 'Las coordenadas del local están fuera del área de Zibatá', place.id)
    } else if (
      plaza?.geometry &&
      place.location &&
      !isInsidePlazaGeometry(place.location, plaza.geometry)
    ) {
      warn(
        'places',
        `Las coordenadas del local quedan fuera del polígono de "${plaza.id}"`,
        place.id,
      )
    }
  }

  for (const plaza of plazas) {
    if (bounds && !isWithinBounds(plaza.coordinates, bounds)) {
      error('plazas', 'Las coordenadas de la plaza están fuera del área de Zibatá', plaza.id)
    }
    // La clase y la forma tienen que ser coherentes: un punto nunca es una plaza, y una zona nunca es un parque ni un comercio.
    if (esPunto(plaza) && plaza.clase === 'plaza') {
      error('plazas', 'Un punto de interés no puede ser de clase plaza', plaza.id)
    }
    if (!esPunto(plaza) && ['parque', 'supermercado', 'banco'].includes(plaza.clase)) {
      error('plazas', `Una zona no puede ser de clase ${plaza.clase}`, plaza.id)
    }
    if (esPunto(plaza)) {
      // La regla de qué es un punto la decide una persona (docs/DATOS.md); aquí solo se exige su forma.
      if (plaza.geometry) error('plazas', 'Un punto de interés no lleva contorno', plaza.id)
      // Cero se tolera (el local se puede borrar antes que su punto); dos ya sería una zona.
      const suyos = places.filter((place) => place.plazaId === plaza.id).length
      // Un parque en obra es un punto "próximamente": todavía no tiene negocio ni contorno que dibujar.
      if (plaza.comingSoon && suyos > 0) {
        error('plazas', 'Un punto de interés "próximamente" no puede tener locales', plaza.id)
      }
      if (suyos > 1) {
        error('plazas', `Un punto de interés es un solo local y este tiene ${suyos}`, plaza.id)
      }
      // Los clics de salida se cuentan por id, sea de local o de zona: compartirlo los sumaría.
      if (placeById.has(plaza.id)) {
        error('plazas', 'Un punto de interés no puede compartir su id con un local', plaza.id)
      }
    } else if (!plaza.geometry) {
      error('plazas', 'Una zona necesita contorno', plaza.id)
    } else if (!isInsidePlazaGeometry(plaza.coordinates, plaza.geometry)) {
      // El marcador se ancla en `coordinates` y el volumen se dibuja con `geometry`: deben coincidir.
      error('plazas', 'El punto de la plaza queda fuera de su propio polígono', plaza.id)
    }

    for (const dup of findDuplicates(plaza.placeIds)) {
      error('plazas', `El local "${dup}" aparece repetido en placeIds`, plaza.id)
    }
    for (const placeId of plaza.placeIds) {
      const place = placeById.get(placeId)
      if (!place) {
        error('plazas', `placeIds referencia un local inexistente: "${placeId}"`, plaza.id)
      } else if (place.plazaId !== plaza.id) {
        error('plazas', `El local "${placeId}" pertenece a la plaza "${place.plazaId}"`, plaza.id)
      }
    }

    const placesOfPlaza = places.filter((place) => place.plazaId === plaza.id)
    const missing = placesOfPlaza.filter((place) => !plaza.placeIds.includes(place.id))
    for (const place of missing) {
      error('plazas', `Falta el local "${place.id}" en placeIds`, plaza.id)
    }

    const expectedCategories = deriveCategoryIds(placesOfPlaza, categories)
    if (!sameMembers(expectedCategories, plaza.categories)) {
      error(
        'plazas',
        `categories no coincide con los locales activos (esperado: ${expectedCategories.join(', ') || 'ninguna'})`,
        plaza.id,
      )
    }

    if (plaza.active && !placesOfPlaza.some((place) => place.active)) {
      warn('plazas', 'Plaza activa sin locales activos', plaza.id)
    }
  }

  return issues
}

/**
 * Cobertura de traducciones.
 *
 * Zod deja `en` opcional a propósito: un texto puede llegar solo en español y traducirse después.
 * El problema es publicarlo así, que deja al visitante inglés leyendo español sin aviso. Pasó con
 * trece locales y pasó la validación sin quejarse, porque nadie lo comprobaba. Esta sí.
 *
 * Va aparte de `validateRelations` y no dentro: las pruebas construyen catálogos mínimos que no
 * necesitan traducciones, y la comprobación es del conjunto publicado, no de la estructura. La llama
 * `npm run data:validate` (y por tanto el build y el despliegue).
 */
export function validateTranslations(dataset: CommercialDataset): DataIssue[] {
  const issues: DataIssue[] = []
  const missing = (dataset: DatasetName, what: string, id: string) =>
    issues.push({
      level: 'error',
      dataset,
      id,
      message: `Falta la traducción al inglés de ${what}`,
    })

  for (const place of dataset.places) {
    if (place.description && !place.description.en) missing('places', 'la descripción', place.id)
  }
  for (const plaza of dataset.plazas) {
    if (plaza.description && !plaza.description.en) missing('plazas', 'la descripción', plaza.id)
  }
  for (const category of dataset.categories) {
    if (!category.label.en) missing('categories', 'la etiqueta de la categoría', category.id)
    for (const giro of category.giros) {
      if (!giro.label.en) missing('categories', `la etiqueta del giro "${giro.id}"`, category.id)
    }
  }

  return issues
}

/**
 * El espacio de direcciones de una fila: `/lugar/x` o `/zona/x`. Una fila de borrado y una de cambio de
 * slug del mismo espacio no pueden compartir slug, así que se comparan por familia y no por `kind`.
 */
// Viven aquí y no en schemas.ts: este archivo lo carga la app, y un import de valor desde schemas.ts
// arrastraría Zod al paquete inicial (presupuesto `initialJs`).
export type FamiliaDeRedireccion =
  | 'place'
  | 'plaza'
  | 'category-es'
  | 'category-en'
  | 'sector-es'
  | 'sector-en'
export const familiaDeRedireccion = (fila: Redirect): FamiliaDeRedireccion => {
  if (fila.kind === 'category-slug' || fila.kind === 'category-sector')
    return `category-${fila.lang}`
  if (fila.kind === 'sector-slug') return `sector-${fila.lang}`
  return fila.kind === 'place' || fila.kind === 'place-slug' ? 'place' : 'plaza'
}

/** `true` si la fila es el borrado de una entidad; `false` si es un cambio de dirección. */
export const esBorrado = (fila: Pick<Redirect, 'kind'>): boolean =>
  fila.kind === 'place' || fila.kind === 'plaza'
/**
 * Las redirecciones de lo que se borró o cambió de dirección. Un slug que vuelve a existir competiría con
 * su propia redirección (el 301 ganaría y la ficha nunca se vería). Un local cuya plaza se borró después
 * sigue siendo válido: su dirección va a la portada, no a un 404, y lo dice la redirección de la plaza.
 *
 * Las filas de cambio de slug (`place-slug`, `plaza-slug`) guardan el slug antiguo: ese no puede ser el
 * actual de nadie, pero sí puede ser el id de la propia entidad (los ids no cambian), así que ahí solo se
 * compara con los slugs vivos. Su `id` tiene que existir, vivo o borrado desde el panel.
 */
export function validateRedirects(
  redirects: readonly Redirect[],
  dataset: CommercialDataset,
): DataIssue[] {
  const issues: DataIssue[] = []
  const error = (id: string, message: string) =>
    issues.push({ level: 'error', dataset: 'redirects', id, message })
  const slugsVivos: Record<FamiliaDeRedireccion, Set<string>> = {
    place: new Set(dataset.places.map((place) => place.slug)),
    plaza: new Set(dataset.plazas.map((plaza) => plaza.slug)),
    'category-es': new Set(dataset.categories.map((categoria) => categoria.slug.es)),
    'category-en': new Set(dataset.categories.map((categoria) => categoria.slug.en)),
    'sector-es': new Set(dataset.sectors?.map((sector) => sector.slug.es)),
    'sector-en': new Set(dataset.sectors?.map((sector) => sector.slug.en)),
  }
  const idsDeCategorias = new Set(dataset.categories.map((categoria) => categoria.id))
  const idsDeSectores = new Set(dataset.sectors?.map((sector) => sector.id))
  const idsVivos: Record<FamiliaDeRedireccion, Set<string>> = {
    place: new Set(dataset.places.map((place) => place.id)),
    plaza: new Set(dataset.plazas.map((plaza) => plaza.id)),
    'category-es': idsDeCategorias,
    'category-en': idsDeCategorias,
    'sector-es': idsDeSectores,
    'sector-en': idsDeSectores,
  }
  // Las categorías no dejan fila de borrado (una categoría vacía no tiene página): al borrar una, el
  // panel quita sus cambios de dirección, así que aquí un id de categoría ausente es un error.
  const idsBorrados: Record<FamiliaDeRedireccion, Set<string>> = {
    place: new Set(redirects.filter((fila) => fila.kind === 'place').map((fila) => fila.id)),
    plaza: new Set(redirects.filter((fila) => fila.kind === 'plaza').map((fila) => fila.id)),
    'category-es': new Set(),
    'category-en': new Set(),
    'sector-es': new Set(),
    'sector-en': new Set(),
  }
  const vistos = new Set<string>()
  for (const fila of redirects) {
    const familia = familiaDeRedireccion(fila)
    const clave = `${familia}:${fila.slug}`
    if (vistos.has(clave)) error(fila.slug, 'Slug repetido')
    vistos.add(clave)

    const [nombre, elNombre] = familia.startsWith('sector')
      ? ['un sector', 'El sector']
      : familia === 'place'
        ? ['un local', 'El local']
        : familia === 'plaza'
          ? ['una plaza', 'La plaza']
          : ['una categoría', 'La categoría']
    if (!esBorrado(fila) && slugsVivos[familia].has(fila.slug)) {
      error(
        fila.slug,
        `Hay ${nombre} con ese slug: su dirección no puede ser también una redirección, y el 301 taparía la ficha`,
      )
    }
    if (esBorrado(fila)) {
      // Una fila de borrado es más estricta: ni su slug ni su id pueden ser el slug o el id de uno vivo.
      const vivo = (valor: string) => idsVivos[familia].has(valor) || slugsVivos[familia].has(valor)
      if (vivo(fila.slug) || vivo(fila.id)) {
        error(
          fila.slug,
          familia === 'place'
            ? 'Hay un local con ese slug o id: su dirección no puede ser también una redirección, y heredaría los favoritos y las notas del que se borró'
            : 'Hay una plaza con ese slug o id: su dirección no puede ser también una redirección',
        )
      }
      if (
        fila.kind === 'place' &&
        !idsVivos.plaza.has(fila.plazaId) &&
        !idsBorrados.plaza.has(fila.plazaId)
      ) {
        error(fila.slug, `La plaza "${fila.plazaId}" no existe ni se borró desde el panel`)
      }
    } else if (fila.kind === 'category-sector') {
      if (!idsDeSectores.has(fila.id)) {
        error(
          fila.slug,
          `El sector "${fila.id}" no existe: no hay a dónde llevar la dirección antigua`,
        )
      }
    } else if (!idsVivos[familia].has(fila.id) && !idsBorrados[familia].has(fila.id)) {
      error(
        fila.slug,
        `${elNombre} "${fila.id}" no existe ni se borró desde el panel: no hay a dónde llevar la dirección antigua`,
      )
    }
  }
  return issues
}
