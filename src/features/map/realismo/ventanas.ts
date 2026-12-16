/**
 * Ventanas decorativas de las capas propias (no son las reales de cada edificio): varios modelos, siempre
 * completas y centradas en su muro, en pisos de 3 m. De lejos se funden en su promedio para que no parpadeen.
 */
export const VENTANAS_GLSL = `
// Ancho, alto, antepecho y separación en metros: cuadrada, vertical, apaisada, ventanal y en pareja.
const vec4 VENTANAS[5] = vec4[5](vec4(1.2,1.2,1.0,2.7), vec4(0.85,1.75,0.65,2.3), vec4(2.2,0.95,1.25,3.4),
  vec4(2.0,2.05,0.5,3.9), vec4(0.7,1.4,0.95,3.3));
// p: metros a lo largo del muro y en altura. px: lo que cambia p de un píxel al siguiente.
float ventana(vec2 p, float largo, float margen, float pisos, int estilo, vec2 px) {
  vec4 v = VENTANAS[estilo];
  float par = estilo == 4 ? 0.525 : 0.0;
  float ocupa = v.x + 2.0 * par;
  float n = floor((largo - 2.0 * margen) / v.w);
  if (n < 1.0) n = step(ocupa + 2.0 * margen, largo);
  float piso = floor(p.y / 3.0);
  if (n < 1.0 || piso >= pisos) return 0.0;
  float x = p.x - (largo - n * v.w) * 0.5;
  float hueco = floor(x / v.w);
  if (hueco < 0.0 || hueco >= n) return 0.0;
  x = abs(x - (hueco + 0.5) * v.w);
  if (par > 0.0) x = abs(x - par);
  float z = abs(p.y - piso * 3.0 - v.z - v.y * 0.5);
  float c = clamp((v.x * 0.5 - x) / px.x + 0.5, 0.0, 1.0) * clamp((v.y * 0.5 - z) / px.y + 0.5, 0.0, 1.0);
  float promedio = v.x * v.y * (estilo == 4 ? 2.0 : 1.0) / (v.w * 3.0);
  return mix(c, promedio, clamp((max(px.x, px.y) - 0.7) / 0.7, 0.0, 1.0));
}`

/**
 * Posición a lo largo del muro y largo del muro de cada vértice de la malla de edificios, calculados al cargar
 * para no engordar la descarga. Cada muro son seis vértices seguidos (A0 B0 B1, A0 B1 A1) y la azotea se
 * reconoce porque su normal mira arriba.
 */
export function muros(pos: Float32Array, nrm: Int8Array): Float32Array {
  const n = pos.length / 3
  const out = new Float32Array(n * 2)
  for (let i = 0; i + 5 < n; i++) {
    if (nrm[i * 4 + 2] === 127) continue
    const largo = Math.hypot(
      (pos[i * 3 + 3] ?? 0) - (pos[i * 3] ?? 0),
      (pos[i * 3 + 4] ?? 0) - (pos[i * 3 + 1] ?? 0),
    )
    ;[0, 1, 1, 0, 1, 0].forEach((fin, k) => {
      out[(i + k) * 2] = fin * largo
      out[(i + k) * 2 + 1] = largo
    })
    i += 5
  }
  return out
}
