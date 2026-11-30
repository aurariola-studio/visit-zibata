// @vitest-environment node
/**
 * Todos los iconos de sector, categoría y giro con la línea del mismo grosor (DESIGN.md). Se pinta cada dibujo y se
 * mide su tinta: leer `strokeWidth` no vale, porque los rellenos no lo llevan y los escalados lo compensan. La vara
 * es `coffee`. Límite conocido: una pieza suelta y pequeña (las manecillas de un reloj) puede pasar, así que un
 * dibujo nuevo se mira además a ojo.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { GROSOR } from './grosor.ts'
import { ICONOS_DE_MASCOTAS } from './iconos-de-mascotas.tsx'
import { ICONOS_DE_SERVICIOS } from './iconos-de-servicios.tsx'
import { ICONOS } from './registro-de-iconos.tsx'

/** No miden la línea y se quedan así: el propietario prefirió estos dos dibujos (2026-11-29). */
const ACEPTADOS = ['padel', 'pickleball']

/** Siluetas rellenas que esperan un dibujo de línea que elija el propietario. */
const PENDIENTES = ['artes-marciales', 'danza', 'wrap', 'yoga']

const LADO = 960

/** Transformada de distancia euclídea al cuadrado (Felzenszwalb y Huttenlocher): de cada punto de tinta al fondo. */
function distancias(tinta: Uint8Array): Float64Array {
  const lejos = 1e12
  const d = Float64Array.from(tinta, (v) => (v ? lejos : 0))
  const f = new Float64Array(LADO)
  const v = new Int32Array(LADO)
  const z = new Float64Array(LADO + 1)
  const pasada = (base: number, paso: number) => {
    for (let q = 0; q < LADO; q++) f[q] = d[base + q * paso] as number
    let k = 0
    v[0] = 0
    z[0] = -lejos
    z[1] = lejos
    const corte = (q: number) => {
      const p = v[k] as number
      return ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p)
    }
    for (let q = 1; q < LADO; q++) {
      let s = corte(q)
      while (s <= (z[k] as number)) {
        k--
        s = corte(q)
      }
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = lejos
    }
    k = 0
    for (let q = 0; q < LADO; q++) {
      while ((z[k + 1] as number) < q) k++
      const p = v[k] as number
      d[base + q * paso] = (q - p) * (q - p) + (f[p] as number)
    }
  }
  for (let x = 0; x < LADO; x++) pasada(x, LADO)
  for (let y = 0; y < LADO; y++) pasada(y * LADO, 1)
  return d
}

/** Ancho de la tinta a lo largo de su eje, en unidades de 24: la mediana y qué parte queda fina o gruesa. */
async function medir(nombre: string) {
  const todos = { ...ICONOS, ...ICONOS_DE_MASCOTAS, ...ICONOS_DE_SERVICIOS }
  const Icono = todos[nombre]
  if (!Icono) throw new Error(`sin dibujo: ${nombre}`)
  // El grosor se les pasa a los de Lucide como se lo pone `global.css`; los demás lo ignoran.
  const svg = renderToStaticMarkup(
    createElement(Icono, { size: LADO, color: '#000', strokeWidth: GROSOR }),
  ).replaceAll('currentColor', '#000')
  const { data } = await sharp(Buffer.from(svg))
    .flatten({ background: '#fff' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const d = distancias(Uint8Array.from(data, (gris) => (gris < 128 ? 1 : 0)))
  const en = (i: number) => d[i] as number
  const anchos: number[] = []
  for (let y = 1; y < LADO - 1; y++)
    for (let x = 1; x < LADO - 1; x++) {
      const i = y * LADO + x
      const c = en(i)
      if (!c) continue
      const entre = (paso: number) => c >= en(i - paso) && c >= en(i + paso)
      const h = entre(1)
      const w = entre(LADO)
      if ((h && w) || ((h || w) && (entre(LADO + 1) || entre(LADO - 1))))
        anchos.push((2 * Math.sqrt(c) - 1) / (LADO / 24))
    }
  anchos.sort((a, b) => a - b)
  // Lo menor de 0,6 son los cabos y las esquinas, no una línea.
  const lineas = anchos.filter((a) => a > 0.6)
  const parte = (cumple: (a: number) => boolean) => lineas.filter(cumple).length / lineas.length
  return {
    mediana: anchos[Math.floor((anchos.length - 1) / 2)] as number,
    finas: parte((a) => a < GROSOR - 0.3),
    gruesas: parte((a) => a > GROSOR + 0.4),
  }
}

describe('grosor de los iconos', () => {
  it('cada dibujo mide lo que Café, salvo los aceptados y los que esperan uno nuevo', async () => {
    const vara = (await medir('coffee')).mediana
    expect(Math.abs(vara - GROSOR)).toBeLessThan(0.05)
    const fuera: string[] = []
    for (const nombre of Object.keys({
      ...ICONOS,
      ...ICONOS_DE_MASCOTAS,
      ...ICONOS_DE_SERVICIOS,
    })) {
      const m = await medir(nombre)
      if (Math.abs(m.mediana - vara) > 0.05 || m.finas > 0.2 || m.gruesas > 0.35) fuera.push(nombre)
    }
    // Igualdad exacta: uno nuevo fuera de medida rompe, y un pendiente ya arreglado sale de la lista.
    expect(fuera.sort()).toEqual([...ACEPTADOS, ...PENDIENTES].sort())
  }, 120_000)
})
