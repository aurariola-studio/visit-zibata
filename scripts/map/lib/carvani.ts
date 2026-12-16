/**
 * Carvani, el centro médico comercial de Zibatá (data/geographic/conjuntos.json, `tipo: "carvani"`): hospital, torre
 * comercial y hotel, hoy en obra. El marco (a, b) en metros tiene el origen en la esquina de la Torre 2 más cercana al
 * hotel, `a` corre hacia el oriente por la hilera de torres (girada 16,5 grados al sur del este) y `b` hacia el norte.
 *
 * Las huellas, el terreno de obra y la losa de emergencias salen de los contornos que dibujó el propietario sobre una
 * foto aérea (2026-12-11); los pisos, de sus avisos: Torre 1 de 6, Torre central de 7, Torre 2 de 6 y el hotel de 6.
 * Las Torres 1 y central ya están revestidas y su fachada con vitrina y lámina azul mira al norte, como en la foto de
 * dron del propietario. La Torre 2 y el hotel siguen en estructura, y así se dibujan.
 * La entrada de emergencias, que el propietario cree subterránea, se dibuja de un piso y con un carril hasta la avenida.
 * Sin escala medida: es un plano estimado, no un levantamiento.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { bocaAbierta, type Conjunto } from './conjuntos.ts'

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]

/** Modelos: 0 la Torre 1, 1 la Torre central, 2 la Torre 2, 3 el hotel, 4 la entrada de emergencias, 5 el contenedor y 6 la grúa. */
const EDIFICIOS: readonly Pieza[] = [
  ['Torre 1', [69.5, -8, 102, 19.5], 'norte', 1, 0, 6 * PISO],
  ['Torre central', [43.5, -8, 69.5, 25.5], 'norte', 1, 1, 7 * PISO],
  ['Torre 2', [0, 0, 43.5, 27], 'sur', 1, 2, 6 * PISO],
  ['Hotel', [-27, 1, 0, 45], 'sur', 1, 3, 6 * PISO],
  // De un piso, con la puerta de las ambulancias al oriente, hacia la avenida.
  ['Entrada de emergencias', [43.5, -37, 104, -9.8], 'oriente', 1, 4, PISO],
  // Obra: una grúa torre entre el hotel y la Torre 2 y los contenedores de oficina y bodega del patio de materiales.
  ['Grúa torre', [-12, 50, 38, 53], 'sur', 1, 6, 44.4],
  ...[-18, -11.4, -4.8, 1.8, 8.4].map(
    (a): Pieza => ['Contenedor de obra', [a, 104, a + 6.1, 106.44], 'sur', 1, 5, 2.6],
  ),
  ...[-18, -11.4].map(
    (a): Pieza => ['Contenedor de obra', [a, 108, a + 6.1, 110.44], 'sur', 1, 5, 2.6],
  ),
]

/**
 * El terreno de obra según el propietario, menos lo que ya ocupa el Colegio NWL: del condominio de la izquierda a la
 * avenida, de la línea de la cancha al camino de arriba.
 */
const TERRENO: readonly Punto[] = [
  [-49.5, -27.7],
  [-29.2, -31.6],
  [17.8, -40.7],
  [49.7, -46.9],
  [128.6, -45.1],
  [109.7, 27],
  [107.3, 146.1],
  [-12.6, 146.6],
]
/** Del frente de la entrada de emergencias a la avenida: pata de 7,2 m con la boca abierta, como Xentric Anáhuac. */
/** Patio de materiales y losas de trabajo del terreno de obra. */
const PATIO_DE_OBRA: readonly Suelo[] = [
  ['Patio de materiales', [-22, 60, 48, 100], 'concreto'],
  ['Losa de las torres', [47, 32, 101, 48], 'concreto'],
  ['Camino de obra', [48, 48, 60, 141], 'concreto'],
]

const accesoDeEmergencias = (eje: Eje, calles: Calles): Suelo => [
  'Acceso de emergencias',
  bocaAbierta(eje, calles, { a0: 104, b: -23.4, ancho: 7.2, sinCalle: 135 }),
  'asfalto',
]

export function disponerCarvani(eje: Eje, calles: Calles = []): Conjunto {
  const c = disponer(
    eje,
    calles,
    EDIFICIOS,
    [['Terreno de obra', TERRENO, 'obra'], ...PATIO_DE_OBRA, accesoDeEmergencias(eje, calles)],
    [],
  )
  // El casco de las piezas se saldría sobre la avenida por el quiebre del terreno: el contorno es el terreno mismo.
  const terreno = c.suelos[0]?.anillo.slice(0, -1)
  return terreno ? { ...c, contorno: terreno } : c
}
