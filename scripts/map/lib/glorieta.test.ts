import { expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import {
  ANCHO_DEL_CAMINO_M,
  ANILLO,
  BANDA,
  CAMINOS,
  disponerGlorieta,
  distanciaACaminos,
  libres,
  MURO,
  RADIO_M,
  SALVIA,
  SETO,
} from './glorieta.ts'

const glorieta = disponerGlorieta([[0, 0]])
const radio = (p: Punto) => Math.hypot(p[0], p[1])

it('cada camino va del anillo del centro a la banqueta, sin quedarse corto ni salirse', () => {
  for (const camino of CAMINOS) {
    const [desde, hasta] = [radio(camino[0] as Punto), radio(camino.at(-1) as Punto)]
    expect(desde).toBeGreaterThan(ANILLO[0])
    expect(desde).toBeLessThan(ANILLO[1])
    expect(hasta).toBeGreaterThan(BANDA[0])
    expect(hasta).toBeLessThan(BANDA[1])
  }
})

it('el muro, el seto y la salvia se abren donde pasa un camino', () => {
  const muros = (glorieta.elevadas ?? []).filter((e) => e.height >= 0.7)
  // Dos aberturas: dos tramos.
  expect(muros.length).toBe(2)
  const matas = (glorieta.plantas ?? [])
    .filter((p) => p.especie !== 'dalea' || p.sitios.some((s) => radio(s) > 19))
    .flatMap((p) => p.sitios)
  const puntos = [...muros.flatMap((e) => e.anillo), ...matas]
  for (const p of puntos) expect(distanciaACaminos(p)).toBeGreaterThan(ANCHO_DEL_CAMINO_M / 2)
})

it('nada se sale de la isla', () => {
  const puntos = [
    ...glorieta.suelos.filter((s) => s.superficie !== 'asfalto').flatMap((s) => s.anillo),
    ...(glorieta.elevadas ?? []).flatMap((e) => e.anillo),
  ]
  for (const p of puntos) expect(radio(p)).toBeLessThan(RADIO_M + 0.05)
})

it('cada aro se abre solo unos metros y las tres aberturas quedan alineadas', () => {
  const cerrados = [MURO, SALVIA, SETO].map((radios) => {
    const tramos = libres(radios)
    return Array.from({ length: 360 }, (_, g) => g + 0.5).filter(
      (g) => !tramos.some(([g0, g1]) => (g > g0 && g < g1) || (g + 360 > g0 && g + 360 < g1)),
    )
  })
  for (const grados of cerrados) {
    // Dos aberturas iguales, de 2 a 7 m de arco cada una a 20 m del centro.
    const metros = ((grados.length / 2) * Math.PI * 20) / 180
    expect(metros).toBeGreaterThan(2)
    expect(metros).toBeLessThan(7)
  }
  const [muro = [], ...resto] = cerrados
  expect(muro.filter((g) => resto.every((otro) => otro.includes(g))).length).toBeGreaterThan(8)
})

it('el arroyo llega hasta el eje de la calle que rodea la isla', () => {
  const cuadro: Punto[] = [
    [33, 33],
    [-33, 33],
    [-33, -33],
    [33, -33],
    [33, 33],
  ]
  const arroyo = disponerGlorieta([[0, 0]], [cuadro]).suelos.filter(
    (s) => s.superficie === 'asfalto',
  )
  const lejos = Math.max(...arroyo.flatMap((s) => s.anillo.map(radio)))
  expect(lejos).toBeGreaterThan(44)
  expect(Math.min(...arroyo.flatMap((s) => s.anillo.map(radio)))).toBeGreaterThan(RADIO_M - 0.2)
})

it('los setos son matas, no bloques verdes', () => {
  expect((glorieta.elevadas ?? []).filter((e) => e.tipo === 'verde')).toEqual([])
  const salvia = glorieta.plantas?.find((p) => p.especie === 'salvia')?.sitios ?? []
  expect(salvia.length).toBeGreaterThan(60)
  for (const p of salvia) expect(radio(p)).toBeGreaterThan(SETO[0])
})
