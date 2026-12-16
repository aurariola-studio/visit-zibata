import { expect, it } from 'vitest'
import { RADIO_DE_LA_ISLA_M, sitiosDeMacizos, sitiosDeMatorral } from './esculturas.ts'

const CENTRO: [number, number] = [-100.3354, 20.6767]
const desde = ([lng, lat]: number[]): [number, number] => [
  ((lng ?? 0) - CENTRO[0]) * 104_200,
  ((lat ?? 0) - CENTRO[1]) * 110_600,
]

it('los arbustos quedan dentro de la isla, separados de la escultura y son deterministas', () => {
  const macizos = sitiosDeMacizos(CENTRO)
  const matorral = sitiosDeMatorral(CENTRO)
  for (const sitio of [...macizos, ...matorral]) {
    const m = Math.hypot(...desde(sitio))
    expect(m).toBeGreaterThan(8)
    expect(m).toBeLessThan(RADIO_DE_LA_ISLA_M - 1)
  }
  // Los dos macizos, uno al noreste y otro al sur, pesan parecido.
  const norte = macizos.filter((sitio) => desde(sitio)[1] > 0).length
  expect(Math.abs(2 * norte - macizos.length)).toBeLessThan(macizos.length * 0.2)
  expect(matorral.length).toBeLessThan(macizos.length / 4)
  expect(sitiosDeMacizos(CENTRO)).toEqual(macizos)
})
