/**
 * La entrada principal de Zibatá, sobre las dos calzadas de Paseo Tunas con el camellón en medio: a la derecha el
 * tótem de 25 m, una trabe de 5,6 m que cruza el arco de entrada, el volumen del centro (tablillas de madera con huecos
 * blancos, en las dos caras) y el arco de salida, hasta un muro de remate con su pantalla. Todo son cajas levantadas
 * que viajan en las teselas, así que no pesan en el código del mapa. `eje` trae el centro de la calzada de entrada en
 * el cruce y un punto más adelante en su sentido. Las medidas salen de las fotos del propietario, a ojo y sin plano;
 * el tótem no lleva la letra del acceso ni las pantallas contenido.
 *
 * Marco local: `s` corre a lo largo de la calzada hacia dentro de Zibatá y `t` sale a su izquierda, hacia el camellón y
 * la calzada de salida (a unos 25 m).
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'

type Tipo = NonNullable<Conjunto['elevadas']>[number]['tipo']

/** Altura del tótem y de la trabe, en metros. */
export const ALTURA_TOTEM_ENTRADA = 25
export const ALTURA_DE_TRABE = 5.6
/** Tótem (a la derecha de la entrada), volumen del centro y muro de remate (a la izquierda de la salida), en `t`. */
export const T_TOTEM: [number, number] = [-11.6, -8.4]
export const T_CENTRO: [number, number] = [8, 17.4]
export const T_REMATE: [number, number] = [33, 35.2]
/** Los carriles de cada arco, en `t`: el hueco libre que dejan el tótem, el centro y el remate. */
export const T_ENTRADA: [number, number] = [-4.2, 4.2]
export const T_SALIDA: [number, number] = [20.6, 29]

/** Una caja en el marco (s, t): de s0 a s1 a lo largo de la calzada y de t0 a t1 hacia el camellón. */
export interface Caja {
  tipo: Tipo
  s: [number, number]
  t: [number, number]
  base: number
  height: number
}

/** Números repetibles: la misma fachada sale igual en cada build. */
function azar(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return (((x ^ (x >>> 14)) >>> 0) % 100000) / 100000
  }
}

/** Las tablillas de una cara del centro: hileras de madera clara y oscura, de largo y grueso irregulares, con huecos donde se ve el fondo blanco. */
function tablillas(cara: 'oeste' | 'este', semilla: number): Caja[] {
  const al = azar(semilla)
  const cajas: Caja[] = []
  for (let z = 1.5; z < 5.3; z += 0.34) {
    let t = T_CENTRO[0] + 0.1 + al() * 1.2
    while (t < T_CENTRO[1] - 0.3) {
      const fin = Math.min(t + 0.4 + al() * 2.1, T_CENTRO[1] - 0.1)
      const grueso = 0.14 + al() * 0.08
      const alza = z + al() * 0.05
      // Unas salen más que otras: la fachada no queda plana.
      const sale = 0.04 + al() * 0.08
      const s: [number, number] = cara === 'oeste' ? [-0.85 - sale, -0.85] : [3, 3 + sale]
      cajas.push({
        tipo: al() < 0.7 ? 'miel' : 'madera',
        s,
        t: [t, fin],
        base: alza,
        height: alza + grueso,
      })
      t = fin + 0.08 + al() * 0.3
    }
  }
  return cajas
}

/** Una pluma bajada de `ta` a `tb` en `s`, a rayas blancas y rojas cada 0,6 m. */
export function pluma(s: number, ta: number, tb: number): Caja[] {
  const cajas: Caja[] = []
  for (let t = ta, k = 0; t < tb - 1e-6; t += 0.6, k++) {
    cajas.push({
      tipo: k % 2 ? 'coral' : 'reja',
      s: [s, s + 0.12],
      t: [t, Math.min(t + 0.6, tb)],
      base: 1,
      height: 1.13,
    })
  }
  return cajas
}

/**
 * Las isletas, las casetas y las plumas de un arco: tres carriles alrededor de `centro` (en `t`) y la caseta a `s0`.
 * Sirve para la entrada (hacia +s) y para la salida (hacia -s, el mismo gesto de espaldas).
 */
function puesto(centro: number, s0: number, sentido: 1 | -1, largo: number): Caja[] {
  const s = (a: number, b: number): [number, number] =>
    sentido === 1 ? [s0 + a, s0 + b] : [s0 - b, s0 - a]
  return [
    { tipo: 'concreto', s: s(0, largo), t: [centro - 1.8, centro - 1], base: 0, height: 0.18 },
    { tipo: 'concreto', s: s(0, largo), t: [centro + 1, centro + 1.8], base: 0, height: 0.18 },
    // La caseta: poste blanco con la base amarilla y la tapa oscura.
    { tipo: 'crema', s: s(0, 0.5), t: [centro - 1.8, centro - 1], base: 0.18, height: 0.55 },
    { tipo: 'crema', s: s(0, 0.5), t: [centro + 1, centro + 1.8], base: 0.18, height: 0.55 },
    { tipo: 'reja', s: s(0.05, 0.45), t: [centro - 1.75, centro - 1.05], base: 0.55, height: 1.25 },
    { tipo: 'reja', s: s(0.05, 0.45), t: [centro + 1.05, centro + 1.75], base: 0.55, height: 1.25 },
    { tipo: 'farol', s: s(0, 0.5), t: [centro - 1.8, centro - 1], base: 1.25, height: 1.35 },
    { tipo: 'farol', s: s(0, 0.5), t: [centro + 1, centro + 1.8], base: 1.25, height: 1.35 },
    ...[
      [centro - 4.2, centro - 1.8],
      [centro - 1, centro + 1],
      [centro + 1.8, centro + 4.2],
    ].flatMap(([ta, tb]) =>
      pluma(sentido === 1 ? s0 + 0.2 : s0 - 0.32, ta as number, tb as number),
    ),
  ]
}

export const CAJAS_DE_ENTRADA: readonly Caja[] = [
  // El tótem queda pasada la banqueta (que corre a 6 m del eje, de 4,7 a 7,3 m): ninguna pieza pisa la huella peatonal.
  // Cuerpo de ladrillo rojo, la cara que ve la calle en gris con un filo amarillo pálido, remate gris y pantalla.
  { tipo: 'terracota', s: [-0.65, 0.65], t: T_TOTEM, base: 0, height: 23.8 },
  { tipo: 'concreto', s: [-0.77, -0.65], t: T_TOTEM, base: 0, height: 24 },
  { tipo: 'crema', s: [-0.84, -0.77], t: [-9.2, -8.6], base: 0.3, height: 24 },
  {
    tipo: 'concreto',
    s: [-0.8, 0.8],
    t: [-11.75, -8.25],
    base: 23.8,
    height: ALTURA_TOTEM_ENTRADA,
  },
  { tipo: 'concreto', s: [-0.9, 0.9], t: [-11.85, -8.15], base: 23.5, height: 23.8 },
  // La pantalla al pie, con marco.
  { tipo: 'piedra', s: [-0.9, -0.77], t: [-11.3, -9.3], base: 0.35, height: 2.35 },
  { tipo: 'farol', s: [-0.95, -0.9], t: [-11.1, -9.5], base: 0.55, height: 2.15 },
  // La trabe corre del tótem al muro de remate, sobre los dos arcos y el centro: faja pálida en el frente y labio arriba.
  { tipo: 'concreto', s: [-1, 1], t: [-8.4, 35.2], base: ALTURA_DE_TRABE, height: 6.8 },
  { tipo: 'concreto', s: [-1.08, 1.08], t: [-8.5, 35.3], base: 6.6, height: 6.9 },
  { tipo: 'crema', s: [-1.14, -1.08], t: [-8.4, 35.2], base: 6, height: 6.45 },
  // El centro: zócalo de piedra, banda oscura de vidrio, fondo blanco, techo propio y las tablillas de las dos caras.
  { tipo: 'piedra', s: [-1.1, 3.2], t: [T_CENTRO[0] - 0.2, T_CENTRO[1] + 0.2], base: 0, height: 1 },
  { tipo: 'farol', s: [-1.0, -0.85], t: T_CENTRO, base: 1, height: 1.3 },
  { tipo: 'farol', s: [3, 3.15], t: T_CENTRO, base: 1, height: 1.3 },
  { tipo: 'portal', s: [-0.85, 3], t: T_CENTRO, base: 1, height: ALTURA_DE_TRABE },
  {
    tipo: 'miel',
    s: [-0.85, 3],
    t: [T_CENTRO[0] - 0.08, T_CENTRO[0]],
    base: 1,
    height: ALTURA_DE_TRABE,
  },
  {
    tipo: 'miel',
    s: [-0.85, 3],
    t: [T_CENTRO[1], T_CENTRO[1] + 0.08],
    base: 1,
    height: ALTURA_DE_TRABE,
  },
  {
    tipo: 'concreto',
    s: [1, 3.2],
    t: [T_CENTRO[0] - 0.2, T_CENTRO[1] + 0.2],
    base: ALTURA_DE_TRABE,
    height: 6.2,
  },
  ...tablillas('oeste', 11),
  ...tablillas('este', 23),
  // El muro de remate, a la izquierda del arco de salida: madera cálida, con la cabeza escalonada, zócalo y pantalla.
  {
    tipo: 'piedra',
    s: [-1.5, 1.5],
    t: [T_REMATE[0] - 0.3, T_REMATE[1] + 0.2],
    base: 0,
    height: 0.9,
  },
  { tipo: 'miel', s: [-1.4, 1.4], t: [T_REMATE[0], 33.7], base: 0.9, height: 6.8 },
  { tipo: 'miel', s: [-1.4, 1.4], t: [33.7, 34.5], base: 0.9, height: 6.3 },
  { tipo: 'miel', s: [-1.4, 1.4], t: [34.5, T_REMATE[1]], base: 0.9, height: 5.8 },
  { tipo: 'piedra', s: [-1.55, -1.4], t: [33.2, 35], base: 0.5, height: 2.1 },
  { tipo: 'farol', s: [-1.6, -1.55], t: [33.35, 34.85], base: 0.65, height: 1.95 },
  // Las casetas de cada arco, con tres carriles alrededor del centro de su calzada (la de salida a unos 25 m).
  ...puesto((T_ENTRADA[0] + T_ENTRADA[1]) / 2, 4, 1, 5),
  ...puesto((T_SALIDA[0] + T_SALIDA[1]) / 2, -1.6, -1, 3.4),
]
/** El marco local de un eje (origen y un punto adelante): de (s, t) a metros del mapa, y el rectángulo que dibujan dos rangos. */
export function marcoLocal([o, b]: readonly Punto[]) {
  const [ox, oy] = o as Punto
  const largo = Math.hypot((b as Punto)[0] - ox, (b as Punto)[1] - oy)
  const u: Punto = [((b as Punto)[0] - ox) / largo, ((b as Punto)[1] - oy) / largo]
  const n: Punto = [-u[1], u[0]]
  const aMundo = (s: number, t: number): Punto => [
    ox + u[0] * s + n[0] * t,
    oy + u[1] * s + n[1] * t,
  ]
  const rect = (s: [number, number], t: [number, number], m = 0): Punto[] => {
    const q = [
      aMundo(s[0] - m, t[0] - m),
      aMundo(s[1] + m, t[0] - m),
      aMundo(s[1] + m, t[1] + m),
      aMundo(s[0] - m, t[1] + m),
    ]
    return [...q, q[0] as Punto]
  }
  /** El punto del mundo en el marco: `s` a lo largo del eje, `t` a su izquierda. */
  const aMarco = (p: Punto): Punto => [
    (p[0] - ox) * u[0] + (p[1] - oy) * u[1],
    (p[0] - ox) * n[0] + (p[1] - oy) * n[1],
  ]
  return { aMundo, aMarco, rect }
}

export function disponerEntrada(eje: readonly Punto[]): Conjunto {
  const { aMundo, rect } = marcoLocal(eje)
  return {
    edificios: [],
    suelos: [],
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas: CAJAS_DE_ENTRADA.map((c) => ({
      anillo: rect(c.s, c.t),
      tipo: c.tipo,
      base: c.base,
      height: c.height,
    })),
    // Ni la retícula ni las demás pasadas siembran en el volumen, el tótem ni sus 2 m de alrededor.
    despejado: [
      rect([-1.3, 3.3], [T_CENTRO[0], T_CENTRO[1]], 2),
      rect([-1.5, 1.5], [T_REMATE[0] - 0.3, T_REMATE[1] + 0.2], 2),
      rect([-0.85, 0.85], [-11.75, -8.25], 2),
    ],
    // Una hilera de salvias a cada lado del centro, delante del zócalo (plantas del catálogo, no bloques verdes).
    plantas: [
      {
        especie: 'salvia',
        sitios: [-2.1, 4.1].flatMap((s) =>
          Array.from({ length: 10 }, (_, k) => aMundo(s, T_CENTRO[0] + 0.5 + k * 0.9)),
        ),
      },
    ],
    contorno: rect([-3.2, 3.3], [-11.75, 35.4]),
  }
}
