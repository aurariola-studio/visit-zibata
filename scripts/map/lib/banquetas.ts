/**
 * Banquetas y pasos peatonales (del propietario, 2026-12-14): toda calle principal tiene andador a su lado, con matas,
 * luminarias, bancas de concreto y botes, y donde un andador cruza una calle hay cebra. Nada se encima: la banqueta se
 * genera como líneas propias, recortadas donde hay asfalto, algo ya modelado u otra banqueta, y unidas en las puntas.
 */
import { puntoEnPoligono } from './casas.ts'
import { RAYAS_DE_AVENIDA, RAYAS_DE_BARRIO, rayasDePaso } from './rayas.ts'

/** Longitud y latitud en la entrada y la salida; metros por dentro. */
type Punto = [number, number]
export interface Calle {
  lineas: Punto[][]
  clase: string
  nombre?: string | undefined
  oneway?: boolean | undefined
  /** El anillo de una rotonda: ahí no hay pasos, a su isla no se cruza a pie. */
  glorieta?: boolean | undefined
}
export type Material = 'reja' | 'farol' | 'portal' | 'concreto'
/** Un mueble: dónde está y sus cajas (anillo, material, base y tope). */
export interface Mueble {
  sitio: Punto
  piezas: [Punto[], Material, number, number][]
}
export interface Entrada {
  calles: readonly Calle[]
  /** Las líneas peatonales que ya trae el mapa. */
  andadores: readonly Punto[][]
  /** Uniones cortas que se dibujan tal cual: no se recortan, pero nada se pone encima. */
  enteros?: readonly Punto[][]
  dentro: (p: Punto) => boolean
  enParque?: (p: Punto) => boolean
  /** Anillos de lo ya modelado (plazas, condominios y edificios): ahí no va banqueta ni andador viejo. */
  solidos?: readonly Punto[][]
  /** Las cebras ya dibujadas a mano, que no se repiten. */
  puestas?: readonly Punto[]
}

/** Del eje de la calle al de su banqueta. */
const SEPARACION = 6
/** Más cerca que esto del eje de una calle es asfalto o su orilla. */
const ASFALTO = 4.2
/** Tramo de asfalto que una banqueta salta sin cortarse: una calle lateral, o dos casi juntas. */
const PUENTE = 20
/** Hasta dónde busca un paso su banqueta, desde el eje de la calle que cruza. */
const ALCANCE_DE_PASO = 12
/** Matas: un grupo cada tantos metros, en hilera corta detrás de la banqueta (a lo largo, desde el eje). */
const CADA_GRUPO = 19
const HILERA = [-3.2, -1.9, -0.6, 0.7, 2, 3.3] as const
/** Luminarias cada tantos metros (entre árboles de avenida) y bancas con bote cada cuatro. */
const CADA_LUZ = 38
const CADA_BANCA = 152

const X = 111_320 * Math.cos((20.676 * Math.PI) / 180)
const Y = 110_700
const aMetros = ([lng, lat]: Punto): Punto => [lng * X, lat * Y]
const aGrados = ([x, y]: Punto): Punto => [x / X, y / Y]

const resta = (a: Punto, b: Punto): Punto => [a[0] - b[0], a[1] - b[1]]
const mas = (a: Punto, d: Punto, k: number): Punto => [a[0] + d[0] * k, a[1] + d[1] * k]
const cruz = (a: Punto, b: Punto): number => a[0] * b[1] - a[1] * b[0]
const punto = (a: Punto, b: Punto): number => a[0] * b[0] + a[1] * b[1]
const largo = (a: Punto): number => Math.hypot(a[0], a[1])
const unidad = (a: Punto): Punto => [a[0] / (largo(a) || 1), a[1] / (largo(a) || 1)]
/** La normal a la derecha del sentido `d`. */
const derecha = (d: Punto): Punto => [d[1], -d[0]]
const entre = (a: Punto, b: Punto, t: number): Punto => mas(a, resta(b, a), t)
const longitud = (l: readonly Punto[]): number =>
  l.slice(1).reduce((s, b, i) => s + largo(resta(b, l[i] as Punto)), 0)

interface Tramo {
  a: Punto
  b: Punto
  calle: number
}
const masCercano = (p: Punto, { a, b }: Tramo): Punto => {
  const d = resta(b, a)
  return mas(a, d, Math.max(0, Math.min(1, punto(resta(p, a), d) / (punto(d, d) || 1))))
}
const distanciaATramo = (p: Punto, tramo: Tramo): number => largo(resta(p, masCercano(p, tramo)))

/** Rejilla: cada cosa se guarda en las celdas de su caja y se busca solo en las vecinas. */
function rejilla<T>(celda: number) {
  const celdas = new Map<string, T[]>()
  const claves = (a: Punto, b: Punto, margen: number): string[] => {
    const salida: string[] = []
    const desde = (e: 0 | 1) => Math.floor((Math.min(a[e], b[e]) - margen) / celda)
    const hasta = (e: 0 | 1) => Math.floor((Math.max(a[e], b[e]) + margen) / celda)
    for (let i = desde(0); i <= hasta(0); i++)
      for (let j = desde(1); j <= hasta(1); j++) salida.push(`${i},${j}`)
    return salida
  }
  return {
    pon(cosa: T, a: Punto, b: Punto): void {
      for (const c of claves(a, b, 0)) {
        const lista = celdas.get(c)
        if (lista) lista.push(cosa)
        else celdas.set(c, [cosa])
      }
    },
    cerca: (a: Punto, b: Punto, margen = 0): T[] => [
      ...new Set(claves(a, b, margen).flatMap((c) => celdas.get(c) ?? [])),
    ],
  }
}

/** Dónde se cortan dos tramos, si lo hacen con un ángulo de más de 35 grados. */
const corte = (p: Punto, q: Punto, { a, b }: Tramo): Punto | undefined => {
  const [r, s] = [resta(q, p), resta(b, a)]
  const d = cruz(r, s)
  if (Math.abs(d) < 0.57 * largo(r) * largo(s)) return undefined
  const [t, u] = [cruz(resta(a, p), s) / d, cruz(resta(a, p), r) / d]
  // Un margen mínimo, para que un extremo que cae justo sobre la calle cuente.
  return t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 ? entre(p, q, t) : undefined
}

/** La línea paralela a `lado` metros a la derecha, con las esquinas a inglete para que no se abran ni se crucen. */
function paralela(linea: readonly Punto[], lado: number): Punto[] {
  const l = linea.filter((p, i) => i === 0 || largo(resta(p, linea[i - 1] as Punto)) > 0.05)
  if (l.length < 2) return []
  return l.map((p, i) => {
    const antes = unidad(resta(p, l[i - 1] ?? p))
    const despues = unidad(resta(l[i + 1] ?? p, p))
    const [n1, n2] = [derecha(i > 0 ? antes : despues), derecha(i < l.length - 1 ? despues : antes)]
    const m = unidad([n1[0] + n2[0], n1[1] + n2[1]])
    return mas(p, m, lado / Math.max(0.5, punto(m, n1)))
  })
}

/** La línea con un punto cada `paso` metros o menos, conservando sus vértices. */
function muestras(l: readonly Punto[], paso = 2): Punto[] {
  return l.flatMap((b, i) => {
    const a = l[i - 1]
    if (!a) return [b]
    const n = Math.max(1, Math.ceil(largo(resta(b, a)) / paso))
    return Array.from({ length: n }, (_, k) => entre(a, b, (k + 1) / n))
  })
}

/** El punto a `d` metros del principio de la línea y `fuera` metros a su derecha, con el sentido de la línea ahí. */
function junto(
  linea: readonly Punto[],
  d: number,
  fuera: number,
): { p: Punto; t: Punto } | undefined {
  let antes = 0
  for (let i = 1; i < linea.length; i++) {
    const [a, b] = [linea[i - 1] as Punto, linea[i] as Punto]
    const l = largo(resta(b, a))
    if (l > 0 && d <= antes + l) {
      const t = unidad(resta(b, a))
      return { p: mas(entre(a, b, (d - antes) / l), derecha(t), fuera), t }
    }
    antes += l
  }
  return undefined
}

/** Caja de `ancho` en el sentido `t` por `fondo` a lo cruzado, con centro en `o`. */
function caja(o: Punto, t: Punto, ancho: number, fondo: number): Punto[] {
  const n = derecha(t)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ].map(([u, v]) =>
    aGrados(mas(mas(o, t, ((u as number) * ancho) / 2), n, ((v as number) * fondo) / 2)),
  )
}

/** Poste delgado con brazo y cabeza hacia la calle (`n`). Las cajas se tocan, no se enciman. */
const luminaria = (o: Punto, n: Punto): Mueble => ({
  sitio: aGrados(o),
  piezas: [
    [caja(o, n, 0.3, 0.3), 'reja', 0, 7.8],
    [caja(mas(o, n, 0.7), n, 1.4, 0.14), 'reja', 7.8, 7.96],
    [caja(mas(o, n, 1.7), n, 0.6, 0.36), 'farol', 7.74, 8],
  ],
})
/** La del camellón, de dos brazos, uno hacia cada calzada. */
const luminariaDoble = (o: Punto, n: Punto): Mueble => ({
  sitio: aGrados(o),
  piezas: [
    [caja(o, n, 0.36, 0.36), 'reja', 0, 9],
    [caja(o, n, 2.4, 0.16), 'reja', 9, 9.18],
    [caja(mas(o, n, 1.55), n, 0.7, 0.4), 'farol', 8.94, 9.22],
    [caja(mas(o, n, -1.55), n, 0.7, 0.4), 'farol', 8.94, 9.22],
  ],
})
const banca = (o: Punto, t: Punto): Mueble => ({
  sitio: aGrados(o),
  piezas: [[caja(o, t, 1.8, 0.55), 'concreto', 0, 0.45]],
})
const bote = (o: Punto, t: Punto): Mueble => ({
  sitio: aGrados(o),
  piezas: [
    [disco(o, 0.27), 'reja', 0.3, 0.9],
    [caja(mas(o, t, 0.34), t, 0.08, 0.08), 'farol', 0, 1.15],
  ],
})
const disco = (o: Punto, r: number): Punto[] =>
  Array.from({ length: 9 }, (_, k) =>
    aGrados([o[0] + r * Math.cos((k * Math.PI) / 4), o[1] + r * Math.sin((k * Math.PI) / 4)]),
  )

/** Las rayas de un paso (lib/rayas.ts): iguales en todo el mapa, con el lado largo a lo largo de la calle. */
function cebra(centro: Punto, { a, b }: Tramo, rayas: number): Punto[][] {
  return rayasDePaso(centro, resta(b, a), rayas).map((r) => r.map(aGrados))
}

export function banquetas(entrada: Entrada): {
  /** Las banquetas, como líneas. */
  aceras: Punto[][]
  /** Lo que queda de cada andador (en el mismo orden); el que no se toca es la misma línea. */
  andadores: Punto[][][]
  cebras: Punto[][]
  matas: Punto[]
  muebles: Mueble[]
  /** Si un árbol ahí quedaría sobre una banqueta o con la copa encima de un mueble. */
  estorba: (p: Punto) => boolean
} {
  const { calles, andadores, dentro, puestas = [] } = entrada
  const lineas = calles.map((c) => c.lineas.map((l) => l.map(aMetros)))
  const cruzables = new Set(['street', 'tertiary', 'primary'])
  const tramosDe = (l: readonly Punto[], calle: number): Tramo[] =>
    l.slice(1).map((b, i) => ({ a: l[i] as Punto, b, calle }))

  const enCalles = rejilla<Tramo>(40)
  lineas.forEach((ls, i) => {
    if (cruzables.has((calles[i] as Calle).clase))
      for (const l of ls) for (const t of tramosDe(l, i)) enCalles.pon(t, t.a, t.b)
  })
  const enAsfalto = (p: Punto, m = ASFALTO): boolean =>
    enCalles.cerca(p, p, m).some((t) => distanciaATramo(p, t) < m)

  const enSolidos = rejilla<Punto[]>(50)
  for (const anillo of entrada.solidos ?? []) {
    const a = anillo.map(aMetros)
    const xs = a.map((p) => p[0])
    const ys = a.map((p) => p[1])
    enSolidos.pon(a, [Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)])
  }
  const ocupado = (p: Punto): boolean =>
    enSolidos.cerca(p, p).some((a) => puntoEnPoligono(p[0], p[1], a))

  const cortes: { p: Punto; tramo: Tramo }[] = []
  const aMano = puestas.map(aMetros)
  const anota = (p: Punto, tramo: Tramo): void => {
    if ((calles[tramo.calle] as Calle).glorieta) return
    if (!dentro(aGrados(p)) || cortes.some((c) => largo(resta(c.p, p)) < 6)) return
    if (!aMano.some((q) => largo(resta(q, p)) < 8)) cortes.push({ p, tramo })
  }

  const principal = (c: Calle): boolean =>
    c.clase === 'tertiary' ||
    c.clase === 'primary' ||
    (c.clase === 'street' && c.nombre?.startsWith('Avenida') === true)
  /** Los lados con banqueta: con un solo sentido, por fuera (a la derecha); a la izquierda queda el camellón. */
  const lados = calles.flatMap((calle, i) => {
    const ls = lineas[i] as Punto[][]
    const medio = ls[0]?.[Math.floor((ls[0]?.length ?? 0) / 2)]
    if (!principal(calle) || !medio || !dentro(aGrados(medio))) return []
    return ls.flatMap((l) =>
      (calle.oneway ? [1] : [1, -1]).map((signo) => ({ calle: i, l, signo })),
    )
  })

  // ── Las banquetas: cada lado, sin lo que cae en asfalto, sobre algo modelado o sobre otra banqueta. ──
  const puestos = rejilla<{ p: Punto; de: number }>(10)
  const corridas: Punto[][] = []
  for (const { calle, l, signo } of lados) {
    const acera = paralela(l, signo * SEPARACION)
    for (const t of tramosDe(acera, calle))
      for (const otra of enCalles.cerca(t.a, t.b)) {
        if (otra.calle === calle) continue
        const p = corte(t.a, t.b, otra)
        if (p) anota(p, otra)
      }
    const nuevas: Punto[][] = []
    let abierta: Punto[] | undefined
    const s = muestras(acera)
    const libres = s.map(
      (q) =>
        dentro(aGrados(q)) &&
        !ocupado(q) &&
        !puestos.cerca(q, q, 3).some((o) => largo(resta(o.p, q)) < 3),
    )
    const va = s.map((q, k) => libres[k] === true && !enAsfalto(q))
    // La calle que cruza no la corta: sigue por debajo, la calle se pinta encima y queda borde con borde. No hacia
    // una rotonda, a su isla no se cruza a pie.
    for (let k = 1; k < s.length; k++) {
      if (va[k] || !va[k - 1]) continue
      let fin = k
      while (fin < s.length && libres[fin] && !va[fin]) fin++
      if (!va[fin] || longitud(s.slice(k - 1, fin + 1)) > PUENTE) continue
      const cruzadas = s
        .slice(k, fin + 1)
        .flatMap((b, m) =>
          enCalles
            .cerca(s[k + m - 1] as Punto, b)
            .filter((o) => o.calle !== calle && corte(s[k + m - 1] as Punto, b, o)),
        )
      if (cruzadas.length && !cruzadas.some((o) => (calles[o.calle] as Calle).glorieta))
        va.fill(true, k, fin)
    }
    s.forEach((q, k) => {
      if (!va[k]) abierta = undefined
      else if (abierta) abierta.push(q)
      else {
        abierta = [q]
        nuevas.push(abierta)
      }
    })
    for (const c of nuevas.filter((n) => longitud(n) >= 6)) {
      for (const p of c) puestos.pon({ p, de: corridas.length }, p, p)
      corridas.push(c)
    }
  }
  /**
   * El punto de una banqueta anterior a la número `de` más cercano a `e`, si no hay calle de por medio. Solo las
   * anteriores, para que un hueco no se cierre desde los dos lados y quede encimado.
   */
  const empalme = (e: Punto, de: number, hasta: number): Punto | undefined => {
    const cerca = puestos
      .cerca(e, e, hasta)
      .filter((o) => o.de < de && largo(resta(o.p, e)) < hasta)
      .sort((a, b) => largo(resta(a.p, e)) - largo(resta(b.p, e)))[0]?.p
    return cerca && !enAsfalto(entre(e, cerca, 0.5), 3.5) ? cerca : undefined
  }
  corridas.forEach((c, i) => {
    const inicio = empalme(c[0] as Punto, i, 5)
    const fin = empalme(c.at(-1) as Punto, i, 5)
    if (inicio) c.unshift(inicio)
    if (fin) c.push(fin)
  })

  // Un cabo suelto se ve como una pieza encimada: lo que une dos banquetas o andadores se queda siempre y el resto
  // tiene que ser largo, tanto más cuanto menos llegue a algo. Se repite porque al quitar uno puede quedar suelto el que
  // se apoyaba en él.
  const pasos = [...cortes.map((c) => c.p), ...aMano]
  const delMapa = andadores.flatMap((l) => muestras(l.map(aMetros), 3))
  let quedan = corridas
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const sigue = (e: Punto, c: Punto[]): boolean =>
      delMapa.some((a) => largo(resta(a, e)) < 4) ||
      quedan.some((o) => o !== c && o.some((q) => largo(resta(q, e)) < 2.5))
    quedan = quedan.filter((c) => {
      const puntas = [c[0] as Punto, c.at(-1) as Punto]
      const seguidas = puntas.filter((e) => sigue(e, c))
      if (seguidas.length === 2) return true
      const llegan = puntas.filter(
        (e) => seguidas.includes(e) || pasos.some((a) => largo(resta(a, e)) < 7),
      ).length
      return longitud(c) >= ([35, 22, 14][llegan] as number)
    })
  }

  const enAceras = rejilla<Tramo>(40)
  for (const c of quedan) for (const t of tramosDe(c, -1)) enAceras.pon(t, t.a, t.b)
  const juntoAAcera = (p: Punto, m: number): boolean =>
    enAceras.cerca(p, p, m).some((t) => distanciaATramo(p, t) < m)

  // ── Los andadores del mapa: fuera lo que repite una banqueta o pasa sobre algo modelado. ──
  const repite = (a: Punto, b: Punto): boolean => {
    const medio = entre(a, b, 0.5)
    if (ocupado(medio)) return true
    const r = resta(b, a)
    const alcance = entrada.enParque?.(aGrados(medio)) ? 8 : 16
    return enAceras.cerca(medio, medio, alcance).some((t) => {
      const d = resta(t.b, t.a)
      return (
        distanciaATramo(medio, t) < alcance && Math.abs(cruz(r, d)) < 0.57 * largo(r) * largo(d)
      )
    })
  }
  const cruza = (l: readonly Punto[]): boolean =>
    l.slice(1).some((b, i) => {
      const a = l[i] as Punto
      return enCalles.cerca(a, b).some((t) => corte(a, b, t))
    })
  const vertices = andadores.map((l) => muestras(l.map(aMetros), 3))
  /**
   * Los tramos de un andador que asoman entre dos calzadas (isletas y camellones) se ven como una pieza suelta: fuera
   * los cortos que no llegan ni a una banqueta ni a otro andador. Devuelve qué segmentos sobran.
   */
  const enIsletas = (s: readonly Punto[], cual: number): Set<number> => {
    const asfalto = s.slice(1).map((b, i) => enAsfalto(entre(s[i] as Punto, b, 0.5), 3.5))
    const sirve = (e: Punto): boolean =>
      juntoAAcera(e, 4) ||
      vertices.some((o, k) => k !== cual && o.some((q) => largo(resta(q, e)) < 4))
    const sobran = new Set<number>()
    for (let i = 0; i < asfalto.length; i++) {
      if (asfalto[i]) continue
      let j = i
      while (j < asfalto.length && !asfalto[j]) j++
      // Sin asfalto en ninguna punta no es una isleta.
      const entreCalles = i > 0 || j < asfalto.length
      const conSalida =
        (i === 0 && sirve(s[0] as Punto)) || (j === asfalto.length && sirve(s[j] as Punto))
      if (entreCalles && !conSalida && longitud(s.slice(i, j + 1)) < 20)
        for (let k = i; k < j; k++) sobran.add(k)
      i = j
    }
    return sobran
  }
  const recortados = andadores.map((original, cual) => {
    const l = original.map(aMetros)
    const trozos: Punto[][] = []
    let abierto: Punto[] | undefined
    let cortado = false
    const s = muestras(l, 3)
    const sobran = enIsletas(s, cual)
    s.slice(1).forEach((q, i) => {
      const p = s[i] as Punto
      if (sobran.has(i) || repite(p, q)) {
        cortado = true
        abierto = undefined
      } else if (abierto) abierto.push(q)
      else {
        abierto = [p, q]
        trozos.push(abierto)
      }
    })
    if (!cortado) return { metros: [l], grados: [original] }
    // Un cabo corto que no cruza nada no lleva a ningún lado; el que queda se acerca a la banqueta.
    const quedan = trozos.filter((t) => longitud(t) >= 10 || cruza(t))
    for (const t of quedan) {
      const [inicio, fin] = [t[0], t.at(-1)].map((e) => empalme(e as Punto, Infinity, 8))
      if (inicio && !ocupado(entre(inicio, t[0] as Punto, 0.5))) t.unshift(inicio)
      if (fin && !ocupado(entre(fin, t.at(-1) as Punto, 0.5))) t.push(fin)
    }
    return { metros: quedan, grados: quedan.map((t) => t.map(aGrados)) }
  })
  const peatonales = recortados.flatMap((r) => r.metros)

  // Cebra solo donde el andador sigue del otro lado, no donde muere en la calle. OpenStreetMap a veces parte el andador
  // justo en la calle, así que un extremo que comparte con otro no es un final.
  const puntas = peatonales.flatMap((l) => [l[0] as Punto, l.at(-1) as Punto])
  const final = (e: Punto): boolean => puntas.filter((q) => largo(resta(q, e)) < 1).length < 2
  const conAcera = new Set(lados.map((l) => l.calle))
  for (const l of peatonales) {
    const extremos = [l[0] as Punto, l.at(-1) as Punto].filter(final)
    l.slice(1).forEach((b, i) => {
      const a = l[i] as Punto
      for (const tramo of enCalles.cerca(a, b)) {
        const p = corte(a, b, tramo)
        if (p && extremos.every((e) => largo(resta(e, p)) > 2.5)) anota(p, tramo)
      }
    })
    // Uno que termina justo sobre una calle con banqueta también la cruza, para llegar al otro lado.
    for (const [e, antes] of [
      [l[0], l[1]],
      [l.at(-1), l.at(-2)],
    ] as [Punto, Punto][]) {
      if (!antes || !final(e)) continue
      for (const tramo of enCalles.cerca(e, e, 2)) {
        const [d, r] = [resta(tramo.b, tramo.a), resta(e, antes)]
        const deFrente = Math.abs(cruz(r, d)) > 0.57 * largo(r) * largo(d)
        if (conAcera.has(tramo.calle) && deFrente && distanciaATramo(e, tramo) < 1.5)
          anota(e, tramo)
      }
    }
  }
  const enAndadores = rejilla<Tramo>(40)
  const enteros = (entrada.enteros ?? []).map((l) => l.map(aMetros))
  const tramosEnteros = enteros.flatMap((l) => tramosDe(l, -1))
  for (const l of [...peatonales, ...enteros])
    for (const t of tramosDe(l, -1)) enAndadores.pon(t, t.a, t.b)
  const juntoAAndador = (p: Punto, m: number): boolean =>
    enAndadores.cerca(p, p, m).some((t) => distanciaATramo(p, t) < m)

  // Un trozo corto metido entre dos calles, sin seguir a ninguna parte, es una pieza suelta en la isleta: se quita solo
  // del dibujo. El que va de paso a paso no es suelto, es por donde se cruza el camellón.
  const enPaso = (e: Punto): boolean =>
    [...cortes.map((c) => c.p), ...aMano].some((a) => largo(resta(a, e)) < 7)
  const finales = rejilla<{ p: Punto; de: Punto[] }>(10)
  for (const l of [...quedan, ...peatonales])
    for (const p of muestras(l)) finales.pon({ p, de: l }, p, p)
  const pildora = (l: Punto[]): boolean => {
    const medio = junto(l, longitud(l) / 2, 0)?.p
    if (!medio || longitud(l) >= 20 || enAsfalto(medio, 3.5)) return false
    if ([l[0] as Punto, l.at(-1) as Punto].every(enPaso)) return false
    return [l[0] as Punto, l.at(-1) as Punto].every(
      (e) =>
        enAsfalto(e, 6.5) &&
        !finales.cerca(e, e, 3).some((o) => o.de !== l && largo(resta(o.p, e)) < 3),
    )
  }
  const aceras = quedan.filter((c) => !pildora(c))

  // ── Cada paso llega a algo por los dos lados (del propietario): al lado que le falta se le pone su tramo. ──
  const enCamino = rejilla<Tramo>(40)
  let caminos = 0
  const anotaCamino = (l: Punto[]): void => {
    for (const t of tramosDe(l, caminos)) enCamino.pon(t, t.a, t.b)
    caminos++
  }
  for (const l of [...aceras, ...peatonales, ...enteros]) anotaCamino(l)
  const uniones: Punto[][] = []
  /** Lo que le falta al lado `u` del paso en `c`: nada, un tramo, o `undefined` si ahí no hay a qué llegar. */
  const haciaUnLado = (c: Punto, u: Punto, calle: number): Punto[] | 'sigue' | undefined => {
    // Ya sigue por ahí, entre en el ángulo que entre: el andador que pasa por el paso tiene un punto a ese lado.
    const porAqui = enCamino.cerca(c, c, 2).filter((t) => distanciaATramo(c, t) < 1.5)
    const delante = mas(c, u, 3)
    const sale = (t: Tramo): boolean =>
      [t.a, t.b, masCercano(delante, t)].some(
        (e) => largo(resta(e, c)) <= 6 && punto(resta(e, c), u) >= 2,
      )
    if (porAqui.some((p) => enCamino.cerca(c, c, 6).some((t) => t.calle === p.calle && sale(t))))
      return 'sigue'
    const hasta = mas(c, u, ALCANCE_DE_PASO)
    const frente = enCamino
      .cerca(c, hasta)
      .map((t) => alFrente(c, u, t))
      .filter((d): d is number => d !== undefined && d > 1 && d <= ALCANCE_DE_PASO)
      .sort((a, b) => a - b)[0]
    const haciaAlla = (q: Punto) => punto(unidad(resta(q, c)), u)
    const q =
      frente !== undefined
        ? mas(c, u, frente)
        : (enCamino
            .cerca(c, c, ALCANCE_DE_PASO)
            .map((t) => masCercano(c, t))
            .filter((o) => largo(resta(o, c)) > 1 && largo(resta(o, c)) <= ALCANCE_DE_PASO)
            .filter((o) => haciaAlla(o) > 0.7)
            .sort((a, b) => largo(resta(a, c)) - largo(resta(b, c)))[0] ??
          // La isleta de una avenida: enfrente está la otra calzada con su propio paso.
          pasosPuestos.find(
            (o) => largo(resta(o, c)) > 4 && largo(resta(o, c)) <= 20 && haciaAlla(o) > 0.85,
          ))
    if (!q || ocupado(entre(c, q, 0.5)) || ocupado(entre(c, q, 0.8))) return undefined
    const saltaCalle = enCalles
      .cerca(c, q)
      .some((t) => t.calle !== calle && corte(entre(c, q, 0.1), entre(c, q, 0.9), t))
    return saltaCalle ? undefined : [c, q]
  }
  const pasosPuestos = [...cortes.map((c) => c.p), ...aMano]
  /** Une los dos lados del paso; dice si llega a algo por ambos. */
  const completa = ({ p, tramo }: { p: Punto; tramo: Tramo }): boolean => {
    const n = derecha(unidad(resta(tramo.b, tramo.a)))
    const c = masCercano(p, tramo)
    const ambos = [n, mas([0, 0], n, -1)].map((u) => haciaUnLado(c, u, tramo.calle))
    if (ambos.includes(undefined)) return false
    for (const union of ambos) {
      if (!Array.isArray(union)) continue
      uniones.push(union)
      // Para que el paso de enfrente no ponga el mismo tramo otra vez.
      anotaCamino(union)
    }
    return true
  }
  const conSalida = cortes.filter(completa)
  // Los pasos dibujados a mano se quedan como están, con sus uniones.
  for (const p of aMano) {
    const tramo = enCalles
      .cerca(p, p, 8)
      .map((t) => ({ t, d: distanciaATramo(p, t) }))
      .filter(({ d }) => d < 8)
      .sort((a, b) => a.d - b.d)[0]?.t
    if (tramo) completa({ p, tramo })
  }
  // El camellón: dos pasos frente a frente, sin otra calle en medio, se unen de uno a otro.
  const enfrentados = conSalida.map(({ p, tramo }) => ({
    c: masCercano(p, tramo),
    n: derecha(unidad(resta(tramo.b, tramo.a))),
    calle: tramo.calle,
  }))
  for (const [i, a] of enfrentados.entries())
    for (const b of enfrentados.slice(i + 1)) {
      const d = largo(resta(b.c, a.c))
      if (d <= 4 || d > PUENTE) continue
      const u = unidad(resta(b.c, a.c))
      const medio = entre(a.c, b.c, 0.5)
      if (Math.abs(punto(u, a.n)) < 0.85 || Math.abs(punto(u, b.n)) < 0.85) continue
      if (ocupado(medio) || juntoAAcera(medio, 1.5)) continue
      const otra = enCalles
        .cerca(a.c, b.c)
        .some((t) => t.calle !== a.calle && t.calle !== b.calle && corte(a.c, b.c, t))
      if (!otra) uniones.push([a.c, b.c])
    }
  // Los tramos nuevos cuentan como banqueta: ni árboles, ni matas, ni muebles encima.
  for (const l of uniones)
    for (const t of tramosDe(l, -1)) {
      enAndadores.pon(t, t.a, t.b)
      enAceras.pon(t, t.a, t.b)
    }

  // ── Muebles: cada uno fuera del asfalto, de lo que se camina, de las cebras y de los demás. ──
  const muebles: Mueble[] = []
  const enMuebles = rejilla<Punto>(10)
  const amueblado = (p: Punto, m: number): boolean =>
    enMuebles.cerca(p, p, m).some((o) => largo(resta(o, p)) < m)
  const amuebla = (p: Punto, mueble: () => Mueble): boolean => {
    const libre =
      dentro(aGrados(p)) &&
      !ocupado(p) &&
      !enAsfalto(p, 3.5) &&
      !juntoAAcera(p, 1.3) &&
      !juntoAAndador(p, 1.3) &&
      !amueblado(p, 1.5) &&
      !cortes.some((c) => largo(resta(c.p, p)) < 4)
    if (!libre) return false
    const puesto = mueble()
    // El mueble entero, no solo su centro: una banca mide 1.8 m. Lo alto (el brazo de una luminaria) sí puede volar.
    const montado = puesto.piezas.some(
      ([anillo, , base]) => base < 2 && anillo.some((v) => ocupado(aMetros(v))),
    )
    if (montado) return false
    enMuebles.pon(p, p, p)
    muebles.push(puesto)
    return true
  }
  const matas: Punto[] = []
  const planta = (p: Punto): void => {
    if (tramosEnteros.some((t) => distanciaATramo(p, t) < 3.5)) return
    if (dentro(aGrados(p)) && !juntoAAcera(p, 2) && !juntoAAndador(p, 2) && !amueblado(p, 1.5))
      matas.push(p)
  }

  for (const { l, signo } of lados) {
    const total = longitud(l)
    const alLado = (d: number, fuera: number) => junto(l, d, signo * fuera)
    for (let d = CADA_LUZ; d < total; d += CADA_LUZ) {
      const q = alLado(d, 7.8)
      if (q) amuebla(q.p, () => luminaria(q.p, mas([0, 0], derecha(q.t), -signo)))
    }
    for (let d = 28; d < total; d += CADA_BANCA) {
      const [a, b] = [alLado(d, 8), alLado(d + 2, 8)]
      if (a && amuebla(a.p, () => banca(a.p, a.t)) && b) amuebla(b.p, () => bote(b.p, b.t))
    }
  }
  const camellon: Punto[] = []
  for (const { calle, l } of lados) {
    if (!(calles[calle] as Calle).oneway) continue
    const total = longitud(l)
    for (let d = CADA_LUZ / 2; d < total; d += CADA_LUZ) {
      const q = junto(l, d, 0)
      if (!q) continue
      // La calzada de enfrente: a la izquierda, en sentido contrario y con camellón en medio.
      const izquierda: Punto = [-q.t[1], q.t[0]]
      const enfrente = enCalles
        .cerca(q.p, q.p, 35)
        .filter((t) => punto(unidad(resta(t.b, t.a)), q.t) < -0.8)
        .map((t) => ({ t, m: distanciaATramo(q.p, t) }))
        .filter(
          ({ t, m }) =>
            m > 9 && m < 35 && punto(unidad(resta(masCercano(q.p, t), q.p)), izquierda) > 0.8,
        )
        .sort((a, b) => a.m - b.m)[0]
      if (!enfrente) continue
      const medio = mas(q.p, izquierda, enfrente.m / 2)
      if (camellon.some((c) => largo(resta(c, medio)) < 20)) continue
      camellon.push(medio)
      amuebla(medio, () => luminariaDoble(medio, izquierda))
      // Hilera de matas a cada lado de la luminaria.
      HILERA.forEach((a, k) => {
        planta(mas(mas(medio, q.t, a + 6), izquierda, k % 2 ? 0.8 : -0.8))
        planta(mas(mas(medio, q.t, a - 9), izquierda, k % 2 ? -0.8 : 0.8))
      })
    }
  }
  // En los andadores de parque, una banca con su bote cada tanto.
  for (const l of peatonales) {
    for (let d = 40; d < longitud(l); d += 120) {
      const q = junto(l, d, 1.9)
      const otro = junto(l, d + 2, 1.9)
      if (!q || !entrada.enParque?.(aGrados(q.p))) continue
      if (amuebla(q.p, () => banca(q.p, q.t)) && otro) amuebla(otro.p, () => bote(otro.p, otro.t))
    }
  }
  // Las matas de las banquetas, al final para no caer sobre un mueble.
  for (const { l, signo } of lados) {
    for (let d = CADA_GRUPO; d < longitud(l); d += CADA_GRUPO)
      HILERA.forEach((a, k) => {
        const q = junto(l, d + a, signo * (k % 2 ? 10.5 : 9.3))
        if (q) planta(q.p)
      })
  }

  return {
    aceras: [...aceras, ...uniones].map((c) => c.map(aGrados)),
    andadores: recortados.map((r) => r.grados.filter((_, i) => !pildora(r.metros[i] as Punto[]))),
    cebras: conSalida.flatMap(({ p, tramo }) =>
      cebra(
        p,
        tramo,
        (calles[tramo.calle] as Calle).clase === 'street' ? RAYAS_DE_BARRIO : RAYAS_DE_AVENIDA,
      ),
    ),
    matas: matas.map(aGrados),
    muebles,
    estorba: (p) => {
      const q = aMetros(p)
      return juntoAAcera(q, 1.3) || amueblado(q, 3.5)
    },
  }
}

// ── Puntas de andador: ni hueco ni encime. ──

/** Media anchura del andador pintado (2,8 m, con punta redonda). */
const MEDIO = 1.4
/** Lo que la punta se mete bajo un piso, para que el ancho completo llegue a su orilla aun en diagonal. */
const BAJO = 1.5
/** Hasta dónde se busca algo delante, desde la punta, y de lado si delante no hay nada. */
const A_TAPA = 5
const A_VIA = 7
const DE_LADO = 3
/** Cola que, pasado el eje de una calle y sin llegar a nada, se recorta. */
const ASOMA = 5

export interface Delante {
  /** Pisos duros y edificios, cada uno con sus anillos: se pintan encima del andador. */
  tapas: readonly (readonly Punto[])[][]
  /** Ejes de las calles, que se pintan encima del andador. */
  calles: readonly (readonly Punto[])[]
  /** Muros, cercos, mallas y muebles: la punta llega hasta ellos y no los cruza. */
  topes: readonly (readonly Punto[])[]
}

/** A cuántos metros desde `p`, en el sentido `u`, se corta el tramo. */
const alFrente = (p: Punto, u: Punto, { a, b }: Tramo): number | undefined => {
  const s = resta(b, a)
  const d = cruz(u, s)
  if (Math.abs(d) < 1e-9) return undefined
  const [t, k] = [cruz(resta(a, p), s) / d, cruz(resta(a, p), u) / d]
  return t >= 0 && k >= 0 && k <= 1 ? t : undefined
}

function pasada(lineas: readonly Punto[][], delante: Delante): Punto[][] {
  const tapas = delante.tapas.map((anillos) => anillos.map((a) => a.map(aMetros)))
  const bordes = rejilla<Tramo>(40)
  tapas.forEach((anillos, i) => {
    for (const a of anillos)
      a.slice(1).forEach((b, k) => {
        bordes.pon({ a: a[k] as Punto, b, calle: i }, a[k] as Punto, b)
      })
  })
  const ejes = rejilla<Tramo & { de: readonly Punto[] }>(40)
  const topes = rejilla<Tramo>(40)
  const calzadas = rejilla<Tramo>(40)
  for (const de of [...delante.calles, ...lineas]) {
    const l = de.map(aMetros)
    l.slice(1).forEach((b, k) => {
      ejes.pon({ a: l[k] as Punto, b, calle: -1, de }, l[k] as Punto, b)
    })
  }
  for (const de of delante.calles) {
    const l = de.map(aMetros)
    l.slice(1).forEach((b, k) => {
      calzadas.pon({ a: l[k] as Punto, b, calle: -1 }, l[k] as Punto, b)
    })
  }
  for (const anillo of delante.topes) {
    const a = anillo.map(aMetros)
    a.forEach((b, k) => {
      const antes = a.at(k - 1) as Punto
      topes.pon({ a: antes, b, calle: -1 }, antes, b)
    })
  }
  const dentroDe = (i: number, [x, y]: Punto): boolean =>
    (tapas[i] as Punto[][]).filter((a) => puntoEnPoligono(x, y, a)).length % 2 === 1

  /** El punto que se le suma a la punta `p`, que viene desde `antes`. */
  const alarga = (p: Punto, antes: Punto, propia: readonly Punto[]): Punto | undefined => {
    const u = unidad(resta(p, antes))
    const cerca = bordes.cerca(p, p, A_VIA)
    const vias = ejes.cerca(p, p, A_VIA).filter((t) => t.de !== propia)
    const vallas = topes.cerca(p, p, A_VIA)
    if (cerca.some((t) => dentroDe(t.calle, p))) return undefined
    if (vias.some((t) => distanciaATramo(p, t) < 0.3)) return undefined
    const golpes = (tramos: readonly Tramo[], max: number) =>
      tramos
        .map((t) => ({ t: alFrente(p, u, t), tramo: t }))
        .filter((g): g is { t: number; tramo: Tramo } => g.t !== undefined && g.t <= max)
        .sort((a, b) => a.t - b.t)
    const enPiso = golpes(cerca, A_VIA + 5)
    const piso = enPiso.find((g) => g.t <= A_TAPA)
    const via = golpes(vias, A_VIA)[0]
    const tope = golpes(vallas, A_VIA)[0]?.t
    const llega = Math.min(piso?.t ?? Number.POSITIVE_INFINITY, via?.t ?? Number.POSITIVE_INFINITY)
    if (Number.isFinite(llega)) {
      if (tope !== undefined && tope < llega)
        return tope > MEDIO ? mas(p, u, tope - MEDIO) : undefined
      if (!piso || piso.t > llega) return mas(p, u, llega)
      // Sin salirse por el otro lado de una pieza angosta.
      const sale = enPiso.find((g) => g.tramo.calle === piso.tramo.calle && g.t > piso.t + 0.01)?.t
      return mas(p, u, Math.min(piso.t + BAJO, sale === undefined ? Infinity : (piso.t + sale) / 2))
    }
    // Delante no hay nada: lo más cercano de lado, sin doblar en ángulo recto ni saltar un cerco.
    const lado = [
      ...cerca.map((t) => ({ t, piso: true })),
      ...vias.map((t) => ({ t, piso: false })),
    ]
      .map((o) => ({ ...o, q: masCercano(p, o.t) }))
      .map((o) => ({ ...o, d: largo(resta(o.q, p)) }))
      .filter((o) => o.d > 0.05 && o.d <= DE_LADO && punto(unidad(resta(o.q, p)), u) >= 0.7)
      .sort((a, b) => a.d - b.d)[0]
    if (!lado) return undefined
    const v = unidad(resta(lado.q, p))
    if (golpes2(p, v, vallas, lado.d)) return undefined
    if (!lado.piso) return lado.q
    const hondo = mas(lado.q, v, BAJO)
    return dentroDe(lado.t.calle, hondo) ? hondo : lado.q
  }
  const golpes2 = (p: Punto, v: Punto, tramos: readonly Tramo[], max: number): boolean =>
    tramos.some((t) => (alFrente(p, v, t) ?? Infinity) <= max)

  /** La línea sin la cola que asoma al otro lado de una calle: empieza en el eje. */
  const sinCola = (l: readonly Punto[], propia: readonly Punto[]): Punto[] | undefined => {
    const punta = l[0] as Punto
    let andado = 0
    for (let i = 1; i < l.length && andado < ASOMA; i++) {
      const [p, q] = [l[i - 1] as Punto, l[i] as Punto]
      const paso = largo(resta(q, p))
      const u = unidad(resta(q, p))
      const eje = calzadas
        .cerca(p, q)
        .map((t) => alFrente(p, u, t))
        .filter((t): t is number => t !== undefined && t <= paso + 1e-6)
        .sort((a, b) => a - b)[0]
      if (eje !== undefined) {
        const cola = andado + eje
        const llega =
          ejes
            .cerca(punta, punta, 1)
            .some(
              (t) =>
                t.de !== propia &&
                !delante.calles.includes(t.de) &&
                distanciaATramo(punta, t) < 0.5,
            ) || bordes.cerca(punta, punta, 1).some((t) => dentroDe(t.calle, punta))
        if (cola < 0.05 || cola > ASOMA || llega) return undefined
        return [mas(p, u, eje), ...l.slice(i)]
      }
      andado += paso
    }
    return undefined
  }

  return lineas.map((linea) => {
    let l = linea.map(aMetros)
    let grados = linea
    const [a, z] = [l[0], l.at(-1)]
    if (!a || !z || l.length < 2 || largo(resta(a, z)) < 0.5) return linea
    const corteInicio = sinCola(l, linea)
    if (corteInicio) {
      l = corteInicio
      grados = l.map(aGrados)
    }
    const corteFin = sinCola([...l].reverse(), linea)
    if (corteFin) {
      l = corteFin.reverse()
      grados = l.map(aGrados)
    }
    // El sentido de cada punta se toma un metro atrás, que el último tramo puede ser diminuto.
    const atras = (puntos: readonly Punto[], e: Punto): Punto =>
      puntos.find((q) => largo(resta(q, e)) >= 1) ?? (puntos.at(-1) as Punto)
    const [primero, ultimo] = [l[0] as Punto, l.at(-1) as Punto]
    const inicio = corteInicio ? undefined : alarga(primero, atras(l, primero), linea)
    const fin = corteFin ? undefined : alarga(ultimo, atras([...l].reverse(), ultimo), linea)
    if (!inicio && !fin) return grados
    return [...(inicio ? [aGrados(inicio)] : []), ...grados, ...(fin ? [aGrados(fin)] : [])]
  })
}

/**
 * Deja la punta de cada andador borde con borde (del propietario): la que se queda corta se alarga hasta lo que tiene
 * delante (bajo un piso o un edificio se mete un poco, que lo tapa; a otra vía llega a su eje) y la que asoma al otro
 * lado de una calle se corta en su eje. La línea que no cambia es la misma. Van dos
 * pasadas, porque al alargar una punta hasta la calle la otra puede quedar en un cabo que no llega a nada.
 */
export const arrima = (lineas: readonly Punto[][], delante: Delante): Punto[][] =>
  pasada(pasada(lineas, delante), delante)

/** Si un punto cae bajo la banda pintada de alguno de estos tramos. */
export function bajoElAndador(lineas: readonly Punto[][]): (p: Punto) => boolean {
  const tramos = rejilla<Tramo>(20)
  for (const de of lineas) {
    const l = de.map(aMetros)
    l.slice(1).forEach((b, k) => {
      tramos.pon({ a: l[k] as Punto, b, calle: -1 }, l[k] as Punto, b)
    })
  }
  return (p) => {
    const q = aMetros(p)
    return tramos.cerca(q, q, MEDIO).some((t) => distanciaATramo(q, t) < MEDIO)
  }
}
