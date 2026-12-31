import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '../../i18n/index.ts'
import type { ZonedMoment } from '../../lib/hours.ts'
import { makePlace } from '../../test/fixtures.ts'
import { etiquetaDeEstado } from './estadoTexto.ts'

const viernesNoche: ZonedMoment = { day: 'fri', minutes: 22 * 60 + 30 } as ZonedMoment
const lunes: ZonedMoment = { day: 'mon', minutes: 9 * 60 } as ZonedMoment

const semana = (por: Partial<Record<string, string[]>>) => ({
  mon: [],
  tue: [],
  wed: [],
  thu: [],
  fri: [],
  sat: [],
  sun: [],
  ...por,
})

const lugar = (hours: ReturnType<typeof semana> | { byAppointment: true } | null) =>
  makePlace({ id: 'x', plazaId: 'plaza-sur', name: 'X', hours: hours as never })

describe('etiquetaDeEstado', () => {
  beforeEach(async () => {
    await setLocale('es')
  })

  it('abierto dice hasta qué hora', () => {
    const place = lugar(semana({ fri: ['09:00-23:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es')).toEqual({
      estado: 'open',
      texto: 'Abierto hasta 23:00',
    })
  })

  it('un local abierto pasada la medianoche dice a qué hora cierra del día siguiente', () => {
    const place = lugar(semana({ thu: ['18:00-02:00'], fri: ['18:00-02:00'] }))
    const sabadoMadrugada: ZonedMoment = { day: 'sat', minutes: 60 } as ZonedMoment
    expect(etiquetaDeEstado(place, sabadoMadrugada, 'es').texto).toBe('Abierto hasta 02:00')
  })

  it('cerrado que abre más tarde hoy lo dice con "hoy"', () => {
    const place = lugar(semana({ fri: ['23:45-23:59'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es').texto).toBe('Cerrado, abre hoy 23:45')
  })

  it('un local que abre solo un día no dice "hoy" cuando la hora de hoy ya pasó', () => {
    // El primer día que encuentra es el mismo viernes, pero de dentro de una semana.
    const place = lugar(semana({ fri: ['09:00-14:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es').texto).toBe('Cerrado, abre el viernes 09:00')
  })

  it('un local abierto las 24 horas no dice que cierra a medianoche', () => {
    const todo = ['00:00-24:00']
    const place = lugar(
      semana({ mon: todo, tue: todo, wed: todo, thu: todo, fri: todo, sat: todo, sun: todo }),
    )
    const casiMedianoche: ZonedMoment = { day: 'fri', minutes: 23 * 60 + 50 } as ZonedMoment
    expect(etiquetaDeEstado(place, casiMedianoche, 'es').texto).toBe('Abierto 24 horas')
  })

  it('un local que cierra a medianoche y no abre al día siguiente sí dice 00:00', () => {
    const place = lugar(semana({ fri: ['18:00-24:00'] }))
    const casiMedianoche: ZonedMoment = { day: 'fri', minutes: 23 * 60 + 50 } as ZonedMoment
    expect(etiquetaDeEstado(place, casiMedianoche, 'es').texto).toBe('Abierto hasta 00:00')
  })
  it('cerrado que abre mañana dice "mañana", y el sábado después del viernes también', () => {
    const place = lugar(semana({ sat: ['09:00-14:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es').texto).toBe('Cerrado, abre mañana 09:00')
  })

  it('cerrado que abre otro día nombra el día, en minúscula como lo escribe el español', () => {
    const place = lugar(semana({ mon: ['09:00-18:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es').texto).toBe('Cerrado, abre el lunes 09:00')
  })

  it('cerrado toda la semana solo dice "Cerrado": no hay hora que dar', () => {
    expect(etiquetaDeEstado(lugar(semana({})), lunes, 'es').texto).toBe('Cerrado')
  })

  it('un cierre a medianoche en punto se dice 00:00, nunca 24:00', () => {
    const place = lugar(semana({ fri: ['09:00-24:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'es').texto).toBe('Abierto hasta 00:00')
  })

  it('el cierre temporal manda sobre el horario', () => {
    const place = makePlace({
      id: 'o',
      plazaId: 'plaza-sur',
      name: 'O',
      hours: semana({ fri: ['09:00-23:00'] }) as never,
      cierre: { motivo: 'remodelacion', desde: '2026-10-09' },
    })
    expect(etiquetaDeEstado(place, viernesNoche, 'es')).toEqual({
      estado: 'temporal',
      texto: 'Cerrado temporalmente',
    })
  })

  it('sin horario dice "Sin horario", y con un aviso sin días dice cómo se entra', () => {
    expect(etiquetaDeEstado(lugar(null), lunes, 'es').texto).toBe('Sin horario')
    expect(etiquetaDeEstado(lugar({ byAppointment: true }), lunes, 'es')).toEqual({
      estado: 'unknown',
      texto: 'Con cita',
    })
  })

  it('en inglés las mismas frases, con el día como lo escribe el inglés', async () => {
    await setLocale('en')
    const place = lugar(semana({ mon: ['09:00-18:00'] }))
    expect(etiquetaDeEstado(place, viernesNoche, 'en').texto).toBe('Closed, opens Monday 09:00')
    expect(etiquetaDeEstado(lugar(null), lunes, 'en').texto).toBe('No hours')
  })

  it('la frase más larga del español no pasa de 32 letras (cabe entera a 320 px)', () => {
    // "Cerrado, abre el miércoles 09:00" es la peor: un nombre de día largo y dos palabras de más.
    const place = lugar(semana({ wed: ['09:00-18:00'] }))
    const texto = etiquetaDeEstado(place, viernesNoche, 'es').texto
    expect(texto).toBe('Cerrado, abre el miércoles 09:00')
    expect(texto.length).toBeLessThanOrEqual(32)
  })
})
