import { expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { disponerGlorietaDiscovery, RADIO_M } from './glorietadiscovery.ts'

const glorieta = disponerGlorietaDiscovery([[0, 0]])

it('nada se sale de la isla', () => {
  const puntos = [
    ...glorieta.suelos.filter((s) => s.superficie !== 'asfalto').flatMap((s) => s.anillo),
    ...(glorieta.elevadas ?? []).flatMap((e) => e.anillo),
  ]
  for (const p of puntos as Punto[]) expect(Math.hypot(...p)).toBeLessThan(RADIO_M + 0.05)
})

it('los setos y el macizo son plantas, no bloques', () => {
  const elevadas = glorieta.elevadas ?? []
  expect(elevadas.filter((e) => ['verde', 'flor'].includes(e.tipo))).toEqual([])
  const sitios = (especie: string) =>
    glorieta.plantas?.find((p) => p.especie === especie)?.sitios ?? []
  expect(sitios('salvia').length).toBeGreaterThan(200)
  const bugambilias = sitios('bugambilia')
  expect(bugambilias.length).toBeGreaterThan(200)
  for (const p of bugambilias as Punto[]) {
    expect(Math.hypot(...p)).toBeGreaterThan(5)
    expect(Math.hypot(...p)).toBeLessThan(10.6)
  }
  for (const p of [...sitios('salvia'), ...sitios('maguey')] as Punto[])
    expect(Math.hypot(...p)).toBeLessThan(RADIO_M)
})
