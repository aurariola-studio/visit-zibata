/**
 * La entrada a Zibatá por la avenida de la Anáhuac: tres torres cilíndricas de piedra braza en una línea que cruza las
 * dos calzadas del Paseo (una por sentido, a 11,5 m una de otra), una en cada orilla y la tercera en el camellón, y una
 * pérgola de madera a unos 4,5 m que va de la primera a la tercera por encima de los carriles. Cada carril lleva su pluma.
 * Sale de la ubicación y las fotos del propietario: las medidas (torres de 4,2 m, la central de 9 m y las de las orillas
 * de 7,4, pérgola de 3,2 m de fondo) son a ojo, y el sitio de las puertas (cara que mira hacia dentro de Zibatá) también.
 * Sin letrero.
 *
 * Marco local: `s` corre a lo largo de las calzadas (hacia el oriente) y `t` sale a su izquierda, hacia el norte, con el
 * origen en el centro del camellón.
 */
import type { Punto } from './casas.ts'
import {
  type Anillo,
  caja,
  piezasDeTorre,
  puesto,
  suave,
  type Torre,
  tEn,
} from './chichimequillas.ts'
import type { Conjunto } from './conjuntos.ts'
import { type Caja, marcoLocal } from './entrada.ts'

/** Las dos calzadas de OpenStreetMap: la del sur (hacia el oriente) y la del norte (hacia el poniente). */
export const VIAS_ANAHUAC = { sur: 431213463, norte: 653792123 }

const RADIO = 2.1
/** Mitad del ancho de un carril, banqueta, y hueco entre la banqueta y la torre o el carril. */
const CARRIL = 1.8
const ACERA = 2.8
const HUECO = 0.8
/** Lo que separa a cada torre lateral de su carril (la piedra y el zócalo llegan a RADIO + 0,3). */
const HUECO_TORRE = 0.3
const ALTO = { lado: 6.2, centro: 7.8 }
/** Techo de la pérgola: a qué altura va, cuánto mide a lo largo de las calzadas y de dónde a dónde en `s`. */
const TECHO = { base: 4.45, medio: 1.6 }
/** Cuánto se extiende la banqueta propia a cada lado de la torre central, y hasta dónde va a su sitio entero. */
const BANQUETA = 40
const BANQUETA_PLENA = 8
/** Dónde caen los carriles si no hay calzadas (las pruebas). */
const T_SUR = -5.75
const T_NORTE = 5.75

export function disponerEntradaAnahuac(
  eje: readonly Punto[],
  via: (id: number) => Punto[] = () => [],
): Conjunto {
  const { aMundo, aMarco, rect } = marcoLocal(eje)
  const sur = via(VIAS_ANAHUAC.sur).map(aMarco)
  const norte = via(VIAS_ANAHUAC.norte).map(aMarco)
  const tSur = (s: number): number => (sur.length > 1 ? tEn(sur, s, true) : T_SUR)
  const tNorte = (s: number): number => (norte.length > 1 ? tEn(norte, s, true) : T_NORTE)
  // Las torres de las orillas van pegadas a su carril, como en las fotos, y las banquetas pasan por fuera de ellas.
  const pie = RADIO + 0.3
  const tIzq = tSur(0) - CARRIL - HUECO_TORRE - pie
  const tDer = tNorte(0) + CARRIL + HUECO_TORRE + pie
  const aceraSur = tIzq - pie - HUECO - ACERA / 2
  const aceraNorte = tDer + pie + HUECO + ACERA / 2
  const torres: Torre[] = [
    { s: 0, t: tIzq, radio: RADIO, alto: ALTO.lado, puerta: true },
    { s: 0, t: (tSur(0) + tNorte(0)) / 2, radio: RADIO, alto: ALTO.centro },
    { s: 0, t: tDer, radio: RADIO, alto: ALTO.lado, puerta: true },
  ]
  const [izquierda, centro, derecha] = torres as [Torre, Torre, Torre]

  // La pérgola: dos tramos, de torre a torre, que entran 0,7 m en cada una; tres capas como la de Chichimequillas.
  const tramo = (de: number, hasta: number, medio: number): [number, number][] =>
    caja([-medio, medio], [de, hasta])
  const tramos: [number, number][] = [
    [izquierda.t + RADIO - 0.7, centro.t - RADIO + 0.7],
    [centro.t + RADIO - 0.7, derecha.t - RADIO + 0.7],
  ]
  const techo: Anillo[] = tramos.flatMap(([de, hasta]) => [
    {
      anillo: tramo(de, hasta, TECHO.medio + 0.3),
      tipo: 'tabaco',
      base: TECHO.base + 0.3,
      height: TECHO.base + 0.75,
    },
    {
      anillo: tramo(de, hasta, TECHO.medio),
      tipo: 'miel',
      base: TECHO.base,
      height: TECHO.base + 0.3,
    },
    {
      anillo: tramo(de, hasta, TECHO.medio + 0.45),
      tipo: 'tabaco',
      base: TECHO.base + 0.75,
      height: TECHO.base + 1,
    },
  ])
  // Las puertas de caseta de las torres de las orillas, en la cara que mira al oriente, a quien llega (la foto las ve de frente).
  const puertas: Anillo[] = torres
    .filter((x) => x.puerta)
    .map((x) => ({
      anillo: caja([x.s + x.radio - 0.1, x.s + x.radio + 0.2], [x.t - 0.6, x.t + 0.6]),
      tipo: 'farol',
      base: 0.2,
      height: 2.2,
    }))
  // Una pluma por carril, fuera de la pérgola, a rayas blancas y rojas, bajada.
  const plumas = [tSur(0), tNorte(0)].flatMap((t) =>
    puesto(TECHO.medio + 1.2, t - CARRIL + 0.1, t + CARRIL - 0.1),
  )
  // El camellón de la torre central: guarnición a los lados y plantas.
  const cm = (tSur(0) + tNorte(0)) / 2
  const borde = CARRIL + 0.3
  const guarnicion = (s: [number, number], t: [number, number]): Caja => ({
    tipo: 'concreto',
    s,
    t,
    base: 0,
    height: 0.16,
  })
  const islote: Caja[] = [
    guarnicion([-9, 9], [tSur(0) + borde, tSur(0) + borde + 0.3]),
    guarnicion([-9, 9], [tNorte(0) - borde - 0.3, tNorte(0) - borde]),
    guarnicion([-9, -8.7], [tSur(0) + borde, tNorte(0) - borde]),
    guarnicion([8.7, 9], [tSur(0) + borde, tNorte(0) - borde]),
  ]
  const piezas: Anillo[] = [
    ...torres.flatMap((x, i) => piezasDeTorre(x, 20 + i)),
    ...techo,
    ...puertas,
    ...[...islote, ...plumas].map((c) => ({
      anillo: caja(c.s, c.t),
      tipo: c.tipo,
      base: c.base,
      height: c.height,
    })),
  ] // Banquetas: salen de las que genera el mapa (a 6 m de cada calzada) y, con una curva larga, llegan a su sitio recto
  // entre las torres y los carriles. En esos 80 m el mapa no genera ninguna, para que no se encimen.
  const pasos = Array.from({ length: BANQUETA + 1 }, (_, k) => -BANQUETA + k * 2)
  const llegada = (s: number): number =>
    suave((BANQUETA - Math.abs(s)) / (BANQUETA - BANQUETA_PLENA))
  const banquetas = [
    {
      nombre: 'Banqueta del sur',
      linea: pasos.map((s): Punto => [s, (tSur(s) - 6) * (1 - llegada(s)) + aceraSur * llegada(s)]),
    },
    {
      nombre: 'Banqueta del norte',
      linea: pasos.map(
        (s): Punto => [s, (tNorte(s) + 6) * (1 - llegada(s)) + aceraNorte * llegada(s)],
      ),
    },
  ]
  const mundoDe = (l: Punto[]): Punto[] => l.map(([s, t]) => aMundo(s, t))
  /** Un anillo cerrado alrededor de una poligonal (s, t), `m` metros a cada lado en `t`. */
  const banda = (linea: Punto[], m: number): Punto[] => [
    ...linea.map(([s, t]): Punto => [s, t + m]),
    ...[...linea].reverse().map(([s, t]): Punto => [s, t - m]),
    [(linea[0] as Punto)[0], (linea[0] as Punto)[1] + m],
  ]
  const alto = derecha.t + pie + 4
  const bajo = izquierda.t - pie - 4
  return {
    edificios: [],
    suelos: [],
    pergolas: [],
    andadores: banquetas.map(({ nombre, linea }) => ({
      nombre,
      linea: mundoDe(linea),
      entero: true,
    })),
    estorbos: [rect([-BANQUETA, BANQUETA], [bajo, alto])],
    // El pavimento vecino (el patio de Xentric) cede las torres y la banqueta del sur: ahí no hay cajones.
    reserva: [
      rect([-RADIO - 1, RADIO + 1], [tIzq - pie - 0.3, tIzq + pie + 0.3]),
      mundoDe(banda(banquetas[0]?.linea ?? [], ACERA / 2 + 0.3)),
    ],
    arboles: [],
    elevadas: piezas.map((p) => ({
      anillo: p.anillo.map(([s, t]) => aMundo(s, t)),
      tipo: p.tipo,
      base: p.base,
      height: p.height,
    })),
    // Ninguna pasada siembra encima de una torre, la pérgola ni el camellón de la central.
    despejado: [
      ...torres.map((x) => rect([x.s - x.radio, x.s + x.radio], [x.t - x.radio, x.t + x.radio], 3)),
      rect([-9, 9], [tSur(0) + borde, tNorte(0) - borde], 0.5),
    ],
    plantas: [
      {
        especie: 'bugambilia',
        sitios: [
          [-7, cm + 1.2],
          [-5.4, cm - 1.3],
          [-3.8, cm + 1.4],
          [4, cm - 1.2],
          [5.6, cm + 1.3],
          [7.2, cm - 1.1],
        ].map(([s, t]) => aMundo(s as number, t as number)),
      },
      {
        especie: 'biznaga',
        sitios: [
          [-6.2, cm - 0.2],
          [-4.6, cm + 0.2],
          [5.2, cm + 0.1],
          [6.6, cm - 0.2],
        ].map(([s, t]) => aMundo(s as number, t as number)),
      },
    ],
    contorno: rect([-14, 14], [bajo - 2, alto + 2]),
  }
}
