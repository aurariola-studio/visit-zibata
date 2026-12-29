/** Ejecuta `fn` en la tarea siguiente al pintado, para que no retrase la respuesta a un toque. Devuelve cómo cancelarlo. */
export function despuesDePintar(fn: () => void): () => void {
  let espera = 0
  const cuadro = requestAnimationFrame(() => {
    espera = window.setTimeout(fn)
  })
  return () => {
    cancelAnimationFrame(cuadro)
    window.clearTimeout(espera)
  }
}
