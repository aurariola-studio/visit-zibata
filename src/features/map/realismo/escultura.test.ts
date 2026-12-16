import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { ALTURA_ESCULTURA_M, CINTAS, ESCULTURAS, mallaDeEscultura } from './escultura.ts'

const AZUL = ESCULTURAS['rotonda-pitahayas']

function medir(malla: Float32Array): { alto: number; radio: number } {
  expect(malla.length % 18).toBe(0)
  let alto = 0
  let radio = 0
  for (let i = 0; i < malla.length; i += 6) {
    const [x, y, z] = [malla[i] ?? 0, malla[i + 1] ?? 0, malla[i + 2] ?? 0]
    const normal = Math.hypot(malla[i + 3] ?? 0, malla[i + 4] ?? 0, malla[i + 5] ?? 0)
    expect(Number.isFinite(x + y + z)).toBe(true)
    expect(z).toBeGreaterThanOrEqual(0)
    expect(normal).toBeCloseTo(1, 3)
    alto = Math.max(alto, z)
    radio = Math.max(radio, Math.hypot(x, y))
  }
  return { alto, radio }
}

it('todas las esculturas miden lo mismo, con malla lisa sobre el suelo', () => {
  for (const [modelo, de] of Object.entries(ESCULTURAS)) {
    const { alto } = medir(
      mallaDeEscultura(
        de,
        de.partes.flatMap((p) => p.cintas),
      ),
    )
    expect(alto, modelo).toBeCloseTo(ALTURA_ESCULTURA_M, 1)
  }
})

it('cada una cabe en su isla, y la roja en su jardinera', () => {
  const radio = (de: (typeof ESCULTURAS)[keyof typeof ESCULTURAS]) =>
    medir(
      mallaDeEscultura(
        de,
        de.partes.flatMap((p) => p.cintas),
      ),
    ).radio
  expect(radio(AZUL)).toBeLessThan(24)
  expect(radio(ESCULTURAS['rotonda-roja'])).toBeLessThan(5.6)
})

it('el centro de cada escultura coincide con el dato de volumenes-propios.json', () => {
  const propios = JSON.parse(
    readFileSync(
      new URL('../../../../data/geographic/volumenes-propios.json', import.meta.url),
      'utf8',
    ),
  ) as {
    esculturas: { centro: [number, number]; rumbo?: number; modelo: keyof typeof ESCULTURAS }[]
  }
  expect(propios.esculturas.map((e) => e.modelo)).toEqual(Object.keys(ESCULTURAS))
  for (const { centro, rumbo, modelo } of propios.esculturas) {
    expect(centro).toEqual([ESCULTURAS[modelo].lng0, ESCULTURAS[modelo].lat0])
    expect(rumbo ?? 0).toBe(ESCULTURAS[modelo].rumbo)
  }
})

type V = [number, number, number]
type Tri = { t: V[]; min: V; max: V }

function triangulos(malla: Float32Array): Tri[] {
  const out: Tri[] = []
  for (let i = 0; i < malla.length; i += 18) {
    const t = [0, 1, 2].map(
      (k) => [malla[i + k * 6] ?? 0, malla[i + k * 6 + 1] ?? 0, malla[i + k * 6 + 2] ?? 0] as V,
    )
    const eje = (k: number) => t.map((p) => p[k] ?? 0)
    out.push({
      t,
      min: [Math.min(...eje(0)), Math.min(...eje(1)), Math.min(...eje(2))],
      max: [Math.max(...eje(0)), Math.max(...eje(1)), Math.max(...eje(2))],
    })
  }
  return out
}

const resta = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cruz = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const punto = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** ¿Atraviesa el segmento p-q al triángulo? (Möller-Trumbore, segmento finito.) */
function segmentoCruza(p: V, q: V, t: V[]): boolean {
  const [a, b, c] = t as [V, V, V]
  const d = resta(q, p)
  const e1 = resta(b, a)
  const e2 = resta(c, a)
  const h = cruz(d, e2)
  const det = punto(e1, h)
  if (Math.abs(det) < 1e-9) return false
  const s = resta(p, a)
  const u = punto(s, h) / det
  if (u < 0 || u > 1) return false
  const qv = cruz(s, e1)
  const v = punto(d, qv) / det
  if (v < 0 || u + v > 1) return false
  const k = punto(e2, qv) / det
  return k > 0.001 && k < 0.999
}

function seCruzan(a: Tri, b: Tri): boolean {
  for (const [i, j] of [
    [0, 1],
    [1, 2],
    [2, 0],
  ] as const) {
    if (
      segmentoCruza(a.t[i] as V, a.t[j] as V, b.t) ||
      segmentoCruza(b.t[i] as V, b.t[j] as V, a.t)
    )
      return true
  }
  return false
}

it('las cintas de la escultura no se atraviesan entre sí (el pie nace de la alta y lo bajo queda tapado)', () => {
  const mallas = CINTAS.map((cinta) => triangulos(mallaDeEscultura(AZUL, [cinta])))
  const cruces: string[] = []
  for (let i = 0; i < mallas.length; i++) {
    for (let j = i + 1; j < mallas.length; j++) {
      if (i === 0 && j === 1) continue
      let n = 0
      for (const a of mallas[i] ?? []) {
        for (const b of mallas[j] ?? []) {
          if (Math.max(a.max[2], b.max[2]) < (1.5 * ALTURA_ESCULTURA_M) / AZUL.alto) continue
          if (
            [0, 1, 2].some(
              (k) => (a.max[k] ?? 0) < (b.min[k] ?? 0) || (b.max[k] ?? 0) < (a.min[k] ?? 0),
            )
          )
            continue
          if (seCruzan(a, b)) n++
        }
      }
      if (n > 0) cruces.push(`${i}-${j}: ${n}`)
    }
  }
  expect(cruces).toEqual([])
})
