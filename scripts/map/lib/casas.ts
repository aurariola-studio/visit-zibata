/**
 * Disposición de un fraccionamiento de casas modelo.
 *
 * Las huellas de datos abiertos salen de un modelo de aprendizaje automático: unen varias casas y vienen movidas
 * y giradas, así que no sirven de plano. Aquí la disposición se genera: una calle principal recta, laterales
 * perpendiculares y paralelas entre sí, y a cada lado de cada calle una hilera de casas de frente a ella. Dos
 * hileras de laterales vecinas van de espaldas y se tocan: la separación entre laterales es el doble del fondo
 * de una casa más dos retiros. Es una disposición plausible, no el plano real de lotes.
 *
 * Unidades en metros locales (este, norte). Funciones puras: las usan `build-map.ts` y `build-mallas.ts`.
 */
export type Punto = [number, number]

export interface Casa {
  /** Centro del borde delantero del módulo. */
  x: number
  y: number
  /** Giro que lleva el frente del modelo (su -y) a la dirección de la calle, en radianes. */
  giro: number
  modelo: number
  espejo: boolean
  /** Metros que se adelantan los cajones del modelo para llegar a su calle (hasta 31,75). */
  cajones?: number
  /** Escala a lo hondo, ya sin unidades (el modelo mide 10 m de fondo). */
  fondo: number
  /** Frente de la casa, en metros. */
  ancho: number
}

export interface OpcionesFraccionamiento {
  /** Frente de cada casa; el fondo es 1,5 veces esto, para que tres casas llenen el frente de dos fondos. */
  modulo: number
  /** Del eje de la calle al frente de la casa (media calle más el jardín). */
  retiro: number
  /** Una hilera de menos casas seguidas que esto se descarta. */
  minimoHilera: number
  /** Paso, en metros, con el que se prueba dónde caen las laterales; gana la fase con más casas. */
  pasoFase: number
  /** Cuántos modelos hay entre los que elegir. */
  modelos: number
}

export const OPCIONES_POR_OMISION: Omit<OpcionesFraccionamiento, 'modelos'> = {
  modulo: 7.5,
  retiro: 7.5,
  minimoHilera: 3,
  pasoFase: 0.75,
}

export interface Fraccionamiento {
  /** Calles nuevas: la principal desde su cruce con la entrada, y cada lateral hasta el borde del contorno. */
  calles: Punto[][]
  casas: Casa[]
  /** Rectángulo de cada casa (cuatro esquinas), en el mismo orden que `casas`. */
  lotes: Punto[][]
  fondo: number
  /** Giro de la principal respecto al norte, en radianes. */
  angulo: number
}

/** Punto dentro de un polígono (trazado de rayos); el borde no se garantiza. */
export function puntoEnPoligono(x: number, y: number, anillo: readonly Punto[]): boolean {
  let dentro = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i] as Punto
    const [xj, yj] = anillo[j] as Punto
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}

/** Hash entero estable de dos enteros, para elegir modelo sin azar. */
export function hash2(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)
  h ^= h >>> 13
  h = Math.imul(h, 0x27d4eb2f)
  return (h ^ (h >>> 15)) >>> 0
}

interface Lote {
  k: number
  esquinas: Punto[]
  /** Centro del frente y dirección unitaria hacia la calle. */
  frente: Punto
  fx: number
  fy: number
}

interface Hilera {
  lotes: Lote[]
  /** Si es la hilera de una lateral, la posición q de esa lateral. */
  lateral?: number
}

/** Las ocho muestras de un lote (esquinas y mitades de lado) caen todas dentro del contorno. */
function cabe(esquinas: readonly Punto[], poligono: readonly Punto[]): boolean {
  return esquinas.every((p, i) => {
    const q = esquinas[(i + 1) % 4] as Punto
    return (
      puntoEnPoligono(p[0], p[1], poligono) &&
      puntoEnPoligono((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, poligono)
    )
  })
}

/**
 * Dispone casas y calles dentro de `poligono`. `eje` son dos puntos de la calle principal: el primero es su
 * cruce con la entrada (de ahí arranca) y el segundo marca hacia dónde corre. Sin azar: repetir da lo mismo.
 */
export function disponerFraccionamiento(
  poligono: readonly Punto[],
  eje: readonly [Punto, Punto],
  o: OpcionesFraccionamiento,
): Fraccionamiento {
  const W = o.modulo
  const D = 1.5 * W
  const RET = o.retiro
  const T = 2 * RET + 2 * D

  // Marco: p crece hacia el este-noreste (a lo largo de las laterales), q hacia el norte-noroeste (a lo largo de la principal).
  const angulo = Math.atan2(eje[1][0] - eje[0][0], eje[0][1] - eje[1][1])
  const e1: Punto = [Math.cos(angulo), Math.sin(angulo)]
  const e2: Punto = [-Math.sin(angulo), Math.cos(angulo)]
  const P = (x: number, y: number): number => x * e1[0] + y * e1[1]
  const Q = (x: number, y: number): number => x * e2[0] + y * e2[1]
  const aMundo = (p: number, q: number): Punto => [p * e1[0] + q * e2[0], p * e1[1] + q * e2[1]]
  const ps = P(...eje[0])
  const qInicio = Q(...eje[0])
  const qBajo = Math.min(...poligono.map((v) => Q(v[0], v[1])))

  /** Lote [p0,p1] x [q0,q1] en el marco; (dp, dq) es la dirección del frente en el marco. */
  const lote = (
    p0: number,
    p1: number,
    q0: number,
    q1: number,
    k: number,
    dp: number,
    dq: number,
  ): Lote => {
    const esquinas = (
      [
        [p0, q0],
        [p1, q0],
        [p1, q1],
        [p0, q1],
      ] as Punto[]
    ).map(([p, q]) => aMundo(p, q))
    const pf = dp === 0 ? (p0 + p1) / 2 : dp > 0 ? p1 : p0
    const qf = dq === 0 ? (q0 + q1) / 2 : dq > 0 ? q1 : q0
    const f = aMundo(dp, dq)
    return { k, esquinas, frente: aMundo(pf, qf), fx: f[0], fy: f[1] }
  }

  const generar = (fase: number): { hileras: Hilera[]; qLaterales: number[] } => {
    // Las laterales arrancan por encima del cruce con la entrada (la primera hilera llega al borde de arriba).
    const qLaterales: number[] = []
    for (let q = qInicio + T - fase; q > qBajo + 5; q -= T) qLaterales.push(q)
    const qFin = qLaterales[qLaterales.length - 1] ?? qInicio
    const hileras: Hilera[] = []
    const pe = ps - RET - D
    // Hileras de las laterales: del lado de la principal hacia el oeste, con el frente a la lateral.
    for (const q of qLaterales) {
      for (const s of [1, -1] as const) {
        const qa = q + s * RET
        const qb = q + s * (RET + D)
        const lotes: Lote[] = []
        for (let j = 0; j < 40; j++) {
          const p1 = pe - j * W
          lotes.push(lote(p1 - W, p1, Math.min(qa, qb), Math.max(qa, qb), j, 0, -s))
        }
        hileras.push({ lotes, lateral: q })
      }
    }
    // Hileras de la principal: la rejilla se ancla en la primera lateral.
    const ancla = (qLaterales[0] ?? qInicio) + RET
    for (const lado of [-1, 1] as const) {
      const p0 = lado < 0 ? ps - RET - D : ps + RET
      const p1 = lado < 0 ? ps - RET : ps + RET + D
      const lotes: Lote[] = []
      for (let j = -10; j < Math.ceil((ancla - qBajo) / W) + 10; j++) {
        const qh = ancla - j * W
        const ql = qh - W
        if (ql < qFin - 0.01) continue // más allá del final de la principal no hay calle a la que dar
        // Al oeste no se invade la boca de una lateral ni la entrada de doble carril.
        if (lado < 0 && qh > qInicio + 0.01) continue
        if (lado < 0 && qLaterales.some((q) => qh > q - RET + 0.01 && ql < q + RET - 0.01)) continue
        lotes.push(lote(p0, p1, ql, qh, j, -lado, 0))
      }
      hileras.push({ lotes })
    }
    return { hileras, qLaterales }
  }

  /** De cada hilera quedan las corridas de lotes que caben, seguidas y de al menos `minimoHilera`. */
  const aceptar = (hileras: Hilera[]): Hilera[] =>
    hileras.map(({ lotes, lateral }) => {
      const quedan: Lote[] = []
      let corrida: Lote[] = []
      const cerrar = (): void => {
        if (corrida.length >= o.minimoHilera) quedan.push(...corrida)
        corrida = []
      }
      for (const l of lotes) {
        if (!cabe(l.esquinas, poligono)) cerrar()
        else {
          const previo = corrida[corrida.length - 1]
          if (previo && l.k !== previo.k + 1) cerrar()
          corrida.push(l)
        }
      }
      cerrar()
      return { lotes: quedan, lateral }
    })

  let mejor: { hileras: Hilera[]; qLaterales: number[]; total: number } | null = null
  for (let fase = 0; fase < T; fase += o.pasoFase) {
    const g = generar(fase)
    // Una lateral sobre el cruce con la entrada chocaría con los empalmes que se conservan.
    if (g.qLaterales.some((q) => Math.abs(q - qInicio) < 1.2 * RET)) continue
    const hileras = aceptar(g.hileras)
    const total = hileras.reduce((s, h) => s + h.lotes.length, 0)
    if (!mejor || total > mejor.total) mejor = { hileras, qLaterales: g.qLaterales, total }
  }
  if (!mejor) throw new Error('fraccionamiento sin laterales')

  const casas: Casa[] = []
  const lotes: Punto[][] = []
  for (const [i, h] of mejor.hileras.entries()) {
    let previo = -1
    let par = Number.NaN
    let modelo = 0
    for (const l of h.lotes) {
      // Un modelo por pareja de módulos; la pareja siguiente cambia de modelo.
      if (l.k >> 1 !== par) {
        par = l.k >> 1
        modelo = hash2(i + 1, par) % o.modelos
        if (o.modelos > 1 && modelo === previo) modelo = (modelo + 1) % o.modelos
        previo = modelo
      }
      casas.push({
        x: l.frente[0],
        y: l.frente[1],
        giro: Math.atan2(l.fx, -l.fy),
        modelo,
        // Las parejas se espejan para compartir pared.
        espejo: (l.k & 1) === 1,
        fondo: D / 10,
        ancho: W,
      })
      lotes.push(l.esquinas)
    }
  }

  // Calles: cada lateral con casas, desde la principal (o desde el carril oeste de la entrada, si queda por
  // encima del cruce) hasta salir del contorno; la principal, de su cruce a la última lateral.
  const conCasas = new Set(mejor.hileras.filter((h) => h.lotes.length > 0).map((h) => h.lateral))
  const qLaterales = mejor.qLaterales.filter((q) => conCasas.has(q))
  const qFin = Math.min(qInicio, ...qLaterales)
  const calles: Punto[][] = [[aMundo(ps, qInicio), aMundo(ps, qFin)]]
  for (const q of qLaterales) {
    // El carril oeste de la entrada corre a unos 8 m de la principal.
    const pIni = q > qInicio - RET ? ps - 8 : ps
    let p = pIni
    while (p > pIni - 400) {
      const [x, y] = aMundo(p - 0.25, q)
      if (!puntoEnPoligono(x, y, poligono)) break
      p -= 0.25
    }
    calles.push([aMundo(pIni, q), aMundo(p, q)])
  }
  return { calles, casas, lotes, fondo: D, angulo }
}

export const BYTES_POR_CASA = 8

/**
 * Una casa en 8 bytes: x e y en decímetros (int16, relativos al origen de la zona), giro en 256 pasos,
 * espejo, escala a lo ancho y escala a lo hondo en centésimas.
 */
export function empaquetar(
  casas: readonly Casa[],
  origen: Punto,
  anchoModelo: (modelo: number) => number,
): Buffer {
  const salida = Buffer.alloc(casas.length * BYTES_POR_CASA)
  casas.forEach((c, k) => {
    const o = k * BYTES_POR_CASA
    const vuelta = 2 * Math.PI
    salida.writeInt16LE(Math.round((c.x - origen[0]) * 10), o)
    salida.writeInt16LE(Math.round((c.y - origen[1]) * 10), o + 2)
    salida.writeUInt8(
      Math.round(((((c.giro % vuelta) + vuelta) % vuelta) / vuelta) * 256) % 256,
      o + 4,
    )
    salida.writeUInt8((c.espejo ? 1 : 0) + 2 * Math.round((c.cajones ?? 0) * 4), o + 5)
    salida.writeUInt8(
      Math.round(Math.max(0.5, Math.min(1.5, c.ancho / anchoModelo(c.modelo))) * 100),
      o + 6,
    )
    salida.writeUInt8(Math.round(c.fondo * 100), o + 7)
  })
  return salida
}

/** Un punto de un modelo, en el mundo: lo mismo que hace el sombreador de la capa de casas (`COLOCAR`). */
export function enElMundo(c: Casa, anchoModelo: number, x: number, y: number): Punto {
  const escala = Math.max(0.5, Math.min(1.5, c.ancho / anchoModelo))
  const mx = ((c.espejo ? anchoModelo - x : x) - 0.5 * anchoModelo) * escala
  const my = y * c.fondo
  const [cos, sen] = [Math.cos(c.giro), Math.sin(c.giro)]
  return [c.x + mx * cos - my * sen, c.y + mx * sen + my * cos]
}
