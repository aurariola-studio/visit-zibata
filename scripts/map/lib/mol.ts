/**
 * MOL Pitahaya (data/geographic/conjuntos.json, `tipo: "mol"`): un solo edificio de doble altura comercial (la plaza) con
 * cinco niveles de departamentos encima. El marco (a, b) en metros se endereza sobre su frente principal: el origen es la
 * esquina poniente del frente de la huella abierta de Overture, `a` corre por ese frente hacia el este-sureste (unos
 * 22 grados bajo el este) y `b` entra al edificio, así que el estacionamiento queda en b negativo.
 *
 * La huella real no es un rectángulo: el ala poniente avanza unos 6 m, y hacia el este el frente gira unos 40 grados y
 * se vuelve una fachada en diagonal. Aquí se endereza en rectángulos del mismo marco (un cuerpo principal, el ala del
 * poniente, el cuerpo del oriente, la cuña del frente (un triángulo, con su propio modelo) y el extremo de basalto), con la misma área que la huella
 * dentro de un par de metros. Los departamentos se retranquean un quinto del fondo y dejan ver la cornisa y la terraza
 * del podio, que son lo que muestran las fotos del propietario. Medidas de las piezas, estacionamiento y accesos son
 * estimados: salen de la huella abierta, de las fotos y de la ubicación de las calles, no de un levantamiento.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { bocaDirigida, type Conjunto, casco, type EdificioConjunto } from './conjuntos.ts'

/** Podio y departamentos: 2 pisos comerciales y 5 de vivienda. */
const ALTURA_TORRE = 7 * PISO
const ALTURA_PODIO = 2 * PISO + 0.8

/** Modelos: 0 la bahía con torre, 1 la misma con menos fondo, 2 la cuña, 3 el extremo de basalto y 4 el cuerpo diagonal. */
const MOL: readonly Pieza[] = [
  ['Cuerpo principal', [0, 0, 50.8, 35.3], 'sur', 7, 0, ALTURA_TORRE],
  ['Ala poniente', [-16, -6.4, 0, 14], 'sur', 2, 1, ALTURA_TORRE],
  ['Cuerpo oriente', [50.8, 0, 74.5, 34.2], 'sur', 3, 0, ALTURA_TORRE],
  ['Extremo oriente', [88.6, 15.8, 92.8, 25.5], 'oriente', 1, 3, ALTURA_PODIO],
]

/** Banquetas de la arcada y de los costados, todas pegadas al edificio. */
const suelosMol = (eje: Eje, calles: Calles): readonly Suelo[] => [
  ['Banqueta del ala poniente', [-20, -10.2, 3.6, -6.4], 'concreto'],
  ['Banqueta poniente', [-20, -6.4, -16, 14], 'concreto'],
  ['Banqueta del frente', [0, -3.6, 47.2, 2.4], 'concreto'],
  ['Banqueta de la cuña, poniente', [47.2, -20.6, 50.8, 2.4], 'concreto'],
  // Siguen la hipotenusa de la cuña (ver `CUNA`), a 3,6 m.
  [
    'Banqueta de la cuña, a la avenida',
    [
      [50.8, -20.3],
      [53.1, -23],
      [76.8, -2.7],
      [74.5, 0],
    ],
    'concreto',
  ],
  // Siguen la diagonal del cuerpo oriente, a 3,6 m, y rodean el extremo.
  [
    'Banqueta del cuerpo oriente',
    [
      [74.5, 0],
      [76.8, -2.7],
      [90.9, 9.4],
      [96.4, 9.4],
      [96.4, 25.5],
      [92.8, 25.5],
      [92.8, 15.8],
      [88.6, 15.8],
      [88.6, 12.1],
    ],
    'concreto',
  ],
  // El terreno que sigue vacío al poniente y al norte: MOL seguirá por ahí, pero hoy es baldío (tierra y cactáceas).
  [
    'Baldío de la ampliación',
    [
      [-21, -26],
      [-14.8, -43.3],
      [-30.2, -37.2],
      [-65, -23.3],
      [-81.9, -16.2],
      [-126.4, 5.6],
      [-130.2, 20.0],
      [-106.1, 29.8],
      [-101.4, 39.3],
      [-84.8, 51.5],
      [-67.8, 61.6],
      [-60.2, 58.8],
      [-53.2, 56.8],
      [-45.5, 54.5],
      [-38.3, 52.7],
      [-30.1, 51.1],
      [-23, 49.6],
      [-15.8, 47.8],
      [-7.6, 46.2],
      [-1.4, 44.2],
      [7.1, 43.2],
      [1.5, 37.5],
      [-1.5, 37.5],
      [-1.5, 15],
      [-21, 15],
    ],
    'tierra',
  ],
  [
    'Estacionamiento',
    [
      [-20.5, -10.6],
      [4, -10.6],
      [4, -4],
      [46.8, -4],
      [46.8, -26],
      [-20.5, -26],
    ],
    'estacionamiento',
    // Las hileras corren con el frente y sus pasillos salen por el poniente, donde llega la calle de entrada.
    { rumbo: 0 },
  ],
  // La entrada sigue el trazo de la calle de servicio de OpenStreetMap que se omitió: llega desde Avenida Paseo de las
  // Pitahayas por el poniente, da la vuelta y entra al estacionamiento. Va como pavimento propio, sin calle genérica.
  [
    'Calle de entrada',
    [
      [-57, -0.4],
      [-24.3, -12.7],
      [-20.5, -12.8],
      [-20.5, -19.2],
      [-25.5, -19.1],
      // La boca llega a la avenida como la garganta de Paseo Zibatá: de 6,5 m, con chaflán y metida en la calzada, que la cubre.
      ...bocaDirigida(eje, calles, {
        desde: [-56.7, -7.2],
        dir: [-0.437, -0.9],
        ancho: 6.46,
        sinCalle: 24,
        ensanche: 2.2,
        libre: 0.8,
      }).reverse(),
    ],
    'asfalto',
  ],
]

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]

/**
 * El contorno es el casco de lo construido y del estacionamiento, sin el baldío: con él, el casco se comería las casas
 * del norte, que se conservan. La calle de servicio de OpenStreetMap que pasaba por delante se omite
 * (`viasOmitidas`) y se reemplaza por la entrada propia del estacionamiento.
 */
/** La cuña del frente es un triángulo rectángulo, no una caja: su huella y su modelo (el 2 de la lista) lo son. */
/** Y el cuerpo oriente es un trapecio con la misma diagonal (modelo 4): su cara sur sigue la hipotenusa de la cuña. */
const DIAGONAL: readonly Punto[] = [
  [74.5, 0],
  [88.6, 12.1],
  [88.6, 25.5],
  [82, 34.2],
  [74.5, 34.2],
]

const CUNA: readonly Punto[] = [
  [50.8, -20.3],
  [74.5, 0],
  [50.8, 0],
]

export const disponerMol = (eje: Eje, calles: Calles = []): Conjunto => {
  const base = disponer(eje, calles, MOL, suelosMol(eje, calles), [])
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const norte: Punto = [-u[1], u[0]]
  const aMundo = ([a, b]: Punto): Punto => [
    eje[0][0] + a * u[0] + b * norte[0],
    eje[0][1] + a * u[1] + b * norte[1],
  ]
  const cuna: EdificioConjunto = {
    nombre: 'Cuña del frente',
    anillo: [...CUNA, CUNA[0] as Punto].map(aMundo),
    altura: ALTURA_PODIO,
    tono: 'B',
    modelo: 2,
    ala: { frente: aMundo([62.65, -20.3]), mira: [-norte[0], -norte[1]], largo: 23.7, fondo: 20.3 },
  }
  const diagonal: EdificioConjunto = {
    nombre: 'Cuerpo diagonal',
    anillo: [...DIAGONAL, DIAGONAL[0] as Punto].map(aMundo),
    altura: ALTURA_TORRE,
    tono: 'B',
    modelo: 4,
    ala: { frente: aMundo([81.55, 0]), mira: [-norte[0], -norte[1]], largo: 14.1, fondo: 34.2 },
  }
  const c = { ...base, edificios: [...base.edificios, cuna, diagonal] }
  return {
    ...c,
    contorno: casco(
      [...c.edificios, ...c.suelos.filter((x) => x.superficie !== 'tierra')].flatMap((x) =>
        x.anillo.slice(0, -1),
      ),
      1,
    ),
  }
}
