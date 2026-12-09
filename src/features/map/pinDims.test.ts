import { describe, expect, it } from 'vitest'
import {
  etapaDe,
  PIN,
  PIN_CHICO,
  PIN_VARS,
  pinVars,
  posicionDeId,
  umbralDe,
  ZOOM_COMPLETO_PRIMERO,
  ZOOM_COMPLETO_ULTIMO,
  ZOOM_NOMBRE,
  ZOOM_PIN,
} from './pinDims.ts'

describe('pinDims', () => {
  it('las variables CSS dicen lo mismo que los números que leen los dos repartos de sitio', () => {
    expect(PIN_VARS['--pin-cuerpo']).toBe(`${PIN.cuerpo}px`)
    expect(PIN_VARS['--pin-pico']).toBe(`${PIN.pico}px`)
    expect(PIN_VARS['--pin-icono']).toBe(`${PIN.icono}px`)
    expect(PIN_VARS['--pin-circulo']).toBe(`${PIN.circulo}px`)
    expect(PIN_VARS['--pin-toque']).toBe(`${PIN.toque}px`)
    expect(PIN_VARS['--pin-insignia-ancho']).toBe(`${PIN.insignia.ancho}px`)
    expect(PIN_VARS['--pin-insignia-alto']).toBe(`${PIN.insignia.alto}px`)
  })

  it('el área pulsable del círculo no baja de los 24 px de WCAG 2.2 AA', () => {
    expect(PIN.toque).toBeGreaterThanOrEqual(24)
    expect(PIN.toque).toBeGreaterThanOrEqual(PIN.circulo)
  })

  it('la escalera sube de círculo a pin pequeño y a pin completo, sin saltarse ninguna etapa', () => {
    expect(etapaDe(ZOOM_PIN - 0.01)).toBe('circulo')
    expect(etapaDe(ZOOM_PIN)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE - 0.01)).toBe('chico')
    expect(etapaDe(ZOOM_NOMBRE)).toBe('completo')
  })

  it('el pin pequeño es de verdad más chico y sus variables CSS dicen lo mismo que sus números', () => {
    const v = pinVars('chico')
    expect(v['--pin-cuerpo']).toBe(`${PIN_CHICO.cuerpo}px`)
    expect(v['--pin-icono']).toBe(`${PIN_CHICO.icono}px`)
    expect(PIN_CHICO.cuerpo).toBeLessThan(PIN.cuerpo)
    // Que el salto del círculo al pin pequeño no pase de 2 veces su ancho.
    expect(PIN_CHICO.cuerpo / PIN.circulo).toBeLessThanOrEqual(2)
    expect(PIN_CHICO.toque).toBeGreaterThanOrEqual(24)
  })

  it('el umbral de cada marcador es fijo y cae entre el primero y el último, con la posición media en ZOOM_NOMBRE', () => {
    expect(umbralDe(0)).toBeCloseTo(ZOOM_COMPLETO_PRIMERO)
    expect(umbralDe(1)).toBeCloseTo(ZOOM_COMPLETO_ULTIMO)
    expect(umbralDe(0.5)).toBeCloseTo(ZOOM_NOMBRE)
    // La que más locales tiene pasa antes y la que menos, después.
    expect(etapaDe(14.8, 0)).toBe('completo')
    expect(etapaDe(14.8, 1)).toBe('chico')
    expect(etapaDe(15.09, 1)).toBe('chico')
    expect(etapaDe(15.1, 1)).toBe('completo')
  })

  it('no hay vaivén: la etapa depende solo del zoom, así que acercando y alejando por el mismo zoom sale lo mismo', () => {
    const subiendo: string[] = []
    const bajando: string[] = []
    const zooms = Array.from({ length: 61 }, (_, i) => 14.6 + i * 0.01)
    for (const z of zooms) subiendo.push(etapaDe(z, 0.3))
    for (const z of [...zooms].reverse()) bajando.unshift(etapaDe(z, 0.3))
    expect(bajando).toEqual(subiendo)
    // Y cambia una sola vez de pequeño a completo.
    expect(subiendo.filter((e, i) => e !== subiendo[i - 1]).length).toBeLessThanOrEqual(2)
  })

  it('de lejos todos son círculo, vayan por el escalón que vayan', () => {
    for (const p of [0, 0.5, 1]) expect(etapaDe(ZOOM_PIN - 0.01, p)).toBe('circulo')
  })

  it('la posición por id es estable, está entre 0 y 1 y reparte', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `punto-${i}`)
    const ps = ids.map(posicionDeId)
    expect(ps.every((p) => p >= 0 && p <= 1)).toBe(true)
    expect(posicionDeId('a')).toBe(posicionDeId('a'))
    // Repartidas: ningún cuarto del recorrido se queda vacío.
    for (const [a, b] of [
      [0, 0.25],
      [0.25, 0.5],
      [0.5, 0.75],
      [0.75, 1.01],
    ] as const) {
      expect(ps.filter((p) => p >= a && p < b).length).toBeGreaterThan(20)
    }
  })
})
