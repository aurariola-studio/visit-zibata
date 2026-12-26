import { DAY_KEYS } from '../../data/rules.ts'
import { type Locale, t } from '../../i18n/index.ts'
import { type EstadoLugar, estadoConHorario } from '../../lib/estado.ts'
import { formatMinutes, parseTimeRange, type ZonedMoment } from '../../lib/hours.ts'
import type { DayKey, Hours, PlaceSummary } from '../../types/domain.ts'

export interface EtiquetaDeEstado {
  estado: EstadoLugar
  texto: string
}

/**
 * El nombre del día en la lengua de la interfaz, como lo da la lengua ("lunes", "Monday"). Sale de
 * `Intl` y no de una tabla para que la minúscula del español ("abre el lunes") no se parta en dos
 * listas de textos.
 */
function nombreDelDia(day: DayKey, idioma: Locale): string {
  // El 1 de enero de 2024 fue lunes y DAY_KEYS empieza en lunes.
  const fecha = new Date(Date.UTC(2024, 0, 1 + DAY_KEYS.indexOf(day)))
  return new Intl.DateTimeFormat(idioma, { weekday: 'long', timeZone: 'UTC' }).format(fecha)
}

/**
 * Un local con aviso (cita, clases, acceso de pago) pero sin ningún día publicado no está "sin
 * horario": lo que sí se sabe es cómo se entra, y la ficha lo dice. Decir "Sin horario" contradeciría
 * la ficha.
 */
function avisoDe(place: PlaceSummary): string | null {
  if (place.hours?.byClasses) return t('estado.byClasses')
  if (place.hours?.byAppointment) return t('estado.byAppointment')
  if (place.hours?.paidAccess) return t('estado.paidAccess')
  return null
}

/**
 * Un tramo que acaba a las 24:00 no siempre cierra: si el día siguiente abre a las 00:00, sigue abierto, y
 * decir "hasta 00:00" a las 23:50 mandaría a alguien a una puerta que no se cierra (ocho locales abren las
 * 24 horas). Devuelve a qué hora cierra de verdad, o `null` si sigue de corrido (se dice "24 horas").
 *
 * shortcut: un encadenado de varios días que acaba antes de cumplir la semana también dice 24 horas; ningún
 * local lo tiene, y habría que nombrar el día de cierre si aparece uno.
 */
function cierreDeCorrido(hours: Hours, hoy: DayKey): string | null {
  let dia = hoy
  for (let i = 0; i < DAY_KEYS.length; i++) {
    dia = DAY_KEYS[(DAY_KEYS.indexOf(dia) + 1) % DAY_KEYS.length] as DayKey
    const sigue = hours[dia]
      ?.map(parseTimeRange)
      .find((rango) => rango !== null && rango.start === 0)
    if (!sigue) return i === 0 ? '00:00' : null
    if (sigue.end !== 24 * 60) return formatMinutes(sigue.end)
  }
  return null
}

/**
 * La fila de estado de una tarjeta: el estado y, cuando sirve, la hora que importa (a qué hora cierra o
 * cuándo vuelve a abrir). Todo en texto, porque el color solo refuerza y no se puede depender de él.
 */
export function etiquetaDeEstado(
  place: PlaceSummary,
  now: ZonedMoment,
  idioma: Locale,
): EtiquetaDeEstado {
  const { estado, horario: status } = estadoConHorario(place, now)
  if (estado === 'temporal') return { estado, texto: t('estado.temporal') }

  if (status.state === 'open') {
    const cierre =
      status.closesAt === '00:00' && place.hours
        ? cierreDeCorrido(place.hours, now.day)
        : status.closesAt
    return { estado, texto: cierre ? t('estado.open', { time: cierre }) : t('estado.open24') }
  }
  if (status.state === 'closed') {
    const abre = status.opensAt
    if (!abre) return { estado, texto: t('estado.closed') }
    const manana = DAY_KEYS[(DAY_KEYS.indexOf(now.day) + 1) % DAY_KEYS.length]
    const time = abre.time
    // El mismo día de la semana con una hora que ya pasó es dentro de una semana: se nombra el día.
    const [h, m] = time.split(':').map(Number) as [number, number]
    if (abre.day === now.day && h * 60 + m > now.minutes) {
      return { estado, texto: t('estado.closedToday', { time }) }
    }
    if (abre.day === manana) return { estado, texto: t('estado.closedTomorrow', { time }) }
    return { estado, texto: t('estado.closedDay', { day: nombreDelDia(abre.day, idioma), time }) }
  }
  return { estado, texto: avisoDe(place) ?? t('estado.unknown') }
}
