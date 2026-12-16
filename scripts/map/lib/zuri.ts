/**
 * Residencial Zuri (data/geographic/conjuntos.json, `tipo: "zuri"`), el terreno que OpenStreetMap marca junto a
 * Dosaguas. La disposición se genera sobre sus calles internas de OpenStreetMap: a cada lado de cada calle que corre
 * por dentro del terreno va una hilera de casas de dos plantas con el frente a ella; entre dos calles vecinas las
 * hileras van de espaldas y la que llega segunda cede fondo si no cabe. Las calles transversales que se ven en
 * las fotos no están en OpenStreetMap y no se inventan: las hileras corren seguidas. Al norte de la isla central,
 * entre las dos calles largas, van el edificio de amenidades (la casa club) y su alberca, con un jardín reservado
 * hasta la calle de la entrada. Es una disposición plausible, no el plano de lotes. Funciones puras: sin azar.
 *
 * Lo que no se modela (la manzana del noroeste, la punta sur de la isla) conserva sus huellas abiertas: el contorno
 * que las quita es la envolvente de las casas generadas y no el polígono. Guardas que fallan el build en vez de
 * dibujar algo encimado: ninguna pieza se sale del terreno, ninguna pisa una calle ni a Dosaguas, la alberca y el
 * edificio de amenidades caben donde se pidió, y ningún par de piezas se monta más de `MONTADO_MAXIMO`.
 */

import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { hash2, type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'

/** Frente de cada casa y fondo máximo; el mínimo es lo menos que se acepta si la hilera vecina se lo come. */
const FRENTE = 6.5
const FONDO_MINIMO = 8
/** Del eje de la calle al frente de la casa: media calzada y el jardín delantero. */
const RETIRO = 6.5
/** Una casa a menos de esto del eje de otra calle (media calzada y banqueta) se descarta. */
const LIBRE_DE_CALLE = 5.5
/** Una hilera de menos casas seguidas que esto se descarta. */
const MINIMO_HILERA = 3
const ALTURA_CASA = 2 * PISO + 0.5
const ALTURA_AMENIDADES = PISO + 0.4
/** Calle de OpenStreetMap que corre por dentro del terreno: al menos esta parte de su longitud, y este largo. */
const FRACCION_INTERNA = 0.5
const LARGO_INTERNO = 50
/** Edificio de amenidades (largo, fondo) y alberca (largo, fondo) con su terraza, en metros. */
const AMENIDADES = { largo: 20, fondo: 10 }
const ALBERCA = { largo: 8, fondo: 4 }
const TERRAZA = { largo: 14, fondo: 8 }
/** Jardín que queda entre la terraza y la calle de la entrada: las casas no entran. */
const JARDIN = 10
/** Ancho del pasto a cada lado del edificio de amenidades, y lo que se deja libre por detrás para las casas. */
const PASTO_LADO = 2.2
const AIRE_ATRAS = 8
/** El pasto puede arrimarse a una calle hasta media calzada y la banqueta. */
const LIBRE_PASTO = 4
/** Holgura entre las casas y el edificio de amenidades. */
const AIRE_AMENIDADES = 2
const AIRE_ARBOL = 2.5
/** Lo más que se pueden meter dos piezas una en otra (ruido de esquinas que se tocan), en metros. */
const MONTADO_MAXIMO = 0.3
/** Margen del contorno que quita las huellas abiertas, alrededor de las casas. */
const MARGEN_CONTORNO = 3

interface Lote {
  /** Calle y lado a los que da, y su posición a lo largo de ella (para hallar las hileras seguidas). */
  calle: number
  lado: 1 | -1
  k: number
  esquinas: Punto[]
  frente: Punto
  mira: Punto
  fondo: number
}

/** Polilínea muestreada: posición y tangente unitaria a la distancia `s` de su inicio. */
function sobreLinea(linea: readonly Punto[], largos: readonly number[], s: number): [Punto, Punto] {
  let i = 0
  while (i < linea.length - 2 && (largos[i + 1] as number) < s) i++
  const [ax, ay] = linea[i] as Punto
  const [bx, by] = linea[i + 1] as Punto
  const l = Math.hypot(bx - ax, by - ay) || 1
  const t = (s - (largos[i] as number)) / l
  return [
    [ax + (bx - ax) * t, ay + (by - ay) * t],
    [(bx - ax) / l, (by - ay) / l],
  ]
}

/** Dos rectángulos convexos se montan (separación en alguno de los ejes de sus lados); `aire` les da holgura. */
export function seMontan(a: readonly Punto[], b: readonly Punto[], aire: number): boolean {
  for (const f of [a, b]) {
    for (let i = 0; i < 4; i++) {
      const p = f[i] as Punto
      const q = f[(i + 1) % 4] as Punto
      const nx = p[1] - q[1]
      const ny = q[0] - p[0]
      const proy = (r: readonly Punto[]): [number, number] => {
        const v = r.map((c) => c[0] * nx + c[1] * ny)
        return [Math.min(...v), Math.max(...v)]
      }
      const [a0, a1] = proy(a)
      const [b0, b1] = proy(b)
      const l = Math.hypot(nx, ny) || 1
      if (a1 + aire * l <= b0 || b1 + aire * l <= a0) return false
    }
  }
  return true
}

/** Dos polígonos (anillos cerrados, no necesariamente convexos) se montan: un vértice dentro del otro o dos lados que se cruzan. Tocarse no cuenta. */
export function seMontanPoligonos(a: readonly Punto[], b: readonly Punto[]): boolean {
  const dentro = (p: Punto, z: readonly Punto[]): boolean =>
    puntoEnPoligono(p[0], p[1], z as Punto[])
  const cruce = (p: Punto, q: Punto, r: Punto, t: Punto): boolean => {
    const lado = (u: Punto, v: Punto, w: Punto): number =>
      (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
    return lado(p, q, r) * lado(p, q, t) < 0 && lado(r, t, p) * lado(r, t, q) < 0
  }
  if (a.slice(0, -1).some((p) => dentro(p, b)) || b.slice(0, -1).some((p) => dentro(p, a)))
    return true
  for (let i = 0; i + 1 < a.length; i++)
    for (let j = 0; j + 1 < b.length; j++)
      if (cruce(a[i] as Punto, a[i + 1] as Punto, b[j] as Punto, b[j + 1] as Punto)) return true
  return false
}

const largoDe = (c: readonly Punto[]): number => {
  let l = 0
  for (let i = 0; i + 1 < c.length; i++)
    l += Math.hypot(
      (c[i + 1] as Punto)[0] - (c[i] as Punto)[0],
      (c[i + 1] as Punto)[1] - (c[i] as Punto)[1],
    )
  return l
}

/** Giro máximo (cos) entre dos tramos cortos para que se cuenten como una misma calle. */
const COS_UNION = Math.cos((35 * Math.PI) / 180)

/**
 * OpenStreetMap parte las calles transversales en tramos de dos puntos: los tramos cortos que siguen una misma
 * dirección (sin girar más de 35 grados en el cruce) se unen en una sola línea. Devuelve cada línea con los tramos
 * originales que la forman.
 */
function unirCortas(
  cortas: readonly (readonly Punto[])[],
): { linea: Punto[]; tramos: (readonly Punto[])[] }[] {
  const cadenas = cortas.map((c) => ({ linea: [...c] as Punto[], tramos: [c] }))
  const cerca = (a: Punto, b: Punto): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5
  const dir = (a: Punto, b: Punto): Punto => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  }
  for (;;) {
    let mejor: { i: number; j: number; cos: number; a: Punto[]; b: Punto[] } | undefined
    for (const [i, x] of cadenas.entries())
      for (const [j, y] of cadenas.entries()) {
        if (i === j) continue
        // La cola de x se une con la cabeza de y, o con la cola de y puesta al revés.
        for (const b of [y.linea, [...y.linea].reverse()]) {
          const fin = x.linea[x.linea.length - 1] as Punto
          if (!cerca(fin, b[0] as Punto)) continue
          const d1 = dir(x.linea[x.linea.length - 2] as Punto, fin)
          const d2 = dir(b[0] as Punto, b[1] as Punto)
          const cos = d1[0] * d2[0] + d1[1] * d2[1]
          if (cos >= COS_UNION && (!mejor || cos > mejor.cos)) mejor = { i, j, cos, a: x.linea, b }
        }
      }
    if (!mejor) return cadenas
    const { i, j, a, b } = mejor
    const nueva = {
      linea: [...a, ...b.slice(1)],
      tramos: [...(cadenas[i]?.tramos ?? []), ...(cadenas[j]?.tramos ?? [])],
    }
    cadenas.splice(Math.max(i, j), 1)
    cadenas.splice(Math.min(i, j), 1, nueva)
  }
}

export interface OpcionesZuri {
  /** Polígono del terreno (anillo cerrado) y los de otras zonas que no se pueden pisar. */
  poligono: readonly Punto[]
  prohibidos: readonly (readonly Punto[])[]
  /** Centro del edificio de amenidades y un punto hacia donde mira su frente (donde va la alberca). */
  amenidades: readonly [Punto, Punto]
}

export function disponerZuri(calles: readonly (readonly Punto[])[], o: OpcionesZuri): Conjunto {
  const { poligono } = o
  const dentro = (p: Punto): boolean => puntoEnPoligono(p[0], p[1], poligono)
  const enProhibido = (p: Punto): boolean =>
    o.prohibidos.some((z) => puntoEnPoligono(p[0], p[1], z))
  const cabe = (esq: readonly Punto[]): boolean =>
    esq.every((p, i) => {
      const q = esq[(i + 1) % 4] as Punto
      const m: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      return dentro(p) && dentro(m) && !enProhibido(p) && !enProhibido(m)
    })

  // Las calles que corren por dentro del terreno, en un orden fijo (por posición del primer punto): primero las
  // largas y después las transversales (tramos cortos unidos), que solo se quedan con lo que las largas dejan.
  const esInterna = (c: readonly Punto[], m: readonly Punto[]): boolean =>
    largoDe(c) >= LARGO_INTERNO && m.filter(dentro).length >= m.length * FRACCION_INTERNA
  const porPrimerPunto = (a: { linea: readonly Punto[] }, b: { linea: readonly Punto[] }): number =>
    (a.linea[0] as Punto)[0] - (b.linea[0] as Punto)[0] ||
    (a.linea[0] as Punto)[1] - (b.linea[0] as Punto)[1]
  const largas = calles
    .filter((c) => largoDe(c) >= LARGO_INTERNO)
    .map((c) => ({ linea: c, tramos: [c] }))
  const transversales = unirCortas(calles.filter((c) => largoDe(c) < LARGO_INTERNO))
  const internas = [...largas, ...transversales]
    .filter(({ linea }) => esInterna(linea, muestras(linea)))
    .sort(
      (a, b) => Number(a.tramos.length > 1) - Number(b.tramos.length > 1) || porPrimerPunto(a, b),
    )

  // Zona reservada del edificio de amenidades: se arma primero porque las casas no pueden pisarla.
  const [centro, hacia] = o.amenidades
  const fx0 = hacia[0] - centro[0]
  const fy0 = hacia[1] - centro[1]
  const fl = Math.hypot(fx0, fy0) || 1
  const frente: Punto = [fx0 / fl, fy0 / fl]
  const largoA: Punto = [-frente[1], frente[0]]
  const enAmenidades = (a: number, f: number): Punto => [
    centro[0] + a * largoA[0] + f * frente[0],
    centro[1] + a * largoA[1] + f * frente[1],
  ]
  const rectA = (a0: number, a1: number, f0: number, f1: number): Punto[] => [
    enAmenidades(a0, f0),
    enAmenidades(a1, f0),
    enAmenidades(a1, f1),
    enAmenidades(a0, f1),
  ]
  const medioF = AMENIDADES.fondo / 2
  const edificio = rectA(-AMENIDADES.largo / 2, AMENIDADES.largo / 2, -medioF, medioF)
  const terraza = rectA(-TERRAZA.largo / 2, TERRAZA.largo / 2, medioF, medioF + TERRAZA.fondo)
  const alberca = rectA(
    -ALBERCA.largo / 2,
    ALBERCA.largo / 2,
    medioF + (TERRAZA.fondo - ALBERCA.fondo) / 2,
    medioF + (TERRAZA.fondo + ALBERCA.fondo) / 2,
  )
  const jardin = rectA(
    -AMENIDADES.largo / 2 - 4,
    AMENIDADES.largo / 2 + 4,
    medioF,
    medioF + TERRAZA.fondo + JARDIN,
  )
  // Pasto a la izquierda, a la derecha y al frente del edificio, sin pisar la terraza ni la alberca.
  const finPasto = medioF + TERRAZA.fondo + JARDIN
  const mitad = AMENIDADES.largo / 2
  const medioT = TERRAZA.largo / 2
  // Una sola pieza (sin costuras): una franja a cada lado del edificio y de la terraza, y delante de la alberca un
  // prado del ancho del edificio. Los lados no avanzan más allá de la terraza porque la isla es angosta.
  const ancho = mitad + PASTO_LADO
  const finTerraza = medioF + TERRAZA.fondo
  const pasto = [
    enAmenidades(-ancho, -medioF),
    enAmenidades(-ancho, finTerraza),
    enAmenidades(-mitad, finTerraza),
    enAmenidades(-mitad, finPasto),
    enAmenidades(mitad, finPasto),
    enAmenidades(mitad, finTerraza),
    enAmenidades(ancho, finTerraza),
    enAmenidades(ancho, -medioF),
    enAmenidades(mitad, -medioF),
    enAmenidades(mitad, medioF),
    enAmenidades(medioT, medioF),
    enAmenidades(medioT, finTerraza),
    enAmenidades(-medioT, finTerraza),
    enAmenidades(-medioT, medioF),
    enAmenidades(-mitad, medioF),
    enAmenidades(-mitad, -medioF),
  ]
  const reservadas = [terraza, jardin]

  const candidatos: Lote[][] = []
  for (const [ci, { linea: calle, tramos }] of internas.entries()) {
    const largos = [0]
    for (let i = 0; i + 1 < calle.length; i++)
      largos.push(
        (largos[i] as number) +
          Math.hypot(
            (calle[i + 1] as Punto)[0] - (calle[i] as Punto)[0],
            (calle[i + 1] as Punto)[1] - (calle[i] as Punto)[1],
          ),
      )
    const total = largos[largos.length - 1] as number
    const otras = calles.filter((c) => !tramos.includes(c))
    for (const lado of [1, -1] as const) {
      const hilera: Lote[] = []
      for (let k = 0; (k + 1) * FRENTE <= total; k++) {
        const [p, t] = sobreLinea(calle, largos, (k + 0.5) * FRENTE)
        const n: Punto = [-t[1] * lado, t[0] * lado]
        for (const fondo of [11, 10, 9, FONDO_MINIMO]) {
          const esquinas: Punto[] = [
            [
              p[0] - (t[0] * FRENTE) / 2 + n[0] * RETIRO,
              p[1] - (t[1] * FRENTE) / 2 + n[1] * RETIRO,
            ],
            [
              p[0] + (t[0] * FRENTE) / 2 + n[0] * RETIRO,
              p[1] + (t[1] * FRENTE) / 2 + n[1] * RETIRO,
            ],
            [
              p[0] + (t[0] * FRENTE) / 2 + n[0] * (RETIRO + fondo),
              p[1] + (t[1] * FRENTE) / 2 + n[1] * (RETIRO + fondo),
            ],
            [
              p[0] - (t[0] * FRENTE) / 2 + n[0] * (RETIRO + fondo),
              p[1] - (t[1] * FRENTE) / 2 + n[1] * (RETIRO + fondo),
            ],
          ]
          const puntos = muestras([...esquinas, esquinas[0] as Punto])
          if (!cabe(esquinas)) continue
          if (puntos.some((q) => otras.some((c) => distancia(q, c) < LIBRE_DE_CALLE))) continue
          if (seMontan(esquinas, edificio, AIRE_ATRAS)) continue
          if (reservadas.some((r) => seMontan(esquinas, r, AIRE_AMENIDADES))) continue
          // Dos casas seguidas de la misma hilera no se montan (en una curva cerrada una de las dos se descarta).
          const previa = hilera[hilera.length - 1]
          if (previa && seMontan(esquinas, previa.esquinas, -MONTADO_MAXIMO)) continue
          hilera.push({
            calle: ci,
            lado,
            k,
            esquinas,
            frente: [p[0] + n[0] * RETIRO, p[1] + n[1] * RETIRO],
            mira: [-n[0], -n[1]],
            fondo,
          })
          break
        }
      }
      candidatos.push(hilera)
    }
  }

  // Se aceptan por orden; una casa que se monta sobre otra ya aceptada pierde (la hilera siguiente cede).
  const aceptadas: Lote[] = []
  for (const hilera of candidatos) {
    const buenas: Lote[] = []
    for (const l of hilera) {
      if (aceptadas.some((a) => seMontan(l.esquinas, a.esquinas, 0.1))) continue
      buenas.push(l)
    }
    // Solo se quedan las corridas seguidas de al menos MINIMO_HILERA.
    let corrida: Lote[] = []
    const cerrar = (): void => {
      // Una transversal es corta: bastan dos casas seguidas.
      const minimo = (internas[corrida[0]?.calle ?? 0]?.tramos.length ?? 1) > 1 ? 2 : MINIMO_HILERA
      if (corrida.length >= minimo) aceptadas.push(...corrida)
      corrida = []
    }
    for (const l of buenas) {
      const previo = corrida[corrida.length - 1]
      if (previo && l.k !== previo.k + 1) cerrar()
      corrida.push(l)
    }
    cerrar()
  }

  const edificios: EdificioConjunto[] = aceptadas.map((l, i) => ({
    nombre: `Casa ${i + 1}`,
    anillo: [...l.esquinas, l.esquinas[0] as Punto],
    altura: ALTURA_CASA,
    tono: 'B',
    // Un modelo por pareja de casas, espejadas para compartir pared; la pareja siguiente cambia de modelo.
    modelo: hash2(l.calle * 2 + (l.lado === 1 ? 1 : 0) + 1, l.k >> 1) % 2,
    ala: {
      frente: l.frente,
      mira: l.mira,
      largo: FRENTE,
      fondo: l.fondo,
      espejo: (l.k & 1) === 1,
    },
  }))
  edificios.push({
    nombre: 'Edificio de amenidades',
    anillo: [...edificio, edificio[0] as Punto],
    altura: ALTURA_AMENIDADES,
    tono: 'G',
    modelo: 2,
    ala: {
      frente: enAmenidades(0, -medioF),
      mira: [-frente[0], -frente[1]],
      largo: AMENIDADES.largo,
      fondo: AMENIDADES.fondo,
      espejo: false,
    },
  })
  const suelos: Conjunto['suelos'] = [
    {
      nombre: 'Terraza de la alberca',
      anillo: [...terraza, terraza[0] as Punto],
      superficie: 'concreto',
    },
    { nombre: 'Alberca', anillo: [...alberca, alberca[0] as Punto], superficie: 'agua' },
    {
      nombre: 'Pasto de las amenidades',
      anillo: [...pasto, pasto[0] as Punto],
      superficie: 'cesped',
    },
  ]

  // Guardas: todo dentro del terreno, fuera de Dosaguas y a más de LIBRE_DE_CALLE de cualquier calle.
  for (const e of edificios.filter((e) => e.tono === 'G'))
    if (!cabe(e.anillo.slice(0, 4))) throw new Error(`zuri: "${e.nombre}" se sale del terreno`)
  for (const s of suelos) {
    const piezas = s.superficie === 'cesped' ? s.anillo.slice(0, -1) : s.anillo.slice(0, 4)
    if (
      s.superficie === 'cesped' ? !piezas.every((q) => dentro(q) && !enProhibido(q)) : !cabe(piezas)
    )
      throw new Error(`zuri: "${s.nombre}" se sale del terreno`)
    const libre = s.superficie === 'cesped' ? LIBRE_PASTO : LIBRE_DE_CALLE
    if (muestras(s.anillo).some((q) => calles.some((c) => distancia(q, c) < libre)))
      throw new Error(`zuri: "${s.nombre}" queda a menos de ${libre} m de una calle`)
  }
  if (muestras(edificio).some((q) => calles.some((c) => distancia(q, c) < LIBRE_DE_CALLE)))
    throw new Error(
      `zuri: el edificio de amenidades queda a menos de ${LIBRE_DE_CALLE} m de una calle`,
    )
  for (const [i, a] of edificios.entries())
    for (const b of edificios.slice(i + 1))
      if (seMontan(a.anillo.slice(0, 4), b.anillo.slice(0, 4), -MONTADO_MAXIMO))
        throw new Error(`zuri: "${a.nombre}" y "${b.nombre}" se montan`)
  if (aceptadas.length < 20) throw new Error(`zuri: solo ${aceptadas.length} casas, algo se rompió`)

  // Árboles sobre el prado de delante de la alberca (a los lados de la isla no hay lugar: las calles quedan a 15 m del
  // centro), a más de AIRE_ARBOL de cualquier casa. Después el build descarta los que quedan cerca de una calle.
  const arboles = [
    enAmenidades(0, finPasto - 2),
    enAmenidades(-5.5, finPasto - 4.5),
    enAmenidades(5.5, finPasto - 4.5),
    enAmenidades(-8.5, finTerraza + 4),
    enAmenidades(8.5, finTerraza + 4),
    enAmenidades(-ancho + 1, finTerraza - 3),
    enAmenidades(ancho - 1, finTerraza - 3),
  ]
    .filter(dentro)
    .filter((q) =>
      edificios.every(
        (e) => distancia(q, e.anillo) >= AIRE_ARBOL && !puntoEnPoligono(q[0], q[1], e.anillo),
      ),
    )

  // Solo se quitan las huellas abiertas que caen entre las casas generadas: lo que no se modeló conserva las suyas.
  const contorno = casco(
    edificios.flatMap((e) => e.anillo.slice(0, 4)),
    MARGEN_CONTORNO,
  )
  return { edificios, suelos, pergolas: [], andadores: [], arboles, contorno }
}
