import { describe, expect, it } from 'vitest'
import { muros } from './ventanas.ts'
import { mallaDeZonas } from './zonasLayer.ts'

describe('ventanas de las capas propias', () => {
  it('mide cada muro desde su inicio y deja la azotea en cero', () => {
    // Un muro de 5 m (A0 B0 B1, A0 B1 A1) y un triángulo de azotea.
    const pos = new Float32Array([
      0, 0, 0, 3, 4, 0, 3, 4, 3, 0, 0, 0, 3, 4, 3, 0, 0, 3, 0, 0, 3, 3, 4, 3, 0, 4, 3,
    ])
    const nrm = new Int8Array(9 * 4)
    for (let i = 6; i < 9; i++) nrm[i * 4 + 2] = 127
    expect([...muros(pos, nrm)]).toEqual([0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 0, 5, 0, 0, 0, 0, 0, 0])
  })

  const cuadro = (height: number, plazaId: string) => ({
    properties: { plazaId, height },
    geometry: {
      coordinates: [
        [
          [-100.32, 20.68],
          [-100.3199, 20.68],
          [-100.3199, 20.6801],
          [-100.32, 20.6801],
          [-100.32, 20.68],
        ] as [number, number][],
      ],
    },
  })

  it('viste muros y food trucks, raya las canchas y salta las zonas sin color', () => {
    const { zonas, muros, canchas, datos } = mallaDeZonas([
      cuadro(8, 'condesa'),
      cuadro(2.7, 'foodtrucks-pickleball'),
      cuadro(0.8, 'intercepta'),
      cuadro(8, 'xenica'),
    ])
    expect(zonas).toEqual(['condesa', 'foodtrucks-pickleball', 'intercepta'])
    // Cuatro muros de seis vértices por cada volumen y una tapa de seis por cancha.
    expect(muros).toBe(48)
    expect(canchas).toBe(6)
    expect(datos.length / 11).toBe(54)
  })
})
