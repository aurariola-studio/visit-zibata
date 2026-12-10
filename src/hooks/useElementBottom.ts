import { type RefObject, useEffect, useState } from 'react'

/**
 * Borde inferior (en px desde arriba de la ventana) de un elemento, actualizado cuando cambia su tamaño.
 * Sirve para reservar al mapa exactamente el espacio que ocupa la barra superior, que crece al aparecer
 * filas (resumen de filtros, avisos) o al pasar a dos líneas en pantallas estrechas.
 */
export function useElementBottom(ref: RefObject<HTMLElement | null>, fallback: number): number {
  return useMedida(ref, bordeInferior, fallback)
}

/** Lo que la barra superior crece cuando los interruptores bajan de renglón, porque el nombre elegido es largo. */
export function useSegundoRenglon(ref: RefObject<HTMLElement | null>): number {
  return useMedida(ref, segundoRenglon, 0)
}

const bordeInferior = (element: HTMLElement) => element.getBoundingClientRect().bottom

function segundoRenglon(element: HTMLElement) {
  const zona = element.querySelector<HTMLElement>('[data-zona]')
  const abajo = element.querySelector<HTMLElement>('[data-condiciones]')
  if (!zona || !abajo || abajo.offsetTop < zona.offsetTop + zona.offsetHeight) return 0
  return abajo.offsetTop - zona.offsetTop
}

/** `leer` va fuera del componente: si cambiara en cada render, el observador se rehacería siempre. */
function useMedida(
  ref: RefObject<HTMLElement | null>,
  leer: (element: HTMLElement) => number,
  fallback: number,
): number {
  const [valor, setValor] = useState(fallback)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setValor(Math.round(leer(element)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [ref, leer])
  return valor
}
