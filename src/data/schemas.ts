/**
 * Esquemas del modelo de datos comercial (Zod).
 *
 * Son la única fuente de verdad de la estructura: los usan los scripts de datos (validación en build e
 * importación CSV) y los tests. La app valida en runtime con `runtimeValidation.ts`, que comparte las reglas
 * de `rules.ts` sin cargar Zod en el navegador.
 * Los tipos del dominio se infieren de aquí (ver `src/types/domain.ts`).
 */
import { z } from 'zod'
import { CLASES_DE_LUGAR } from './puntos.ts'
import {
  E164_PATTERN,
  GOOGLE_PLACE_ID_PATTERN,
  HEX_COLOR_PATTERN,
  isGoogleMapsUrl,
  isSafePhotoSrc,
  isValidSource,
  isValidTimeRange,
  isWhatsappLink,
  LOCATION_CONFIDENCE,
  PLAZA_ADDRESS,
  RESEARCH_STATUS,
  SCHEMA_TYPES,
  SLUG_PATTERN,
  TIME_RANGE_PATTERN,
  UNIT_FLOORS,
} from './rules.ts'

export {
  DAY_KEYS,
  FIELD_SOURCE_PATTERN,
  isGoogleMapsUrl,
  LOCATION_CONFIDENCE,
  PUBLISHABLE_STATUS,
  RESEARCH_STATUS,
  SLUG_PATTERN,
  TIME_RANGE_PATTERN,
} from './rules.ts'

const slug = z
  .string()
  .regex(SLUG_PATTERN, 'Debe ser un identificador en minúsculas con guiones, p. ej. "paseo-zibata"')

const nonEmptyText = z.string().trim().min(1)

export const LocalizedTextSchema = z.object({
  es: nonEmptyText,
  en: nonEmptyText.optional(),
})

export const LatLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})

const httpUrl = z.httpUrl({ error: 'Debe ser una URL completa que empiece por https://' })

const position = z.tuple([z.number(), z.number()])
const linearRing = z.array(position).min(4, 'Un anillo necesita al menos 4 posiciones')

export const PlazaGeometrySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: z.array(linearRing).min(1) }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(z.array(linearRing).min(1)).min(1),
  }),
])

const timeRange = z
  .string()
  .regex(TIME_RANGE_PATTERN, 'Usa el formato "HH:MM-HH:MM" (24 h), p. ej. "08:00-22:00"')
  .refine(isValidTimeRange, 'La hora de apertura y la de cierre no pueden ser iguales')

/**
 * Horario semanal. Día ausente = sin información; lista vacía = cerrado ese día.
 * Un rango cuyo cierre es menor que la apertura cruza la medianoche ("18:00-02:00").
 */
export const HoursSchema = z
  .strictObject({
    mon: z.array(timeRange).optional(),
    tue: z.array(timeRange).optional(),
    wed: z.array(timeRange).optional(),
    thu: z.array(timeRange).optional(),
    fri: z.array(timeRange).optional(),
    sat: z.array(timeRange).optional(),
    sun: z.array(timeRange).optional(),
    note: nonEmptyText.optional(),
    /** El local se organiza por clases: la ficha avisa, antes del horario, que hay que consultar su disponibilidad. */
    byClasses: z.literal(true).optional(),
    /** El local conviene visitarlo con cita: la ficha lo recomienda, antes del horario, y avisa de consultar su disponibilidad. */
    byAppointment: z.literal(true).optional(),
    /** Se entra pagando: la ficha lo avisa, antes del horario, y pide consultar su disponibilidad. */
    paidAccess: z.literal(true).optional(),
  })
  // Un aviso por local, por decisión del propietario (2026-11-27): dos seguidos se leen como ruido.
  .refine(
    (horario) =>
      [horario.byClasses, horario.byAppointment, horario.paidAccess].filter(Boolean).length <= 1,
    'Un horario lleva un solo aviso (clases, cita o acceso de pago)',
  )

/**
 * Fotografía gestionada como asset propio (nunca Google Places ni scraping).
 * `src` es relativa a `public/` (sin "/" inicial) o una URL https de un almacenamiento propio.
 * `variants` lista anchos generados por `npm run images:optimize` junto a `src`
 * (`nombre-480.webp`, `nombre-480.avif`, …).
 */
export const PhotoSchema = z.strictObject({
  src: z
    .string()
    .trim()
    .min(1)
    .refine(isSafePhotoSrc, 'Usa una ruta relativa a public/ (sin "/" inicial) o una URL https'),
  alt: nonEmptyText,
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  variants: z.array(z.number().int().positive()).optional(),
  placeholder: z.string().regex(HEX_COLOR_PATTERN).optional(),
  credit: nonEmptyText.optional(),
})

const e164Phone = z
  .string()
  .regex(E164_PATTERN, 'Usa formato internacional sin espacios, p. ej. "+524421234567"')

/** Un negocio con WhatsApp Business puede dar un enlace en vez de un número; se acepta, pero solo de WhatsApp. */
const whatsappContact = z.union([
  e164Phone,
  httpUrl.refine(isWhatsappLink, 'Usa un teléfono internacional o un enlace https de WhatsApp'),
])

export const LinksSchema = z.strictObject({
  website: httpUrl.nullish(),
  instagram: httpUrl.nullish(),
  facebook: httpUrl.nullish(),
  tiktok: httpUrl.nullish(),
  whatsapp: whatsappContact.nullish(),
  // Reparto: el enlace lo da cada negocio; sin él no se dibuja botón (nunca uno que no lleve a nada).
  rappi: httpUrl.nullish(),
  uberEats: httpUrl.nullish(),
  didiFood: httpUrl.nullish(),
})

/** URL pública o verificación en sitio ("campo:AAAA-MM-DD"); ver isValidSource en rules.ts. */
const source = z
  .string()
  .refine(isValidSource, 'Usa una URL https o "campo:AAAA-MM-DD" (verificación en sitio)')

export const VerificationSchema = z.strictObject({
  status: z.enum(RESEARCH_STATUS),
  confidence: z.enum(LOCATION_CONFIDENCE),
  lastVerifiedAt: z.iso.date(),
  sources: z.array(source).min(1),
})

const googleMapsUrl = httpUrl.refine(isGoogleMapsUrl, 'Debe ser un enlace https de Google Maps')

/**
 * Dónde está un local dentro de su plaza, en partes y no en una frase, para que todas las fichas lo digan igual:
 * "Av. Paseo de las Pitahayas 55, Edificio A, Planta 1, Locales 137 y 138" (el edificio es su nombre o letra: "Edificio Liderazgo"). La calle y el número no
 * se repiten aquí: son los de la plaza, y una dirección que no coincide con la de su plaza es una de las dos mal.
 *
 * El orden de las claves es el orden en que se dice y el que sigue el archivo. Los locales son los rótulos tal
 * como los pone el negocio ("226", "110-A", "L-131"), en mayúsculas; un rango ("24 a 27") se escribe entero.
 * No hay referencias libres ("a un costado de..."): habría que traducirlas.
 */
export const UnitSchema = z
  .strictObject({
    edificio: z
      .string()
      .regex(
        /^[\p{L}0-9][\p{L}0-9 ]{0,29}$/u,
        'El edificio es su nombre o letra, sin signos (Liderazgo, A)',
      )
      .optional(),
    planta: z.enum(UNIT_FLOORS).optional(),
    /** Está en el Food Court de su plaza. */
    foodCourt: z.literal(true).optional(),
    locales: z
      .array(
        z
          .string()
          .regex(/^[A-Z]{0,2}-?[0-9]{1,3}(-?[A-Z])?$/, 'Un local es como 226, 110-A o L-131'),
      )
      .min(1)
      .max(8)
      .optional(),
    /** Un puesto en medio del pasillo: `true` es "Isla" a secas y un número es "Isla 5". */
    isla: z
      .union([z.literal(true), z.string().regex(/^[0-9]{1,3}$/, 'Una isla es su número')])
      .optional(),
  })
  .refine((unit) => Object.keys(unit).length > 0, 'El local no puede ir vacío')

export const PlaceSchema = z.strictObject({
  id: slug,
  slug: slug,
  name: nonEmptyText,
  plazaId: slug,
  /**
   * Los giros del local, **en orden**: el primero es lo que lo define (El Hornero: parrilla
   * argentina, pizza) y decide el icono, el de la ilustración redonda y la cocina del marcado. Los
   * demás suman, sin jerarquía: la tarjeta nombra los que caben con su icono y resume el resto con
   * "+N". La posición ya dice qué manda, así que no hay un segundo nivel que decidir.
   *
   * La categoría no se escribe aquí: se deduce de los giros con el catálogo.
   */
  giros: z.array(slug).min(1).max(3),
  /**
   * La descripción la escribe el propio negocio, en español. El inglés es una traducción
   * generada: la ficha la marca como tal y deja ver el original. Sin `en`, se lee el original.
   */
  description: LocalizedTextSchema.nullable(),
  hours: HoursSchema.nullable(),
  location: LatLngSchema.nullable(),
  /**
   * Ubicación propia del local (`location`) y su enlace de Maps: solo cuando está verificada y es la
   * actual. Si faltan, la ficha lleva a la plaza, que siempre es correcta.
   */
  googleMapsUri: googleMapsUrl.nullable(),
  googlePlaceId: z
    .string()
    .regex(GOOGLE_PLACE_ID_PATTERN, 'Identificador de Google Place no válido')
    .nullable(),
  phone: e164Phone.nullable(),
  photos: z.array(PhotoSchema),
  links: LinksSchema,
  /** Dónde está dentro de su plaza. La calle y el número son los de la plaza (`plaza.address`). */
  unit: UnitSchema.optional(),
  active: z.boolean(),
  /**
   * Cerrado temporalmente: por obra, vacaciones o cambio de dueño.
   *
   * No es lo mismo que `active: false`, que es la baja definitiva y saca al local del catálogo.
   * Aquí el local sigue existiendo, se busca y se encuentra; lo que cambia es que la guía avisa
   * de que ir hoy es perder el viaje, y deja de contarlo como abierto.
   *
   * Tampoco es lo mismo que vaciarle el horario. Un local sin horario es uno del que la guía no
   * sabe nada; este es uno del que sabe bastante, y callarlo mandaría gente a una puerta cerrada.
   *
   * El motivo sale de una lista cerrada para poder decirlo en los dos idiomas sin traducir texto
   * libre. `desde` es la fecha en que empezó, y no hay fecha de reapertura: mientras el negocio no
   * la dé, inventarla sería inventar un dato. La revisión por temporada es la que tiene que
   * preguntar por los que llevan meses así, porque "cerrado temporalmente" desde hace dos años es
   * un dato falso con otro nombre.
   */
  cierre: z
    .strictObject({
      motivo: z.enum(['remodelacion', 'vacaciones', 'traspaso']),
      desde: z.iso.date(),
    })
    .optional(),
  verification: VerificationSchema.optional(),
})

export const PlazaSchema = z.strictObject({
  id: slug,
  slug: slug,
  name: nonEmptyText,
  description: LocalizedTextSchema.nullable(),
  /**
   * Solo la calle y el número: "Av. Paseo de las Pitahayas 55". Sin el nombre de la zona (es la primera fila de la
   * ficha), sin Zibatá, sin código postal, sin estado y sin locales (esos son de cada negocio, en `unit`). Las
   * fichas de sus locales parten de esta línea.
   */
  address: nonEmptyText
    .regex(
      PLAZA_ADDRESS,
      'La dirección es solo la calle y el número (Av. Paseo de las Pitahayas 55)',
    )
    .nullable(),
  coordinates: LatLngSchema,
  /**
   * Un punto de interés: un solo negocio en su propio lugar, sin contorno, sin página de zona y fuera de las listas
   * de zonas. La regla para distinguirlo de una zona está en docs/DATOS.md y su estructura la exige `validateRelations`.
   */
  tipo: z.literal('punto').optional(),
  /** Qué es el lugar (plaza, parque, escuela...). Manda en el color, el ícono, el filtro y los sellos. */
  clase: z.enum(CLASES_DE_LUGAR),
  /** El contorno. Toda zona lo lleva; un punto de interés, nunca. */
  geometry: PlazaGeometrySchema.optional(),
  active: z.boolean(),
  /**
   * Plaza confirmada y en construcción: aparece en el mapa y en la lista con la leyenda
   * "Próximamente", sin locales, y no entra en filtros ni conteos.
   */
  comingSoon: z.boolean().optional(),
  /**
   * Enlace de Google Maps de la plaza aportado y comprobado por quien mantiene la guía. Con él, "Cómo
   * llegar" abre ese sitio exacto en vez de buscar por nombre y dirección.
   */
  googleMapsUri: googleMapsUrl.optional(),
  placeIds: z.array(slug),
  categories: z.array(slug),
  /** Procedencia de la ubicación, para saber qué plazas conviene verificar en campo. */
  locationConfidence: z.enum(LOCATION_CONFIDENCE),
  locationSource: nonEmptyText,
  verification: VerificationSchema.optional(),
})

/**
 * Un giro: el tag que llevan los locales. Cada uno tiene su dibujo, salvo el marcado como `general`,
 * que es el cajón de "es esto, en general" de su categoría y comparte dibujo con ella.
 */
export const GiroSchema = z.strictObject({
  id: slug,
  label: LocalizedTextSchema,
  icon: nonEmptyText,
  synonyms: z.array(nonEmptyText),
  general: z.boolean().optional(),
})

/**
 * El slug que sale a la URL, por idioma. NO es el identificador: `id` es la clave estable con la
 * que los locales se relacionan con su categoría y nunca cambia, mientras que el slug es cara
 * pública y se puede retocar sin tocar un solo dato. Hoy el de español coincide con el id por
 * historia, no por obligación.
 */
export const LocalizedSlugSchema = z.strictObject({ es: slug, en: slug })

/**
 * Un sector: el nivel por encima de las categorías ("Comida y Bebida", "Súper y tiendas"). Agrupa categorías y no
 * tiene giros ni locales propios. El slug es cara pública de su futura página; el `id` es la clave estable.
 */
export const SectorSchema = z.strictObject({
  id: slug,
  slug: LocalizedSlugSchema,
  label: LocalizedTextSchema,
  icon: nonEmptyText,
  order: z.number().int(),
})

export const CategorySchema = z.strictObject({
  id: slug,
  slug: LocalizedSlugSchema,
  /**
   * El sector al que pertenece. Opcional mientras el archivo no declara `sectors`; con `sectors`, todas las
   * categorías lo llevan (lo comprueba `validateRelations`, no el esquema, porque necesita el otro archivo de la lista).
   */
  sectorId: slug.optional(),
  label: LocalizedTextSchema,
  icon: nonEmptyText,
  /** Tono (0-359) de la placa de color en listas y fichas; sin él se usa un neutro. */
  hue: z.number().int().min(0).max(359).optional(),
  /** Tipo de schema.org de los locales de la categoría; sin él, `LocalBusiness`. */
  schemaType: z.enum(SCHEMA_TYPES).optional(),
  order: z.number().int(),
  synonyms: z.array(nonEmptyText),
  giros: z.array(GiroSchema).min(1),
})

const datasetMeta = {
  $schema: z.string().optional(),
  version: z.literal(1),
  updatedAt: z.iso.date(),
}

export const CategoriesFileSchema = z.strictObject({
  ...datasetMeta,
  /** Los sectores. Ausente en un archivo anterior a su creación, que equivale a "sin sectores". */
  sectors: z.array(SectorSchema).optional(),
  categories: z.array(CategorySchema),
})
export const PlazasFileSchema = z.strictObject({ ...datasetMeta, plazas: z.array(PlazaSchema) })
export const PlacesFileSchema = z.strictObject({ ...datasetMeta, places: z.array(PlaceSchema) })

/**
 * Lo que se borró desde el panel. Su dirección antigua deja de ser un 404 y se reencamina con un 301
 * (ver `worker/redireccion.ts`). Cada tipo tiene su propio espacio de nombres: el slug de un local
 * borrado y el de una plaza borrada no compiten entre sí.
 */
const RedirectPlaceSchema = z.strictObject({
  kind: z.literal('place'),
  /** El id con el que cada dispositivo lo guardó (favoritos, visitas, notas). */
  id: slug,
  slug,
  /** La plaza donde estaba. Puede haberse borrado después: entonces la dirección va a la portada. */
  plazaId: slug,
  /**
   * Los giros que tenía. Quien lo marcó sigue teniendo ese gusto aunque el local ya no exista, y el
   * algoritmo lo usa para recomendar cosas parecidas (ver `girosOfRetired` en el catálogo).
   */
  giros: z.array(slug).min(1).max(3),
})
const RedirectPlazaSchema = z.strictObject({
  kind: z.literal('plaza'),
  id: slug,
  slug,
})
/**
 * Una dirección que cambió desde el panel. El `slug` es el ANTIGUO y el destino no se guarda: se resuelve
 * por `id` al cargar (el slug actual de esa entidad, o su borrado si se borró después). Así una cadena
 * A a B a C lleva de A y de B directo a C, sin saltos intermedios y sin filas que reescribir.
 */
const RedirectPlaceSlugSchema = z.strictObject({
  kind: z.literal('place-slug'),
  id: slug,
  slug,
})
const RedirectPlazaSlugSchema = z.strictObject({
  kind: z.literal('plaza-slug'),
  id: slug,
  slug,
})
/**
 * El slug de una categoría o de un sector es uno por idioma: la fila dice de cuál es el antiguo. `category-sector` es
 * una categoría que se convirtió en sector: el `slug` es el de la categoría y el `id`, el del sector.
 */
const RedirectCategorySlugSchema = z.strictObject({
  kind: z.enum(['category-slug', 'sector-slug', 'category-sector']),
  id: slug,
  lang: z.enum(['es', 'en']),
  slug,
})
export const RedirectSchema = z.discriminatedUnion('kind', [
  RedirectPlaceSchema,
  RedirectPlazaSchema,
  RedirectPlaceSlugSchema,
  RedirectPlazaSlugSchema,
  RedirectCategorySlugSchema,
])
export type Redirect = z.infer<typeof RedirectSchema>

export const RedirectsFileSchema = z.strictObject({
  ...datasetMeta,
  redirects: z.array(RedirectSchema),
})
