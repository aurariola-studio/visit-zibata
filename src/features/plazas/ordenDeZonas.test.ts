import { describe, expect, it } from 'vitest'
import { lugaresPorZona, ordenDeZonas } from './ordenDeZonas.ts'

const zona = (id: string) => ({ plaza: { id } })

describe('ordenDeZonas', () => {
  it('pone cada zona donde queda su primer lugar', () => {
    const zonas = [zona('grande'), zona('chica'), zona('punto')]
    const ordenados = [
      { plazaId: 'punto' },
      { plazaId: 'grande' },
      { plazaId: 'grande' },
      { plazaId: 'chica' },
    ]
    expect(ordenDeZonas(zonas, ordenados).map((z) => z.plaza.id)).toEqual([
      'punto',
      'grande',
      'chica',
    ])
  })

  it('una zona sin lugares no desaparece: va al final, en su orden', () => {
    const zonas = [zona('vacia'), zona('grande'), zona('otra-vacia')]
    expect(ordenDeZonas(zonas, [{ plazaId: 'grande' }]).map((z) => z.plaza.id)).toEqual([
      'grande',
      'vacia',
      'otra-vacia',
    ])
  })

  it('con la lista en el orden de entrada no mueve nada', () => {
    const zonas = [zona('a'), zona('b'), zona('c')]
    const entrada = lugaresPorZona(zonas, (id) => [{ plazaId: id }, { plazaId: id }])
    expect(ordenDeZonas(zonas, entrada)).toEqual(zonas)
  })
})
