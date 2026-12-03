/**
 * Una pestaña abierta durante una publicación pide fragmentos que ya no existen, y el navegador no reintenta un
 * `import()` fallido. Solo se recarga si el documento publicado ya pide otro archivo de entrada, así que sin red
 * o ante un fallo pasajero no pasa nada, y no hay forma de entrar en bucle.
 */
export async function recargarSiHayVersionNueva(): Promise<void> {
  const entrada = document.querySelector('script[type="module"][src]')?.getAttribute('src')
  if (!entrada) return
  const respuesta = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
  if (respuesta.ok && !(await respuesta.text()).includes(entrada)) window.location.reload()
}
