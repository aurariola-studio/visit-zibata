/**
 * Conjuntos de edificios con amenidades (data/geographic/conjuntos.json, hoy Altana): la disposición se genera
 * sobre el contorno del terreno, como en Dos Aguas, porque las huellas de datos abiertos no son un plano. Funciones
 * puras: sin azar, repetir da lo mismo.
 *
 * El plano vive en un marco propio: `u` corre a lo largo del borde del terreno donde pasa la calle de acceso y `v`
 * entra al terreno, perpendicular. Todo se escribe en ese marco, en metros, y se pasa a metros locales al final.
 *
 * Tres guardas fallan el build en vez de dibujar algo encimado: cada pieza cae entera dentro del contorno, ninguna
 * se monta sobre otra, y ninguna invade una calle (las de OpenStreetMap que se conservan).
 */

import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'

/** A: beige, B: blanco, G: edificio de amenidades (muro gris oscuro). */
export type Tono = 'A' | 'B' | 'G'

export interface EdificioConjunto {
  nombre: string
  /** Anillo cerrado en metros locales. */
  anillo: Punto[]
  altura: number
  tono: Tono
  /** Solo en las alas de vivienda (A y B) y el edificio de amenidades (G), que dibuja la capa de casas con su modelo. */
  ala?: {
    /** Centro del borde que da al andador, y hacia dónde mira (vector unitario). */
    frente: Punto
    /** Metros entre el frente y sus cajones, que van a la orilla de la calle (Sabbia). */
    cajones?: number
    mira: Punto
    largo: number
    fondo: number
    /** Reflejado de izquierda a derecha (las casas de Los Robles van en parejas espejadas). */
    espejo?: boolean
  }
  /** Índice, dentro de los modelos de la zona, de la casa que lo dibuja; si falta, lo decide el tono (Altana). */
  modelo?: number
  /** Volumen sencillo, sin modelo: se dibuja como cualquier edificio, con el color de su `tono`. */
  bloque?: true
}

export interface SueloConjunto {
  nombre: string
  anillo: Punto[]
  superficie:
    | 'futbol'
    | 'padel'
    | 'padel-azul'
    | 'basquetbol'
    | 'basquetbol-azul'
    | 'pickleball'
    /** Las canchas de pickleball de Tähi: la cancha con sus rayas, la cocina roja y el piso naranja que las rodea. */
    | 'pickleball-terracota'
    | 'cancha-roja'
    | 'cancha-naranja'
    | 'pista'
    | 'arena'
    | 'tierra'
    /** Jardín de grava: se siembra de magueyes y órganos. */
    | 'grava'
    /** Terreno de obra: tierra removida sin plantas. */
    | 'obra'
    | 'hule'
    /** Pasto sintético: verde claro con grano y corte finos, distinto del pasto natural moteado. */
    | 'sintetico'
    /** Suelo seco y sin obra, de las partes de un parque que todavía no se terminan: tierra apisonada con grano. */
    | 'tierra-seca'
    /** Plazas de ladrillo (Saki). */
    | 'adoquin'
    | 'agua'
    | 'concreto'
    | 'estacionamiento'
    | 'cesped'
    | 'asfalto'
    /** Campo de golf: calle de juego (con franjas de corte), green y el rough que une todo el campo. */
    | 'calle'
    | 'green'
    | 'rough'
  /** Sin contorno: piezas de pavimento que se enciman y deben leerse como una sola. */
  sinBorde?: true
  /** Pavimento peatonal con juntas de losa. */
  losas?: true
  /** Solo para estacionamiento: hacia dónde corren las hileras, en grados desde el este, 0 a 180. */
  rumbo?: number
  /** Solo para estacionamiento: obstáculos dentro del lote (anillos cerrados) que los cajones esquivan. */
  huecos?: Punto[][]
  /** Solo para estacionamiento: puntos del perímetro por donde entran y salen los autos. */
  accesos?: Punto[]
  /** Solo para estacionamiento: las hileras corren exactamente hacia `rumbo`, no hacia el lado más cercano al primer acceso. */
  rumboFijo?: boolean
}

export interface Conjunto {
  edificios: EdificioConjunto[]
  suelos: SueloConjunto[]
  /** Rectángulos de cuatro esquinas (anillo cerrado de cinco puntos). */
  pergolas: { nombre: string; anillo: Punto[]; lona?: boolean }[]
  /** `entero`: una unión corta que el recorte de banquetas no toca. */
  andadores: { nombre: string; linea: Punto[]; entero?: boolean }[]
  /** Muros que cierran un terreno, como polilíneas en metros locales (Condesa II). */
  muros?: Punto[][]
  /** Piezas levantadas (portales, arcos y muros de acceso): viajan en las teselas como las pérgolas. */
  elevadas?: {
    anillo: Punto[]
    /** Las que dibuja la capa `pergolas`: portal y naranja como volumen, metal, malla y red como piezas de cancha. */
    tipo:
      | 'portal'
      | 'naranja'
      | 'piedra'
      | 'coral'
      | 'ambar'
      | 'reja'
      | 'metal'
      | 'malla'
      | 'red'
      | 'mata'
      | 'madera'
      | 'farol'
      | 'malla-verde'
      | 'verde'
      | 'azul'
      | 'vela'
      | 'pasto'
      | 'concreto'
      | 'amarillo'
      | 'morado'
      | 'terracota'
      | 'miel'
      | 'crema'
      | 'roca'
      | 'tabaco'
      | 'adoquin'
      | 'adoquin2'
      | 'rocaosc'
      | 'rocaclara'
      | 'rocaocre'
      | 'rocagris'
      | 'forja'
    base: number
    height: number
  }[]
  /** Orillas del pavimento peatonal, como líneas cerradas: ahí se dibuja la guarnición. */
  guarniciones?: Punto[][]
  /** Calles propias que sustituyen a las de `viasOmitidas` (Los Robles). */
  calles?: Punto[][]
  /**
   * Carriles que se suman a una vía de OpenStreetMap (una calzada que en una caseta se vuelve de dos): salen en
   * `nuevas`, con la clase y el sentido de la vía y sin su nombre.
   */
  carriles?: { via: number; nuevas: Punto[][] }[]
  /** Huellas que las banquetas esquivan aunque el conjunto sea un parque (las torres de una entrada). */
  estorbos?: Punto[][]
  /** Terreno que la pieza ocupa y que los suelos de pavimento de los conjuntos vecinos le ceden (se restan de sus polígonos). */
  reserva?: Punto[][]
  /** Sitios de los árboles, en metros locales: la retícula del plano ya sin las piezas, los andadores ni el borde. */
  arboles: Punto[]
  /** Plantas puestas a mano por especie, en metros locales (Jamadí). */
  plantas?: { especie: Especie; sitios: Punto[] }[]
  /** Terreno donde la retícula del parque no siembra (Jamadí). */
  despejado?: Punto[][]
  /** Contorno propio en metros locales, cuando el conjunto no tiene polígono en OpenStreetMap (Los Robles). */
  contorno?: Punto[]
}

/** Las medidas del plano, en metros, en el marco (u, v). */
const COLUMNAS = [
  { u: 58, tono: 'A' },
  { u: 91, tono: 'A' },
  { u: 124, tono: 'A' },
  { u: 157, tono: 'B' },
] as const
const FONDO_ALA = 9
const LARGO_ALA = 16
/** Andador de 3 m más un metro libre a cada lado: las torres de las alas sobresalen medio metro. */
const ANCHO_ANDADOR = 5
const PARES = [31, 49, 67]
const NIVELES = 3
/** Un piso, un poco sobre las vigas de la pérgola (`ALTO_LOSA`, 3 m). */
const ALTURA_AMENIDADES = PISO
/** Hueco verde entre el ala este de una columna y el ala oeste de la siguiente: 33 de paso menos andador y dos alas. */
const CALLE_VERDE = 33 - ANCHO_ANDADOR - 2 * FONDO_ALA
/** Separación de los troncos, en metros: 33 de columna a columna son cuatro pasos justos (antes seis: con 5,5 m el arbolado salió espeso). */
export const PASO_ARBOL = 8.25
/** Aire de un tronco respecto de una pieza de suelo o pérgola, del eje de un andador y del borde del terreno. */
const AIRE_ARBOL = 2
const AIRE_ANDADOR = 4.5
const AIRE_BORDE = 2.5
/** Distancia mínima del eje de una calle a cualquier pieza: media calzada más aire. */
const LIBRE_DE_CALLE = 4
/** El estacionamiento sí se pega a su calle, pero sin pisarla. */
const LIBRE_DEL_ESTACIONAMIENTO = 3.2

export const distancia = (p: Punto, linea: readonly Punto[]): number => {
  let d = Number.POSITIVE_INFINITY
  for (let i = 0; i + 1 < linea.length; i++) {
    const [ax, ay] = linea[i] as Punto
    const [bx, by] = linea[i + 1] as Punto
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2
    const t =
      l2 === 0
        ? 0
        : Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2))
    d = Math.min(d, Math.hypot(p[0] - (ax + t * (bx - ax)), p[1] - (ay + t * (by - ay))))
  }
  return d
}

/**
 * Hasta dónde llega la boca de un acceso para quedar pegada a la calle: el primer valor de `t` (de `t0` hacia `t1`, a pasos
 * de 2 cm) donde el punto `en(t)` queda a `libre` m del eje de la calle más cercana. Sin calles (o si no la alcanza) devuelve `t1`.
 */
export const pegarALaCalle = (
  en: (t: number) => Punto,
  calles: readonly (readonly Punto[])[],
  libre: number,
  t0: number,
  t1: number,
): number => {
  const paso = t1 >= t0 ? 0.02 : -0.02
  for (let t = t0; paso > 0 ? t <= t1 : t >= t1; t += paso)
    if (calles.some((c) => distancia(en(t), c) <= libre)) return t
  return t1
}

/**
 * La pata de un acceso con la boca abierta, como la garganta de Paseo Zibatá: sale de `desde` (centro de su arranque, en (a, b))
 * hacia `dir` (unitaria), de `ancho` m, y termina en un chaflán de `ensanche` m por lado pegado al borde de la calzada (a `libre` m del
 * eje de la calle). Devuelve el anillo abierto en (a, b), del lado izquierdo de `dir` al derecho (a la izquierda queda -n); sin
 * calles la pata mide `sinCalle` m.
 */
export const bocaDirigida = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[],
  o: {
    desde: Punto
    dir: Punto
    ancho: number
    sinCalle: number
    ensanche?: number
    libre?: number
    maximo?: number
  },
): Punto[] => {
  const { desde, dir, ancho, sinCalle, ensanche = 2.5, libre = 1.93, maximo = 60 } = o
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  const n: Punto = [-dir[1], dir[0]]
  const medio = ancho / 2
  const en = (s: number, t: number): Punto => [
    desde[0] + n[0] * s + dir[0] * t,
    desde[1] + n[1] * s + dir[1] * t,
  ]
  const lados = [-medio - ensanche, -medio, 0, medio, medio + ensanche]
  const tope = lados.map((s) =>
    calles.length === 0
      ? sinCalle
      : pegarALaCalle((t) => aMundo(...en(s, t)), calles, libre, 0, maximo),
  )
  const t = (i: number): number => tope[i] as number
  return [
    en(-medio, 0),
    en(-medio, t(1) - ensanche),
    ...lados.map((s, i): Punto => en(s, t(i))),
    en(medio, t(3) - ensanche),
    en(medio, 0),
  ]
}

/** `bocaDirigida` hacia +a, desde `a0` y centrada en `b`. */
export const bocaAbierta = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[],
  o: { a0: number; b: number; ancho: number; sinCalle: number; ensanche?: number; libre?: number },
): Punto[] => bocaDirigida(eje, calles, { ...o, desde: [o.a0, o.b], dir: [1, 0] })

/** Puntos de un anillo o línea: cada vértice y uno cada 2 m a lo largo de los lados. */
export const muestras = (anillo: readonly Punto[]): Punto[] =>
  anillo.flatMap((p, i) => {
    const q = anillo[i + 1]
    if (!q) return [p]
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2))
    return Array.from(
      { length: n },
      (_, k): Punto => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
    )
  })

export function disponerConjunto(
  poligono: readonly Punto[],
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  // v entra al terreno: el sentido que apunta al centro del contorno.
  const cx = poligono.reduce((s, p) => s + p[0], 0) / poligono.length
  const cy = poligono.reduce((s, p) => s + p[1], 0) / poligono.length
  let v: Punto = [-u[1], u[0]]
  if ((cx - eje[0][0]) * v[0] + (cy - eje[0][1]) * v[1] < 0) v = [-v[0], -v[1]]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] + b * v[0],
    eje[0][1] + a * u[1] + b * v[1],
  ]
  const rect = (u0: number, v0: number, u1: number, v1: number): Punto[] => {
    const anillo = [aMundo(u0, v0), aMundo(u1, v0), aMundo(u1, v1), aMundo(u0, v1)]
    return [...anillo, anillo[0] as Punto]
  }

  const edificios: EdificioConjunto[] = []
  const andadores: Conjunto['andadores'] = []
  const vFin = (PARES.at(-1) as number) + LARGO_ALA + 2
  for (const [k, columna] of COLUMNAS.entries()) {
    const c = columna.u
    andadores.push({
      nombre: `Andador ${k + 1}`,
      linea: [aMundo(c, (PARES[0] as number) - 2), aMundo(c, vFin)],
    })
    for (const [j, v0] of PARES.entries()) {
      for (const lado of ['oeste', 'este'] as const) {
        const oeste = lado === 'oeste'
        const [a0, a1] = oeste
          ? [c - ANCHO_ANDADOR / 2 - FONDO_ALA, c - ANCHO_ANDADOR / 2]
          : [c + ANCHO_ANDADOR / 2, c + ANCHO_ANDADOR / 2 + FONDO_ALA]
        const sentido = oeste ? 1 : -1
        edificios.push({
          nombre: `Columna ${k + 1}, par ${j + 1}, ala ${lado}`,
          anillo: rect(a0, v0, a1, v0 + LARGO_ALA),
          altura: NIVELES * PISO,
          tono: columna.tono,
          ala: {
            frente: aMundo(oeste ? a1 : a0, v0 + LARGO_ALA / 2),
            mira: [u[0] * sentido, u[1] * sentido],
            largo: LARGO_ALA,
            fondo: FONDO_ALA,
          },
        })
      }
    }
  }
  // Edificio de amenidades (gimnasio y recepción), pegado al extremo norte de la pérgola como en las fotos del
  // propietario: muro gris oscuro a la altura de las vigas. Su fachada con el espejo mira a la alberca, hacia -u.
  edificios.push({
    nombre: 'Edificio de amenidades',
    anillo: rect(36, 45, 45, 56),
    altura: ALTURA_AMENIDADES,
    tono: 'G',
    ala: { frente: aMundo(36, 50.5), mira: [-u[0], -u[1]], largo: 11, fondo: 9 },
  })

  // Las hileras del estacionamiento corren a lo largo de la calle de acceso.
  const rumbo = ((Math.atan2(u[1], u[0]) * 180) / Math.PI + 180) % 180
  const suelos: SueloConjunto[] = [
    {
      nombre: 'Estacionamiento',
      anillo: rect(42, 13.2, 172, 22.2),
      superficie: 'estacionamiento',
      rumbo,
    },
    { nombre: 'Cancha', anillo: rect(2, 31, 18, 61), superficie: 'futbol' },
    { nombre: 'Terraza de la alberca', anillo: rect(22, 31, 34, 49), superficie: 'concreto' },
    { nombre: 'Alberca', anillo: rect(24, 33, 32, 46), superficie: 'agua' },
    { nombre: 'Cancha de pádel', anillo: rect(22, 53, 33, 75), superficie: 'padel' },
  ]
  const pergolas = [{ nombre: 'Pérgola y gimnasio', anillo: rect(36, 31, 45, 45) }]

  // Todo lo que ocupa suelo, con el aire que necesita respecto de las calles.
  const piezas = [
    ...edificios.map((e) => ({ nombre: e.nombre, anillo: e.anillo, libre: LIBRE_DE_CALLE })),
    ...suelos.map((s) => ({
      nombre: s.nombre,
      anillo: s.anillo,
      libre: s.superficie === 'estacionamiento' ? LIBRE_DEL_ESTACIONAMIENTO : LIBRE_DE_CALLE,
    })),
    ...pergolas.map((p) => ({ ...p, libre: LIBRE_DE_CALLE })),
    ...andadores.map((a) => ({ nombre: a.nombre, anillo: a.linea, libre: 0 })),
  ]
  for (const pieza of piezas) {
    const puntos = muestras(pieza.anillo)
    if (puntos.some((p) => !puntoEnPoligono(p[0], p[1], poligono)))
      throw new Error(`conjunto: "${pieza.nombre}" se sale del contorno del terreno`)
    for (const calle of calles) {
      // Un tramo suelto que termina dentro de la pieza no toca su borde: se busca por separado.
      if (pieza.libre > 0 && calle.some((q) => puntoEnPoligono(q[0], q[1], pieza.anillo)))
        throw new Error(`conjunto: una calle termina dentro de "${pieza.nombre}"`)
      if (pieza.libre > 0 && puntos.some((p) => distancia(p, calle) < pieza.libre))
        throw new Error(
          `conjunto: "${pieza.nombre}" queda a menos de ${pieza.libre} m de una calle`,
        )
    }
  }
  // Ninguna pieza de suelo se monta sobre otra (en el marco del plano son rectángulos alineados a los ejes).
  const caja = (anillo: readonly Punto[]): [number, number, number, number] => {
    const us = anillo.map((p) => (p[0] - eje[0][0]) * u[0] + (p[1] - eje[0][1]) * u[1])
    const vs = anillo.map((p) => (p[0] - eje[0][0]) * v[0] + (p[1] - eje[0][1]) * v[1])
    return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)]
  }
  // La alberca va dentro de su terraza: no cuenta como pieza aparte.
  const ocupan = piezas.filter((p) => p.libre > 0 && p.nombre !== 'Alberca')
  for (const [i, a] of ocupan.entries()) {
    const A = caja(a.anillo)
    for (const b of ocupan.slice(i + 1)) {
      const B = caja(b.anillo)
      if (A[0] < B[2] - 1e-6 && B[0] < A[2] - 1e-6 && A[1] < B[3] - 1e-6 && B[1] < A[3] - 1e-6)
        throw new Error(`conjunto: "${a.nombre}" se monta sobre "${b.nombre}"`)
    }
  }
  // Los sitios de los árboles: una retícula en el marco del plano, anclada para que su columna caiga en el centro de
  // cada calle verde entre alas (así entre dos filas de edificios queda una sola fila de troncos) y escalonada en
  // las columnas vecinas. Solo se descarta lo que cae sobre una pieza, el andador o muy cerca del borde del terreno;
  // la distancia a edificios y calles la vuelve a revisar `placeTrees`.
  const [uMin, vMin, uMax, vMax] = caja(poligono)
  const centroDeCalleVerde = COLUMNAS[0].u + ANCHO_ANDADOR / 2 + FONDO_ALA + CALLE_VERDE / 2
  const arboles: Punto[] = []
  const vInicial = PARES[0] as number
  const primeraU =
    centroDeCalleVerde - PASO_ARBOL * Math.ceil((centroDeCalleVerde - uMin) / PASO_ARBOL)
  for (let i = 0; primeraU + i * PASO_ARBOL <= uMax; i++) {
    const a = primeraU + i * PASO_ARBOL
    const primeraV =
      vInicial - PASO_ARBOL * Math.ceil((vInicial - vMin) / PASO_ARBOL) + (i % 2) * (PASO_ARBOL / 2)
    for (let b = primeraV; b <= vMax; b += PASO_ARBOL) {
      const p = aMundo(a, b)
      const sobrePieza = piezas.some((q) => {
        if (q.libre === 0) return false
        const [u0, v0, u1, v1] = caja(q.anillo)
        return (
          a > u0 - AIRE_ARBOL && a < u1 + AIRE_ARBOL && b > v0 - AIRE_ARBOL && b < v1 + AIRE_ARBOL
        )
      })
      if (sobrePieza) continue
      if (andadores.some((w) => distancia(p, w.linea) < AIRE_ANDADOR)) continue
      if (!puntoEnPoligono(p[0], p[1], poligono) || distancia(p, poligono) < AIRE_BORDE) continue
      arboles.push(p)
    }
  }
  return { edificios, suelos, pergolas, andadores, arboles }
}

/** Envolvente convexa de las piezas, ensanchada `margen` metros desde su centro (anillo abierto). */
export function casco(puntos: readonly Punto[], margen: number): Punto[] {
  const orden = [...puntos].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cruz = (o: Punto, a: Punto, b: Punto): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const mitad = (lista: readonly Punto[]): Punto[] => {
    const h: Punto[] = []
    for (const q of lista) {
      while (h.length >= 2 && cruz(h[h.length - 2] as Punto, h[h.length - 1] as Punto, q) <= 0)
        h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  const hull = [...mitad(orden), ...mitad([...orden].reverse())]
  const cx = hull.reduce((s, q) => s + q[0], 0) / hull.length
  const cy = hull.reduce((s, q) => s + q[1], 0) / hull.length
  return hull.map((q) => {
    const d = Math.hypot(q[0] - cx, q[1] - cy) || 1
    return [q[0] + ((q[0] - cx) / d) * margen, q[1] + ((q[1] - cy) / d) * margen]
  })
}
