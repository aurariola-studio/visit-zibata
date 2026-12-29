import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { conPremultiplicadoRapido, ORIGINAL } from './premultiplicar.ts'

const codigo = readFileSync('node_modules/maplibre-gl/dist/maplibre-gl-shared.mjs', 'utf8')

type Premultiplicar = (datos: Uint8Array) => Uint8Array
const funcion = (fuente: string): Premultiplicar => new Function(`return ${fuente}`)()

describe('premultiplicado rápido', () => {
  it('da los mismos bytes que MapLibre con cada color y cada alfa', () => {
    const original = codigo.match(ORIGINAL)?.[0] ?? ''
    const cambiado = conPremultiplicadoRapido(codigo)
    const desde = codigo.indexOf(original)
    const nuevo = cambiado.slice(desde, cambiado.length - (codigo.length - desde - original.length))
    const datos = new Uint8Array(256 * 256 * 4)
    for (let c = 0; c < 256; c++)
      for (let a = 0; a < 256; a++) datos.set([c, 255 - c, (c * 7) % 256, a], (c * 256 + a) * 4)

    expect(nuevo).not.toBe(original)
    expect(Buffer.from(funcion(nuevo)(datos)).equals(funcion(original)(datos))).toBe(true)
  })

  it('falla si MapLibre deja de tener esa función', () => {
    expect(() => conPremultiplicadoRapido('function x(){}')).toThrow()
  })
})
