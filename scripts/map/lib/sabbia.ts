/**
 * Condominio Sabbia (data/geographic/conjuntos.json, `tipo: "sabbia"`), al suroeste de Altana, del otro lado de la
 * calle de Dos Aguas. No tiene polígono en OpenStreetMap: se arma sobre las huellas que dejan los datos abiertos,
 * que son seis bloques de tres niveles con azotea terracota (los techos rojos de la captura satelital), más la
 * alberca y la zona de fogatero al fondo. Cada bloque se parte en módulos de unos 16 m de frente, con el frente
 * hacia la calle más cercana. Es una disposición plausible, no el plano de lotes. Funciones puras: sin azar.
 *
 * El plano vive en un marco propio: `u` corre a lo largo de los bloques largos (unos 16 grados al norte del este) y
 * `v` entra hacia el norte, desde el punto de arranque que da `eje`.
 */

import {
  FONDO_DE_CAJONES,
  FONDO_DE_SABBIA,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'
import { seMontanPoligonos } from './zuri.ts'

/** Frente que busca cada módulo, en metros: el bloque se parte en la cantidad entera que más se le acerca. */
const FRENTE_MODULO = 16
/** Cuatro pisos: son edificios de departamentos. */
const ALTURA = 4 * PISO
/** Del frente de un bloque hacia afuera, hasta donde se busca la calle que lo atiende. */
const BUSQUEDA_CALLE = 8
/** Un módulo a menos de esto del eje de una calle de OpenStreetMap hace fallar el build (media calzada y banqueta). */
const LIBRE_DE_CALLE = 6
/** Un módulo a menos de esto de las casas de una zona vecina (Dos Aguas) se descarta: ahí queda la separación entre condominios. */
const SEPARACION = 8
/** Margen del contorno que quita las huellas abiertas, alrededor de los módulos. */
const MARGEN_CONTORNO = 6
/** Separación de los árboles detrás de cada bloque y a qué distancia de la pared, en metros. */
const PASO_ARBOL = 7
const FONDO_ARBOL = 4.5
/** Aire que se deja entre un árbol y cada módulo o pavimento. */
const AIRE_ARBOL = 2.5

interface Bloque {
  nombre: string
  /** Centro y giro (grados, desde u) del rectángulo; `largo` corre a lo largo del giro. */
  centro: Punto
  giro: number
  largo: number
  fondo: number
  /** Dos filas de espaldas (cada una con su frente hacia afuera) o una sola, con el frente a la calle más cercana. */
  filas: 1 | 2
  /** Índice del modelo dentro de los de la zona (0 es el módulo de departamentos, 1 la zona de fogatero). */
  modelo?: number
  /** Altura de la extrusión de respaldo, si no es la de un módulo de departamentos. */
  altura?: number
  /** Lado fijo (+1 o -1 a lo hondo) hacia el que mira una fila sencilla, en vez de la calle más cercana. */
  mira?: 1 | -1
  /** El bloque ocupa el lugar de las casas de otra zona (Dos Aguas): sus lotes se quitan. */
}

/** Medidas sacadas de las huellas de Overture (565, 689, 1084, 524, 976 y 1069 m²) y de la captura del propietario. */
const BLOQUES: readonly Bloque[] = [
  { nombre: 'Bloque sur', centro: [81, 51.6], giro: 0, largo: 58, fondo: 12.7, filas: 1 },
  {
    nombre: 'Bloque central oeste',
    centro: [64.9, 110.5],
    giro: 0,
    largo: 37.2,
    fondo: 14.5,
    filas: 1,
  },
  { nombre: 'Bloque central este', centro: [95.2, 105], giro: 0, largo: 22.7, fondo: 25, filas: 2 },
  { nombre: 'Bloque este', centro: [149.7, 70.5], giro: 38.7, largo: 41.5, fondo: 13.6, filas: 1 },
  {
    nombre: 'Bloque norte bajo',
    centro: [127.6, 119.5],
    giro: 27,
    largo: 20.4,
    fondo: 26,
    filas: 2,
  },
  { nombre: 'Bloque noroeste', centro: [63, 160.5], giro: 0, largo: 44, fondo: 25, filas: 2 },
  { nombre: 'Bloque norte alto', centro: [113.7, 176.5], giro: 34, largo: 39, fondo: 25, filas: 2 },
  // La huella de 530 m2 al norte, junto a la glorieta, que antes era un volumen genérico.
  { nombre: 'Bloque norte', centro: [62.3, 205.7], giro: 0, largo: 42, fondo: 13, filas: 1 },
  // Zona de fogatero al fondo, junto a la alberca: piso, fogones y bancas a ras, sin edificio.
  {
    nombre: 'Zona de fogatero',
    centro: [184.5, 61],
    giro: 24,
    largo: 14,
    fondo: 10,
    filas: 1,
    modelo: 1,
    mira: -1,
    altura: 0.6,
  },
]

/** Del eje de una calle a su orilla: hasta ahí llegan los cajones de un módulo. */
const ORILLA_DE_CALLE = 1.9
/** Hasta dónde se busca, delante de un módulo, la calle a la que van sus cajones. */
const ALCANCE_DE_CAJONES = 25
/** Lo mínimo entre las dos hileras: con menos se amontonan, y con 3 m quedaban módulos vecinos disparejos. */
const PASO_DE_AUTOS = 2
/** El pavimento llega hasta esta distancia del eje: por debajo de la orilla de la calzada, sin rendija. */
const BAJO_LA_CALLE = 1.5

/** Alberca y terraza junto a la zona de fogatero, dentro del terreno (al sur del conjunto empieza el monte), en el marco (u, v). */
const TERRAZA = { u0: 156, v0: 47, u1: 172, v1: 60 }
const ALBERCA = { u0: 159, v0: 50, u1: 169, v1: 56 }

export function disponerSabbia(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
  vecinas: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largoEje = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largoEje, (eje[1][1] - eje[0][1]) / largoEje]
  const v: Punto = [-u[1], u[0]]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] + b * v[0],
    eje[0][1] + a * u[1] + b * v[1],
  ]
  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))

  const edificios: EdificioConjunto[] = []
  const arboles: Punto[] = []
  const esquinas: Punto[] = []
  const jardines: Punto[] = []

  for (const b of BLOQUES) {
    const g = (b.giro * Math.PI) / 180
    // Ejes del bloque en (u, v): `a` a lo largo, `p` a lo hondo.
    const a: Punto = [Math.cos(g), Math.sin(g)]
    const p: Punto = [-Math.sin(g), Math.cos(g)]
    const enMundo = (s: number, t: number): Punto =>
      aMundo(b.centro[0] + s * a[0] + t * p[0], b.centro[1] + s * a[1] + t * p[1])
    // La cantidad de módulos que menos estira o encoge el frente del modelo.
    const cerca = Math.max(1, Math.round(b.largo / FRENTE_MODULO))
    const n = [cerca, cerca + 1].reduce((mejor, k) =>
      Math.abs(Math.log(b.largo / k / FRENTE_MODULO)) <
      Math.abs(Math.log(b.largo / mejor / FRENTE_MODULO))
        ? k
        : mejor,
    )
    const ancho = b.largo / n
    const hondo = b.filas === 2 ? b.fondo / 2 : b.fondo
    // Hacia qué lado (+1 o -1 a lo hondo) da cada fila; en las dobles, una a cada lado.
    const lados: (1 | -1)[] =
      b.filas === 2
        ? [1, -1]
        : b.mira !== undefined
          ? [b.mira]
          : [
              calleMasCerca(enMundo(0, (b.fondo / 2 + BUSQUEDA_CALLE) * 1)) <=
              calleMasCerca(enMundo(0, (b.fondo / 2 + BUSQUEDA_CALLE) * -1))
                ? 1
                : -1,
            ]
    for (const lado of lados) {
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * ancho - b.largo / 2
        // Crece hacia atrás: el frente queda en el borde exterior y el fondo hacia el centro (o el lado contrario).
        const t0 = lado * (b.fondo / 2)
        const t1 = b.filas === 2 ? 0 : -t0
        const anillo = [
          enMundo(s - ancho / 2, t0),
          enMundo(s + ancho / 2, t0),
          enMundo(s + ancho / 2, t1),
          enMundo(s - ancho / 2, t1),
        ]
        anillo.push(anillo[0] as Punto)
        const invade = vecinas.some((z) => anillo.some((q) => distancia(q, z) < SEPARACION))
        if (invade) continue
        for (const q of anillo.slice(0, 4)) esquinas.push(q)
        const mundoMira: Punto = [
          lado * (p[0] * u[0] + p[1] * v[0]),
          lado * (p[0] * u[1] + p[1] * v[1]),
        ]
        edificios.push({
          nombre: `${b.nombre}${b.filas === 2 ? (lado === 1 ? ', fila norte' : ', fila sur') : ''}, módulo ${k + 1}`,
          anillo,
          altura: b.altura ?? ALTURA,
          tono: 'B',
          modelo: b.modelo ?? 0,
          ala: {
            frente: enMundo(s, t0),
            mira: mundoMira,
            largo: ancho,
            fondo: hondo,
            espejo: k % 2 === 1,
          },
        })
      }
      if (b.filas === 1) {
        // Árboles de copa chica en el patio de atrás, a lo largo del bloque.
        const atras = -lado * (b.fondo / 2 + FONDO_ARBOL)
        for (let s = -b.largo / 2 + PASO_ARBOL / 2; s < b.largo / 2; s += PASO_ARBOL)
          arboles.push(enMundo(s, atras))
      }
    }
  }

  for (const e of edificios)
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_DE_CALLE))
      throw new Error(`sabbia: "${e.nombre}" queda a menos de ${LIBRE_DE_CALLE} m de una calle`)

  // Del edificio a la calle todo es estacionamiento: el modelo dibuja una hilera de cajones al pie del módulo y otra
  // en la orilla de la calle de enfrente, y debajo va un pavimento corrido que une el muro con la calzada.
  const cajones = edificios
    .filter((e) => e.modelo === 0)
    .map((e) => {
      const ala = e.ala as NonNullable<EdificioConjunto['ala']>
      const { frente, mira, largo, fondo } = ala
      const en = (s: number, t: number): Punto => [
        frente[0] - s * mira[1] + t * mira[0],
        frente[1] + s * mira[0] + t * mira[1],
      ]
      const medio = largo / 2 - 0.1
      const sale = (FONDO_DE_CAJONES * fondo) / FONDO_DE_SABBIA
      const a = (d: number): Punto[] => {
        const q = [
          en(-medio, d + 0.1),
          en(medio, d + 0.1),
          en(medio, d + sale),
          en(-medio, d + sale),
        ]
        return [...q, q[0] as Punto]
      }
      const pisaCalle = (d: number): boolean =>
        muestras(a(d)).some((q) => calleMasCerca(q) < ORILLA_DE_CALLE)
      if (pisaCalle(0)) throw new Error(`sabbia: los cajones de "${e.nombre}" pisan una calle`)
      let d = 0
      while (d < ALCANCE_DE_CAJONES && !pisaCalle(d + 0.25)) d += 0.25
      // Sin calle enfrente se quedan al pie del edificio.
      const lejos = d < ALCANCE_DE_CAJONES ? d : 0
      // La segunda hilera solo va si deja paso entre las dos: si no, se queda encimada con la del muro.
      ala.cajones = lejos < sale + PASO_DE_AUTOS ? 0 : lejos
      const fin = lejos + sale
      // El borde de allá sigue a la calle aunque no sea paralela al muro.
      const hasta = (s: number): number => {
        let t = sale
        while (t < fin + 4 && calleMasCerca(en(s, t)) > BAJO_LA_CALLE) t += 0.25
        return t < fin + 4 ? t : fin
      }
      const borde = [1, 0.5, 0, -0.5, -1].map((k) => en((k * largo) / 2, hasta((k * largo) / 2)))
      const piso = [en(-largo / 2, -0.3), en(largo / 2, -0.3), ...borde]
      return { nombre: e.nombre, anillo: a(lejos), piso: [...piso, piso[0] as Punto] }
    })
  for (const c of cajones) {
    const encima = edificios.find(
      (e) => e.nombre !== c.nombre && seMontanPoligonos(c.anillo, e.anillo),
    )
    if (encima)
      throw new Error(`sabbia: los cajones de "${c.nombre}" se montan sobre "${encima.nombre}"`)
    esquinas.push(...c.anillo)
  }

  const rect = (r: { u0: number; v0: number; u1: number; v1: number }): Punto[] => {
    const anillo = [aMundo(r.u0, r.v0), aMundo(r.u1, r.v0), aMundo(r.u1, r.v1), aMundo(r.u0, r.v1)]
    return [...anillo, anillo[0] as Punto]
  }
  const suelos: Conjunto['suelos'] = [
    { nombre: 'Terraza de la alberca', anillo: rect(TERRAZA), superficie: 'concreto' },
    { nombre: 'Alberca', anillo: rect(ALBERCA), superficie: 'agua' },
  ]
  for (const s of suelos)
    if (muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_DE_CALLE))
      throw new Error(`sabbia: "${s.nombre}" queda a menos de ${LIBRE_DE_CALLE} m de una calle`)

  // El pavimento entra después de la comprobación de calles: llega a propósito hasta la calzada.
  for (const c of cajones)
    suelos.push({ nombre: `Pavimento de ${c.nombre}`, anillo: c.piso, superficie: 'asfalto' })

  // Los árboles de la alberca se suman a los de atrás, sin tocar ningún módulo.
  for (const [a0, b0] of [
    [TERRAZA.u0 - 3, TERRAZA.v0 + 3],
    [TERRAZA.u0 - 3, TERRAZA.v1 - 3],
    [TERRAZA.u1 + 3, TERRAZA.v0 + 3],
  ] as const)
    jardines.push(aMundo(a0, b0))
  // Tres árboles donde estaba la casita genérica junto a la glorieta (se oculta en ajustes-edificios.json).
  for (const [a0, b0] of [
    [88, 217],
    [93.5, 219],
    [92, 213],
  ] as const)
    jardines.push(aMundo(a0, b0))
  const lejosDeModulos = (q: Punto): boolean =>
    [...edificios.map((e) => e.anillo), ...cajones.map((c) => c.piso), ...vecinas].every(
      (z) => distancia(q, z) >= AIRE_ARBOL && !puntoEnPoligono(q[0], q[1], z),
    )
  const todos = [...arboles, ...jardines].filter(lejosDeModulos)

  return {
    edificios,
    suelos,
    pergolas: [],
    andadores: [],
    arboles: todos,
    contorno: casco(esquinas, MARGEN_CONTORNO),
  }
}
