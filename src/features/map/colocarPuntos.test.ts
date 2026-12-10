import { describe, expect, it } from 'vitest'
import { type Caja, circuloPisa, colocarPuntos, type PorColocar } from './colocarPuntos.ts'
import { ZOOM_PIN } from './pinDims.ts'

const VISTA: Caja = { left: 0, right: 400, top: 0, bottom: 800 }
const COMPACTO = ZOOM_PIN
const punto = (extra: Partial<PorColocar> = {}): PorColocar => ({
  id: 'uno',
  x: 200,
  y: 400,
  ancho: 90,
  elegido: false,
  ...extra,
})
const colocar = (puntos: PorColocar[], zoom: number, zonas: Caja[] = []) =>
  colocarPuntos(puntos, zonas, zoom, VISTA, COMPACTO)

describe('colocación de los puntos de interés', () => {
  it('círculo en la vista completa, pin en la intermedia y con nombre de cerca', () => {
    expect(colocar([punto()], 13).get('uno')).toBe('circulo')
    expect(colocar([punto()], 14.5).get('uno')).toBe('pin')
    expect(colocar([punto()], 16).get('uno')).toBe('derecha')
  })

  it('el pin de la etapa intermedia es más chico: cabe donde el completo ya no', () => {
    // El completo (32 + pico y globo) llegaría hasta y = 353; el pequeño (24 + pico) solo hasta 370.
    const rozando = { left: 150, right: 250, top: 330, bottom: 360 }
    expect(colocar([punto()], 14.5, [rozando]).get('uno')).toBe('pin')
    // Ya completo el pin no cabe sobre el punto, pero no desaparece: cuelga por debajo.
    expect(colocar([punto()], 15.5, [rozando]).get('uno')).toBe('abajo-derecha')
  })

  it('pasan a tener nombre escalonados: el de posición 0 desde 14,7 y el de posición 1 desde 15,1', () => {
    const primero = punto({ id: 'a', x: 100, posicion: 0 })
    const ultimo = punto({ id: 'b', x: 300, posicion: 1 })
    const en = (zoom: number) => colocar([primero, ultimo], zoom)
    expect(en(14.69).get('a')).toBe('pin')
    expect(en(14.7).get('a')).toBe('derecha')
    expect(en(14.9).get('b')).toBe('pin')
    expect(en(15.1).get('b')).toBe('derecha')
    // Sin vaivén: el mismo zoom da lo mismo vengas de donde vengas.
    const subiendo = [14.6, 14.8, 15.0].map((z) => [...en(z)])
    const bajando = [15.0, 14.8, 14.6].map((z) => [...en(z)]).reverse()
    expect(bajando).toEqual(subiendo)
  })

  it('con filtro, el que tiene resultados sube un escalón y el que no baja', () => {
    const en = (cumple: boolean, zoom: number) => colocar([punto({ cumple })], zoom).get('uno')
    // De lejos: pin el que cumple, círculo el que no.
    expect(en(true, 13)).toBe('pin')
    expect(en(false, 13)).toBe('circulo')
    expect(en(false, 14.5)).toBe('circulo')
    // De cerca: con nombre el que cumple, pin sin nombre el que no.
    expect(en(true, 16)).toBe('derecha')
    expect(en(false, 16)).toBe('pin')
  })

  it('con filtro, entre dos encimados se queda el que tiene resultados', () => {
    const modos = colocar(
      [punto({ id: 'no', cumple: false }), punto({ id: 'si', cumple: true })],
      16,
    )
    expect(modos.get('si')).toBe('derecha')
    expect(modos.get('no')).toBe('oculto')
  })

  it('el nombre busca el lado libre: derecha, izquierda y debajo', () => {
    const aLaDerecha = { left: 250, right: 350, top: 340, bottom: 400 }
    expect(colocar([punto()], 16, [aLaDerecha]).get('uno')).toBe('izquierda')
    // Zonas a los dos lados del pin, a la altura del nombre: solo queda colgar por debajo.
    const aAmbosLados = [
      { left: 0, right: 170, top: 340, bottom: 380 },
      { left: 230, right: 400, top: 340, bottom: 380 },
    ]
    expect(colocar([punto()], 16, aAmbosLados).get('uno')).toBe('abajo-derecha')
    // Y una zona justo encima, de lado a lado: el pin ni cabe, pero el nombre cuelga por debajo; solo si la zona cubre el punto no se ve.
    const encima = { left: 0, right: 400, top: 340, bottom: 380 }
    expect(colocar([punto()], 16, [encima]).get('uno')).toBe('abajo-derecha')
    const taparia = { left: 0, right: 400, top: 340, bottom: 420 }
    expect(colocar([punto()], 16, [taparia]).get('uno')).toBe('oculto')
  })

  it('manda la zona: el punto que ella cubre no se ve; el que solo roza el pin se queda', () => {
    const sobreElPin = { left: 150, right: 250, top: 350, bottom: 387 }
    expect(colocar([punto()], 15, [sobreElPin]).get('uno')).not.toBe('oculto')
    const sobreElPunto = { left: 150, right: 250, top: 380, bottom: 420 }
    expect(colocar([punto()], 15, [sobreElPunto]).get('uno')).toBe('oculto')
  })

  it('en la vista completa el círculo que pisa el área de toque de una zona no se dibuja', () => {
    const sobreElPunto = { left: 150, right: 250, top: 380, bottom: 420 }
    expect(colocar([punto()], 13, [sobreElPunto]).get('uno')).toBe('oculto')
    // Con la zona lejos, el círculo sigue en su sitio.
    expect(colocar([punto()], 13, [{ left: 0, right: 40, top: 0, bottom: 40 }]).get('uno')).toBe(
      'circulo',
    )
    expect(circuloPisa(punto(), [sobreElPunto])).toBe(true)
    expect(circuloPisa(punto({ y: 500 }), [sobreElPunto])).toBe(false)
  })

  it('de dos puntos encimados se ve uno, y ningún nombre tapa a otro punto', () => {
    const juntos = [punto(), punto({ id: 'dos', x: 203 })]
    expect([...colocar(juntos, 13).values()]).toEqual(['circulo', 'oculto'])
    const cercanos = colocar([punto(), punto({ id: 'dos', x: 260 })], 16)
    expect(cercanos.get('uno')).toBe('izquierda')
    expect(cercanos.get('dos')).toBe('derecha')
  })

  it('un punto fuera de la vista no se dibuja a ninguna distancia', () => {
    for (const zoom of [13, 15, 16]) {
      expect(colocar([punto({ x: 900 })], zoom).get('uno')).toBe('oculto')
    }
  })

  it('el elegido junto al borde saca el nombre hacia el lado que cabe, aunque una zona lo ocupe', () => {
    const todo = { left: 0, right: 400, top: 0, bottom: 800 }
    expect(colocar([punto({ x: 360, elegido: true })], 16, [todo]).get('uno')).toBe('izquierda')
  })

  it('el elegido lleva nombre a cualquier distancia, aunque no haya sitio', () => {
    expect(colocar([punto({ elegido: true })], 13).get('uno')).toBe('derecha')
    const todo = { left: 0, right: 400, top: 0, bottom: 800 }
    expect(colocar([punto({ elegido: true })], 13, [todo]).get('uno')).toBe('derecha')
  })
})

describe('sitio ocupado por los puntos', () => {
  it('devuelve la caja de cada punto dibujado y ninguna de uno oculto', () => {
    const ocupadas: Caja[] = []
    const encima = { left: 0, right: 400, top: 340, bottom: 420 }
    colocarPuntos(
      [punto({ id: 'a' }), punto({ id: 'b', x: 300 })],
      [encima],
      16,
      VISTA,
      COMPACTO,
      ocupadas,
    )
    // El primero queda oculto bajo la zona; el segundo, a 300, también (la zona va de lado a lado): no hay cajas.
    expect(ocupadas).toHaveLength(0)
    colocarPuntos(
      [punto({ id: 'a' }), punto({ id: 'b', x: 300, y: 600 })],
      [],
      16,
      VISTA,
      COMPACTO,
      ocupadas,
    )
    expect(ocupadas).toHaveLength(2)
  })
})

describe('escala de los pines', () => {
  it('con una escala mayor el sitio ocupado crece y el reparto cuenta con él', () => {
    const alto = (escala: number) => {
      const ocupadas: Caja[] = []
      colocarPuntos([punto()], [], 14.5, VISTA, COMPACTO, ocupadas, escala)
      const caja = ocupadas[0] as Caja
      return caja.bottom - caja.top
    }
    expect(alto(1.5)).toBeGreaterThan(alto(1) * 1.3)
    // Una zona que a escala 1 deja sitio ya no lo deja a 1,5.
    const rozando = { left: 150, right: 250, top: 330, bottom: 360 }
    expect(colocar([punto()], 14.5, [rozando]).get('uno')).toBe('pin')
    expect(
      colocarPuntos([punto()], [rozando], 14.5, VISTA, COMPACTO, undefined, 1.5).get('uno'),
    ).toBe('circulo')
  })
})
