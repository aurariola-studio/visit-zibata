import { expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { CAMINOS_G, disponerGlorietaCeiba, RADIO_M } from './glorietaceiba.ts'

const glorieta = disponerGlorietaCeiba([[0, 0]])
const sitios = (especie: string) =>
  (glorieta.plantas?.find((p) => p.especie === especie)?.sitios ?? []) as Punto[]

it('nada se sale de la isla', () => {
  const puntos = [
    ...glorieta.suelos.filter((s) => s.superficie !== 'asfalto').flatMap((s) => s.anillo),
    ...(glorieta.elevadas ?? []).flatMap((e) => e.anillo),
    ...(glorieta.plantas ?? []).flatMap((p) => p.sitios),
  ]
  for (const p of puntos as Punto[]) expect(Math.hypot(...p)).toBeLessThan(RADIO_M + 0.05)
})

it('los setos son plantas, no bloques, y ninguna cae sobre un camino', () => {
  expect((glorieta.elevadas ?? []).filter((e) => ['verde', 'mata'].includes(e.tipo))).toEqual([])
  const todas = ['tronadora', 'salvia', 'bugambilia'].flatMap(sitios)
  expect(todas.length).toBeGreaterThan(150)
  for (const p of todas) {
    expect(Math.hypot(...p)).toBeGreaterThan(10.9)
    expect(Math.hypot(...p)).toBeLessThan(16.2)
    for (const g of CAMINOS_G) {
      // Distancia al eje del camino: la componente perpendicular al rumbo.
      const lateral = Math.abs(
        -Math.sin((g * Math.PI) / 180) * p[0] + Math.cos((g * Math.PI) / 180) * p[1],
      )
      const hacia = Math.cos((g * Math.PI) / 180) * p[0] + Math.sin((g * Math.PI) / 180) * p[1]
      if (hacia > 0) expect(lateral).toBeGreaterThan(1.4)
    }
  }
  expect(sitios('bugambilia').length).toBeGreaterThan(10)
})

it('los cuatro caminos llegan del anillo interior a la banqueta', () => {
  const caminos = glorieta.suelos.filter((s) => s.nombre === 'Camino radial')
  expect(caminos).toHaveLength(4)
  for (const c of caminos) {
    const radios = (c.anillo as Punto[]).map((p) => Math.hypot(...p))
    expect(Math.min(...radios)).toBeLessThan(10.5)
    expect(Math.max(...radios)).toBeGreaterThan(24.3)
  }
})

it('en el centro hay una fuente pequeña, no un estanque', () => {
  const agua = glorieta.suelos.filter((s) => s.superficie === 'agua')
  expect(agua).toHaveLength(1)
  const radios = ((agua[0]?.anillo ?? []) as Punto[]).map((p) => Math.hypot(...p))
  expect(Math.max(...radios)).toBeLessThan(1.2)
})

it('el muro exterior se abre en los caminos', () => {
  const tramos = (glorieta.elevadas ?? []).filter((e) => e.tipo === 'rocaosc' && e.height === 0.55)
  expect(tramos).toHaveLength(4)
})
