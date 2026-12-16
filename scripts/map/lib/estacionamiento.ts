/**
 * Trazado de un estacionamiento de forma libre a partir de su perímetro (volumenes-propios.json, `canchas` con
 * `superficie: "estacionamiento"` y `rumbo`; también los de los conjuntos). Es un generador, no un dibujo a mano:
 * prueba giros, tipos de cajón (90, 60 y 45 grados), el corrimiento de las hileras y dónde va el pasillo que cruza,
 * arma los módulos de arriba abajo (dos hileras con su pasillo, o una sola cuando no cabe más) y se queda con el
 * trazo que más cajones da, así que llena el terreno hasta donde cabe un cajón entero. Alrededor de los cajones
 * deja lo que lleva un estacionamiento de verdad: una isla con su mata cada diez cajones, una mediana arbolada entre
 * módulos y un pasillo que cruza y junta los pasillos de todos los módulos.
 *
 * Además del perímetro admite dos datos: `huecos` (obstáculos dentro del lote, como una torre o una caseta, que los
 * cajones esquivan) y `accesos` (puntos del perímetro por donde entran y salen los autos). De cada acceso sale una
 * calle de doble sentido, perpendicular a las hileras, que cruza todo el lote y junta los pasillos: las calles de
 * OpenStreetMap no se usan, el generador traza las suyas.
 *
 * Funciones puras, sin azar: el mismo perímetro da siempre el mismo trazo. Corre al preparar el mapa (Node), nunca
 * en el navegador.
 */
import type { Position } from 'geojson'
import { roundPositions } from './geo.ts'

const METROS_POR_GRADO = 111_320

type Punto = [number, number]

const ANCHO = 2.6
const LARGO = 5
const MIN_CAJONES = 3
/** Ancho de la calle de doble sentido que sale de cada acceso. */
const CALLE = 6.5
/** Un cajón de cada once es una isla con su mata: las hileras no pasan de diez cajones seguidos. */
const CADA = 11
/** Mediana arbolada de 2 m entre dos módulos de dos hileras, con un árbol cada 11 m. */
const MEDIANA = 2
const PASO_ARBOLES = 11
/** Pasillo que cruza (en el sentido de las hileras) para juntar los pasillos de varios módulos. */
const CRUCE = 6.2
/** El perímetro se respeta a 30 cm: ahí corre el bordillo. */
const HOLGURA = 0.3

/** Un tipo de cajón: ángulo con el pasillo, fondo y paso medidos en los ejes del lote, y el pasillo que pide. */
interface Tipo {
  grados: number
  /** Profundidad de una hilera (perpendicular al pasillo). */
  prof: number
  /** Ancho de un cajón medido a lo largo del pasillo. */
  paso: number
  /** Cuánto se corre el fondo del cajón respecto al borde del pasillo (cajones en ángulo). */
  desvio: number
  pasillo: number
}

const tipo = (grados: number, pasillo: number): Tipo => {
  const r = (grados * Math.PI) / 180
  const recto = grados === 90
  return {
    grados,
    prof: recto ? LARGO : LARGO * Math.sin(r) + ANCHO * Math.cos(r),
    paso: recto ? ANCHO : ANCHO / Math.sin(r),
    desvio: recto ? 0 : (LARGO * Math.sin(r) + ANCHO * Math.cos(r)) / Math.tan(r),
    pasillo,
  }
}
const TIPOS = [tipo(90, 6), tipo(60, 4.2), tipo(45, 3.6)]
/** Cajón en cordón (paralelo a la orilla): 2,4 m de fondo y 6 m a lo largo. Rellena la franja que sobra tras un pasillo. */
const CORDON: Tipo = { grados: 0, prof: 2.4, paso: 6, desvio: 0, pasillo: 0 }

/** Distancia de un punto a un segmento, en metros. */
const alSegmento = (p: Punto, a: Punto, b: Punto): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

interface Plano {
  /** Dónde cabe un punto: dentro del lote y a `HOLGURA` del borde. */
  cabe: (p: Punto) => boolean
  u0: number
  u1: number
  v0: number
  v1: number
  /** De metros (u, v) a [lng, lat]. */
  aLngLat: (p: Punto) => Position
  /** De [lng, lat] a metros (u, v). */
  aPlano: (p: Position) => Punto
  /** Calles de acceso: intervalos de u por los que no pasa ningún cajón. */
  calles: [number, number][]
}

interface Datos {
  huecos: Position[][]
  accesos: Position[]
}

/** El lote en metros, girado para que las hileras corran a lo largo de u. */
function planoDe(anillo: Position[], rumbo: number, datos: Datos): Plano {
  const lat0 = anillo.reduce((s, p) => s + (p[1] ?? 0), 0) / anillo.length
  const lng0 = anillo.reduce((s, p) => s + (p[0] ?? 0), 0) / anillo.length
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const [c, s] = [Math.cos((rumbo * Math.PI) / 180), Math.sin((rumbo * Math.PI) / 180)]
  const aPlano = (p: Position): Punto => {
    const [x, y] = [((p[0] ?? 0) - lng0) * porLng, ((p[1] ?? 0) - lat0) * METROS_POR_GRADO]
    return [x * c + y * s, -x * s + y * c]
  }
  const poly = anillo.map(aPlano)
  const huecos = datos.huecos.map((h) => h.map(aPlano))
  const dentroDe = (rg: Punto[], p: Punto): boolean => {
    let d = false
    for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
      const [a, b] = [rg[i] as Punto, rg[j] as Punto]
      if (
        a[1] > p[1] !== b[1] > p[1] &&
        p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
      )
        d = !d
    }
    return d
  }
  const aLaOrilla = (rg: Punto[], p: Punto): boolean => {
    for (let i = 0; i < rg.length - 1; i++) {
      if (alSegmento(p, rg[i] as Punto, rg[i + 1] as Punto) < HOLGURA) return true
    }
    return false
  }
  const cabe = (p: Punto): boolean => {
    if (!dentroDe(poly, p) || aLaOrilla(poly, p)) return false
    return !huecos.some((h) => dentroDe(h, p) || aLaOrilla(h, p))
  }
  const calles = datos.accesos.map((a): [number, number] => {
    const u = aPlano(a)[0]
    return [u - CALLE / 2, u + CALLE / 2]
  })
  const us = poly.map((p) => p[0])
  const vs = poly.map((p) => p[1])
  return {
    cabe,
    u0: Math.min(...us),
    u1: Math.max(...us),
    v0: Math.min(...vs),
    v1: Math.max(...vs),
    aLngLat: ([u, v]) => [
      lng0 + (u * c - v * s) / porLng,
      lat0 + (u * s + v * c) / METROS_POR_GRADO,
    ],
    aPlano,
    calles,
  }
}

/** Una corrida de cajones seguidos de una hilera: de la casilla k0 a la k1, incluida. */
interface Corrida {
  k0: number
  k1: number
}

/** Un módulo: una hilera con su pasillo, o dos hileras que comparten el pasillo. */
interface Modulo {
  base: number
  doble: boolean
  abajo: Corrida[]
  arriba: Corrida[]
  /** Cajones en cordón tras el pasillo, en la franja que sobra al final (solo en módulos de una hilera). */
  cordon: Corrida[]
}

interface Trazo {
  tipo: Tipo
  rumbo: number
  /** Dónde corre el pasillo que cruza, si lo lleva: 0 al principio de u, 1 al final. */
  cruce: 0 | 1 | undefined
  desfase: number
  modulos: Modulo[]
  cajones: number
}

/** Casillas de una hilera: la k va de `u(k)` a `u(k) + paso` a lo largo del pasillo. */
const origenU = (plano: Plano, t: Tipo, desfase: number): number =>
  plano.u0 - t.desvio - t.paso + desfase

/** ¿Es la casilla k una isla? Cuenta desde el borde del lote, así que cae a la par en todas las hileras. */
const esIsla = (k: number): boolean => k % CADA === CADA - 1

/** Cajones de una corrida (sin sus islas). */
const cajonesDe = (c: Corrida): number => {
  let n = 0
  for (let k = c.k0; k <= c.k1; k++) if (!esIsla(k) || k === c.k0 || k === c.k1) n++
  return n
}

function trazar(
  plano: Plano,
  t: Tipo,
  rumbo: number,
  fase: number,
  desfase: number,
  cruce: 0 | 1 | undefined,
): Trazo {
  const u00 = origenU(plano, t, desfase)
  const vedados: [number, number][] = [...plano.calles]
  if (cruce === 0) vedados.push([plano.u0 - 1, plano.u0 + CRUCE])
  if (cruce === 1) vedados.push([plano.u1 - CRUCE, plano.u1 + 1])

  /** Corridas de una hilera cuyo borde del pasillo está en `va` y su fondo en `vb`. */
  const hilera = (
    t: Tipo,
    u00: number,
    va: number,
    vb: number,
    vPasillo: number,
    minimo = MIN_CAJONES,
  ): Corrida[] => {
    const casillas = Math.ceil((plano.u1 - u00) / t.paso) + 1
    const corridas: Corrida[] = []
    let actual: Corrida | undefined
    const cierra = () => {
      if (actual && actual.k1 - actual.k0 + 1 >= minimo) corridas.push(actual)
      actual = undefined
    }
    for (let k = 0; k < casillas; k++) {
      const u = u00 + k * t.paso
      const ocupado: [number, number] = [u, u + t.paso + t.desvio]
      const choca = vedados.some((v) => ocupado[1] > v[0] && ocupado[0] < v[1])
      const cabeTodo =
        !choca &&
        plano.cabe([u, va]) &&
        plano.cabe([u + t.paso, va]) &&
        plano.cabe([u + t.desvio, vb]) &&
        plano.cabe([u + t.paso + t.desvio, vb]) &&
        plano.cabe([u + (t.paso + t.desvio) / 2, (va + vb) / 2]) &&
        plano.cabe([u + t.paso / 2, vPasillo])
      if (cabeTodo) {
        if (actual) actual.k1 = k
        else actual = { k0: k, k1: k }
      } else cierra()
    }
    cierra()
    return corridas
  }

  const modulos: Modulo[] = []
  let base = plano.v0 + fase
  while (base + t.prof <= plano.v1) {
    const vPasillo = base + t.prof + t.pasillo / 2
    const abajo = hilera(t, u00, base + t.prof, base, vPasillo)
    const arriba = hilera(
      t,
      u00,
      base + t.prof + t.pasillo,
      base + 2 * t.prof + t.pasillo,
      vPasillo,
    )
    const nAbajo = abajo.reduce((s, c) => s + cajonesDe(c), 0)
    const nArriba = arriba.reduce((s, c) => s + cajonesDe(c), 0)
    const profDoble = 2 * t.prof + t.pasillo
    const profSimple = t.prof + t.pasillo
    const doble = (nAbajo + nArriba) / profDoble >= (nAbajo / profSimple) * 0.98
    const n = doble ? nAbajo + nArriba : nAbajo
    if (n < MIN_CAJONES) {
      base += 1.5
      continue
    }
    modulos.push({ base, doble, abajo, arriba: doble ? arriba : [], cordon: [] })
    base += doble ? profDoble + MEDIANA : profSimple
  }
  // Si el último módulo es de una hilera y sobra una franja tras su pasillo, una hilera de cajones en cordón la llena.
  const ultimo = modulos[modulos.length - 1]
  if (ultimo && !ultimo.doble) {
    const va = ultimo.base + t.prof + t.pasillo
    ultimo.cordon = hilera(
      CORDON,
      origenU(plano, CORDON, 0),
      va,
      va + CORDON.prof,
      va - t.pasillo / 2,
      3,
    )
  }
  const cajones = modulos.reduce(
    (s, m) =>
      s +
      [...m.abajo, ...m.arriba].reduce((n, c) => n + cajonesDe(c), 0) +
      m.cordon.reduce((n, c) => n + (c.k1 - c.k0 + 1), 0),
    0,
  )
  return { tipo: t, rumbo, cruce, desfase, modulos, cajones }
}

const mejor = (a: Trazo | undefined, b: Trazo): Trazo => {
  const peso = (x: Trazo) => x.cajones * (x.tipo.grados === 90 ? 1.03 : 1)
  return a === undefined || peso(b) > peso(a) ? b : a
}

/** Giros que vale la pena probar: los lados largos del lote y sus perpendiculares, más el que se dé de pista. */
function rumbosDe(anillo: Position[], pista: number | undefined): number[] {
  const lat0 = anillo.reduce((s, p) => s + (p[1] ?? 0), 0) / anillo.length
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const lados: { rumbo: number; largo: number }[] = []
  for (let i = 0; i < anillo.length - 1; i++) {
    const [p, q] = [anillo[i] as Position, anillo[i + 1] as Position]
    const [dx, dy] = [
      ((q[0] ?? 0) - (p[0] ?? 0)) * porLng,
      ((q[1] ?? 0) - (p[1] ?? 0)) * METROS_POR_GRADO,
    ]
    const largo = Math.hypot(dx, dy)
    if (largo >= 8) lados.push({ rumbo: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, largo })
  }
  lados.sort((a, b) => b.largo - a.largo)
  const base = [...lados.slice(0, 6).map((l) => l.rumbo), ...(pista === undefined ? [] : [pista])]
  const salida: number[] = []
  for (const r of base) {
    for (const giro of [0, 90, 180, 270]) {
      const g = (r + giro) % 360
      if (!salida.some((s) => Math.abs(s - g) < 2 || Math.abs(Math.abs(s - g) - 360) < 2))
        salida.push(g)
    }
  }
  return salida
}

/**
 * Con accesos, las hileras corren a lo largo del lado del lote donde está el primero: así las calles que salen de los
 * accesos (perpendiculares a las hileras) entran derecho al lote. Son dos giros (uno por cada sentido de las hileras).
 */
function rumbosDeAcceso(anillo: Position[], accesos: Position[]): number[] | undefined {
  const primero = accesos[0]
  if (!primero) return undefined
  const plano = planoDe(anillo, 0, { huecos: [], accesos: [] })
  const p = plano.aPlano(primero)
  const poly = anillo.map(plano.aPlano)
  let mejorLado: { d: number; dx: number; dy: number } | undefined
  for (let i = 0; i < poly.length - 1; i++) {
    const [a, b] = [poly[i] as Punto, poly[i + 1] as Punto]
    const d = alSegmento(p, a, b)
    if (!mejorLado || d < mejorLado.d) mejorLado = { d, dx: b[0] - a[0], dy: b[1] - a[1] }
  }
  if (!mejorLado) return undefined
  const giro = (Math.atan2(mejorLado.dy, mejorLado.dx) * 180) / Math.PI
  return [(giro + 360) % 360, (giro + 180 + 360) % 360]
}

/** Datos opcionales de un lote: obstáculos dentro de él y puntos del perímetro por donde entran y salen los autos. */
export interface OpcionesDeEstacionamiento {
  /** Anillos [lng, lat] (cerrados) de lo que los cajones esquivan: una torre, una caseta. */
  huecos?: Position[][]
  /** Puntos [lng, lat] del perímetro; de cada uno sale una calle de doble sentido hacia dentro. */
  accesos?: Position[]
  /** Con accesos, las hileras corren hacia donde mira el lado más cercano al primero; con esto corren exactamente hacia el giro dado. */
  rumboFijo?: boolean
}

export interface Estacionamiento {
  /** Líneas [lng, lat]: la división de cada cajón, las rayas de fondo y de frente de cada tramo y el eje de cada calle. */
  lineas: Position[][]
  /** Islas y medianas como anillos cerrados [lng, lat]. */
  islas: Position[][]
  arboles: Position[]
  arbustos: Position[]
  /** Giro elegido (grados desde el este, 0 a 360) y ángulo de los cajones. */
  rumbo: number
  grados: number
  cajones: number
}

const memo = new Map<string, Estacionamiento>()

/** El trazo de un estacionamiento a partir de su perímetro (anillo cerrado [lng, lat]); `pista` es un giro probable. */
/** El mejor trazo de un tramo del lote (entre dos calles de acceso, o de punta a punta): tipo, fase y corrimiento. */
function mejorTrazoDe(plano: Plano, rumbo: number, conCalles: boolean): Trazo | undefined {
  let elegido: Trazo | undefined
  for (const t of TIPOS) {
    // Los cajones rectos son simétricos: sus giros de 180 grados repiten el trazo.
    if (t.grados === 90 && rumbo >= 180) continue
    const periodo = 2 * t.prof + t.pasillo + MEDIANA
    for (let fase = HOLGURA; fase < periodo; fase += 0.5) {
      for (const desfase of [0, t.paso / 2]) {
        const sin = trazar(plano, t, rumbo, fase, desfase, undefined)
        // Con más de un módulo hace falta un pasillo que cruce (o una calle de acceso al lado).
        const candidatos =
          sin.modulos.length < 2 || conCalles
            ? [sin]
            : [trazar(plano, t, rumbo, fase, desfase, 0), trazar(plano, t, rumbo, fase, desfase, 1)]
        for (const c of candidatos) elegido = mejor(elegido, c)
      }
    }
  }
  return elegido && elegido.cajones > 0 ? elegido : undefined
}

/** El lote partido en tramos por sus calles de acceso: cada tramo recibe su propio trazo (tipo de cajón y fase). */
function tramosDe(plano: Plano): Plano[] {
  const calles = [...plano.calles].sort((a, b) => a[0] - b[0])
  const cortes: [number, number][] = []
  let desde = plano.u0
  for (const [a, b] of calles) {
    cortes.push([desde, a])
    desde = b
  }
  cortes.push([desde, plano.u1])
  return cortes
    .filter(([a, b]) => b - a > 2)
    .map(([a, b]) => ({
      ...plano,
      u0: a,
      u1: b,
      calles: [],
      cabe: (p: Punto) => p[0] >= a && p[0] <= b && plano.cabe(p),
    }))
}

/** El trazo de un estacionamiento a partir de su perímetro (anillo cerrado [lng, lat]); `pista` es un giro probable. */
export function trazarEstacionamiento(
  anillo: Position[],
  pista?: number,
  opciones: OpcionesDeEstacionamiento = {},
): Estacionamiento {
  const datos: Datos = { huecos: opciones.huecos ?? [], accesos: opciones.accesos ?? [] }
  const clave = JSON.stringify([anillo, pista, datos, opciones.rumboFijo === true])
  const guardado = memo.get(clave)
  if (guardado) return guardado

  let elegido:
    | { plano: Plano; rumbo: number; tramos: { plano: Plano; trazo: Trazo }[]; n: number }
    | undefined
  const rumbos =
    opciones.rumboFijo && pista !== undefined
      ? [(pista + 360) % 360, (pista + 180 + 360) % 360]
      : (rumbosDeAcceso(anillo, datos.accesos) ?? rumbosDe(anillo, pista))
  for (const rumbo of rumbos) {
    const plano = planoDe(anillo, rumbo, datos)
    const tramos: { plano: Plano; trazo: Trazo }[] = []
    let n = 0
    for (const tramo of tramosDe(plano)) {
      const trazo = mejorTrazoDe(tramo, rumbo, plano.calles.length > 0)
      if (!trazo) continue
      tramos.push({ plano: tramo, trazo })
      n += trazo.cajones
    }
    if (!elegido || n > elegido.n) elegido = { plano, rumbo, tramos, n }
  }
  if (!elegido || elegido.n === 0) {
    const vacio: Estacionamiento = {
      lineas: [],
      islas: [],
      arboles: [],
      arbustos: [],
      rumbo: pista ?? 0,
      grados: 90,
      cajones: 0,
    }
    memo.set(clave, vacio)
    return vacio
  }

  const { plano } = elegido
  const lineas: Punto[][] = []
  const islas: Punto[][] = []
  const arboles: Punto[] = []
  const arbustos: Punto[] = []

  for (const { plano: tramo, trazo } of elegido.tramos) {
    const t = trazo.tipo
    const u00 = origenU(tramo, t, trazo.desfase)
    const u = (k: number) => u00 + k * t.paso

    /** Una hilera: divisiones, rayas por tramo e islas. */
    const dibujar = (corridas: Corrida[], va: number, vb: number) => {
      for (const c of corridas) {
        for (let k = c.k0; k <= c.k1 + 1; k++) {
          lineas.push([
            [u(k), va],
            [u(k) + t.desvio, vb],
          ])
        }
        let desde: number | undefined
        const corta = (k: number) => {
          if (desde === undefined) return
          lineas.push([
            [u(desde), va],
            [u(k), va],
          ])
          lineas.push([
            [u(desde) + t.desvio, vb],
            [u(k) + t.desvio, vb],
          ])
          desde = undefined
        }
        for (let k = c.k0; k <= c.k1; k++) {
          const isla = esIsla(k) && k !== c.k0 && k !== c.k1
          if (isla) {
            corta(k)
            islas.push([
              [u(k), va],
              [u(k + 1), va],
              [u(k + 1) + t.desvio, vb],
              [u(k) + t.desvio, vb],
              [u(k), va],
            ])
            arbustos.push([u(k) + (t.paso + t.desvio) / 2, (va + vb) / 2])
          } else if (desde === undefined) desde = k
        }
        corta(c.k1 + 1)
      }
    }

    const uCordon = (k: number) => origenU(tramo, CORDON, 0) + k * CORDON.paso
    for (const [i, m] of trazo.modulos.entries()) {
      for (const c of m.cordon) {
        const va = m.base + t.prof + t.pasillo
        const vb = va + CORDON.prof
        for (let k = c.k0; k <= c.k1 + 1; k++)
          lineas.push([
            [uCordon(k), va],
            [uCordon(k), vb],
          ])
        for (const v of [va, vb])
          lineas.push([
            [uCordon(c.k0), v],
            [uCordon(c.k1 + 1), v],
          ])
      }
      dibujar(m.abajo, m.base + t.prof, m.base)
      if (m.doble) {
        const va = m.base + t.prof + t.pasillo
        const vb = m.base + 2 * t.prof + t.pasillo
        dibujar(m.arriba, va, vb)
        // Mediana arbolada entre este módulo y el siguiente, solo donde cabe entera y las dos hileras están.
        const siguiente = trazo.modulos[i + 1]
        if (siguiente && Math.abs(siguiente.base - (vb + MEDIANA)) < 1e-6) {
          for (const c of m.arriba) {
            const [a, b] = [u(c.k0) + t.desvio, u(c.k1 + 1) + t.desvio]
            const [v0, v1] = [vb + 0.1, vb + MEDIANA - 0.1]
            if ([a, (a + b) / 2, b].every((x) => tramo.cabe([x, v0]) && tramo.cabe([x, v1]))) {
              islas.push([
                [a, v0],
                [b, v0],
                [b, v1],
                [a, v1],
                [a, v0],
              ])
              for (let x = a + 3; x < b - 2; x += PASO_ARBOLES) arboles.push([x, (v0 + v1) / 2])
            }
          }
        }
      }
    }
  }

  // El eje de cada calle de acceso, por donde cabe (se corta en lo que el lote no tiene).
  for (const [a, b] of plano.calles) {
    const x = (a + b) / 2
    let desde: number | undefined
    for (let v = plano.v0; v <= plano.v1 + 0.5; v += 0.5) {
      const hay = v <= plano.v1 && plano.cabe([x, v])
      if (hay && desde === undefined) desde = v
      if (!hay && desde !== undefined) {
        if (v - 0.5 - desde > 2)
          lineas.push([
            [x, desde],
            [x, v - 0.5],
          ])
        desde = undefined
      }
    }
  }

  const principal = elegido.tramos.reduce((a, b) => (b.trazo.cajones > a.trazo.cajones ? b : a))
  const resultado: Estacionamiento = {
    lineas: lineas.map((l) => roundPositions(l.map(plano.aLngLat))),
    islas: islas.map((i) => roundPositions(i.map(plano.aLngLat))),
    arboles: arboles.map(plano.aLngLat),
    arbustos: arbustos.map(plano.aLngLat),
    rumbo: Math.round(elegido.rumbo * 10) / 10,
    grados: principal.trazo.tipo.grados,
    cajones: elegido.n,
  }
  memo.set(clave, resultado)
  return resultado
}
