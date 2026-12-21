/**
 * Volúmenes dibujados a mano para lo que los datos abiertos no traen.
 *
 * Vive en `data/geographic/volumenes-propios.json` y tiene dos partes:
 *
 *  - `plazas`: las piezas de una zona que no tiene edificios abiertos y que, además, no es un solo bloque (unas
 *    canchas con su caseta, o un lote con foodtrucks). En vez del prisma único que el mapa saca del contorno
 *    (`volumenes-plaza.json`), la zona lleva las piezas que se ven en el satélite. Una zona con piezas aquí no
 *    recibe el prisma generado (salvo que su regla lleve `replaceExisting`).
 *  - `sueltos`: un edificio que **no es una zona**: está en el mapa y no tiene página, marcador ni locales. Entra
 *    entre los edificios base (teselas, mallas del realismo y árboles lo ven como cualquier otro) y se retira
 *    cuando los datos abiertos traen su huella: `map:build` falla si una huella abierta lo cubre.
 *
 * Sin dependencias del paquete inicial de la app: solo lo usan `data:validate` y `map:build`.
 */
import { z } from 'zod'
import { SLUG_PATTERN } from './rules.ts'

const posicion = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])

export const PiezaSchema = z.strictObject({
  /** Qué es: "Cancha 1", "Caseta", "Foodtruck". Solo para quien lea el archivo. */
  nombre: z.string().trim().min(1).max(60),
  /** Metros. Una cancha es casi plana; un foodtruck, de unos tres. */
  height: z.number().min(0.3).max(30),
  /** Anillo cerrado, [lng, lat]. */
  anillo: z.array(posicion).min(4, 'Un anillo necesita al menos 4 posiciones'),
})

/**
 * Un edificio que está en el mapa sin ser una zona. Nada de esto se inventa: la procedencia del contorno y la
 * de la altura son campos obligatorios y se escriben con palabras.
 */
export const SueltoSchema = z.strictObject({
  /** Identificador estable; sin acentos ni espacios. */
  id: z.string().regex(SLUG_PATTERN),
  /** Qué es, para quien lea el archivo. */
  nombre: z.string().trim().min(1).max(60),
  /** Metros. */
  height: z.number().min(0.3).max(60),
  /** Anillo cerrado, [lng, lat]: el contorno tal como se ve en el techo, sin reducir. */
  anillo: z.array(posicion).min(4, 'Un anillo necesita al menos 4 posiciones'),
  /** De dónde sale el contorno: la imagen, la fecha y, si la hubo, la visita en sitio. */
  fuente: z.string().trim().min(20).max(500),
  /** De dónde sale la altura. Si es una estimación, se dice: no se presenta como dato. */
  alturaNota: z.string().trim().min(10).max(300),
  /** Cuándo se dibujó (AAAA-MM-DD). */
  creado: z.iso.date(),
  /** Qué tiene que pasar para retirarlo. */
  retirarCuando: z.string().trim().min(10).max(300),
})

/** Lo que comparten una calle y una cancha dibujadas a mano: qué es, de dónde sale y cuándo sobra. */
const trazo = {
  id: z.string().regex(SLUG_PATTERN),
  nombre: z.string().trim().min(1).max(60),
  fuente: z.string().trim().min(20).max(500),
  creado: z.iso.date(),
  retirarCuando: z.string().trim().min(10).max(300),
}

/** Una calle de servicio que los datos abiertos no traen: el acceso o el estacionamiento por el que se llega. */
export const ViaPropiaSchema = z.strictObject({
  ...trazo,
  linea: z.array(posicion).min(2),
  /** Sin ella es calle de servicio; `path` es un andador peatonal. */
  clase: z.enum(['service', 'path']).optional(),
  /** Una unión corta: el recorte de banquetas no la toca. */
  entero: z.boolean().optional(),
})

/** Un parque que OpenStreetMap no trae: se pinta como parque y se planta como tal (árboles y arbustos). */
export const ParquePropioSchema = z.strictObject({ ...trazo, anillo: z.array(posicion).min(4) })

/** Una arboleda: zona donde se planta más tupido, para que un parque tenga grupos y claros en vez de una retícula pareja. */
export const ArboledaPropiaSchema = z.strictObject({ ...trazo, anillo: z.array(posicion).min(4) })

/** Un bosque: arbolado denso que el satélite abierto no trae, con suelo de monte y árboles nativos tupidos. */
export const BosquePropioSchema = z.strictObject({ ...trazo, anillo: z.array(posicion).min(4) })

/** Una cancha u otro suelo (arenero, explanada, parque para perros) que los datos abiertos no traen, sin volumen. */
export const CanchaPropiaSchema = z.strictObject({
  ...trazo,
  anillo: z.array(posicion).min(4),
  /** Solo para `estacionamiento` de forma libre: hacia dónde corren las hileras, en grados desde el este, 0 a 180. */
  rumbo: z.number().min(0).max(180).optional(),
  /** Solo para `estacionamiento` de forma libre: obstáculos dentro del lote (anillos cerrados) que los cajones esquivan. */
  huecos: z.array(z.array(posicion).min(4)).optional(),
  /** Solo para `estacionamiento` de forma libre: puntos del perímetro por donde entran y salen los autos. */
  accesos: z.array(posicion).optional(),
  /** La cancha no lleva las porterías ni los tableros automáticos: su conjunto dibuja los suyos (Jamadí). */
  sinPiezas: z.boolean().optional(),
  /** Decide el color y las rayas. Sin ella es suelo deportivo liso. */
  superficie: z
    .enum([
      'futbol',
      'cesped',
      'basquetbol',
      'basquetbol-azul',
      'basquetbol-gris',
      'padel',
      'padel-azul',
      'pickleball',
      'pickleball-terracota',
      'cancha-roja',
      'cancha-naranja',
      'pista',
      'arena',
      'tierra',
      'grava',
      'obra',
      'sintetico',
      'tierra-seca',
      'hule',
      'adoquin',
      'concreto',
      'agua',
      'mesa',
      'estacionamiento',
      'asfalto',
      'calle',
      'green',
      'rough',
    ])
    .optional(),
})

/** Una pérgola rectangular (cuatro esquinas) que los datos abiertos no traen: losa de listones sobre columnas. */
export const PergolaPropiaSchema = z.strictObject({ ...trazo, anillo: z.array(posicion).length(5) })

/** Una escultura de rotonda: adorno visual en el centro de su isla, sin ficha. `modelo` dice cuál de las formas del código. */
export const EsculturaPropiaSchema = z.strictObject({
  ...trazo,
  centro: posicion,
  rumbo: z.number().min(-180).max(360).optional(),
  modelo: z.enum(['rotonda-pitahayas', 'rotonda-roja']),
})

export const VolumenesPropiosFileSchema = z.strictObject({
  $comment: z.string().optional(),
  plazas: z.record(z.string().regex(SLUG_PATTERN), z.array(PiezaSchema).min(1)),
  sueltos: z.array(SueltoSchema).optional(),
  vias: z.array(ViaPropiaSchema).optional(),
  canchas: z.array(CanchaPropiaSchema).optional(),
  parques: z.array(ParquePropioSchema).optional(),
  arboledas: z.array(ArboledaPropiaSchema).optional(),
  bosques: z.array(BosquePropioSchema).optional(),
  pergolas: z.array(PergolaPropiaSchema).optional(),
  esculturas: z.array(EsculturaPropiaSchema).optional(),
})

export type Pieza = z.infer<typeof PiezaSchema>
export type Suelto = z.infer<typeof SueltoSchema>
export type VolumenesPropiosFile = z.infer<typeof VolumenesPropiosFileSchema>
