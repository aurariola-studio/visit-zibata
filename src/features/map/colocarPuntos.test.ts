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
    expect(colocar([punto()], 15).get('uno')).toBe('pin')
    expect(colocar([punto()], 16).get('uno')).toBe('derecha')
  })

  it('el pin de la etapa intermedia es más chico: cabe donde el completo ya no', () => {
    // El completo (32 + pico y globo) llegaría hasta y = 353; el pequeño (24 + pico) solo hasta 370.
    const rozando = { left: 150, right: 250, top: 330, bottom: 360 }
    expect(colocar([punto()], 15, [rozando]).get('uno')).toBe('pin')
    expect(colocar([punto()], 15.6, [rozando]).get('uno')).toBe('abajo-derecha')
  })

  it('pasan a tener nombre escalonados: el de posición 0 desde 15,3 y el de posición 1 desde 15,7', () => {
    const primero = punto({ id: 'a', x: 100, posicion: 0 })
    const ultimo = punto({ id: 'b', x: 300, posicion: 1 })
    const en = (zoom: number) => colocar([primero, ultimo], zoom)
    expect(en(15.29).get('a')).toBe('pin')
    expect(en(15.3).get('a')).toBe('derecha')
    expect(en(15.5).get('b')).toBe('pin')
    expect(en(15.7).get('b')).toBe('derecha')
    // Sin vaivén: el mismo zoom da lo mismo vengas de donde vengas.
    const subiendo = [15.2, 15.4, 15.6].map((z) => [...en(z)])
    const bajando = [15.6, 15.4, 15.2].map((z) => [...en(z)]).reverse()
    expect(bajando).toEqual(subiendo)
  })

  it('el nombre busca el lado libre: derecha, izquierda y debajo', () => {
    const aLaDerecha = { left: 250, right: 350, top: 340, bottom: 400 }
    expect(colocar([punto()], 16, [aLaDerecha]).get('uno')).toBe('izquierda')
    // Una zona justo encima, de lado a lado: solo queda colgar, y el pin tampoco cabe arriba.
    const encima = { left: 0, right: 400, top: 340, bottom: 380 }
    expect(colocar([punto()], 16, [encima]).get('uno')).toBe('abajo-derecha')
  })

  it('manda la zona: el punto encimado baja a círculo y, si ni así cabe, no se ve', () => {
    const sobreElPin = { left: 150, right: 250, top: 350, bottom: 387 }
    expect(colocar([punto()], 15, [sobreElPin]).get('uno')).toBe('circulo')
    const sobreElPunto = { left: 150, right: 250, top: 380, bottom: 420 }
    expect(colocar([punto()], 15, [sobreElPunto]).get('uno')).toBe('oculto')
  })

  it('en la vista completa el círculo se queda en su sitio, por debajo de la zona', () => {
    const sobreElPunto = { left: 150, right: 250, top: 380, bottom: 420 }
    expect(colocar([punto()], 13, [sobreElPunto]).get('uno')).toBe('circulo')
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
