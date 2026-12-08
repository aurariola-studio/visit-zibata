import type { LucideProps } from 'lucide-react'
import { type ComponentType, type ReactNode, useId } from 'react'
import { GROSOR } from './grosor.ts'

export type IconComponent = ComponentType<LucideProps>

/** Icono propio con la misma geometría de trazo que Lucide (24×24, trazo redondeado). */
export function custom(children: ReactNode): IconComponent {
  return function CustomIcon({
    size = 24,
    color = 'currentColor',
    absoluteStrokeWidth: _,
    // El grosor es el del dibujo (`GROSOR`), pase lo que pase quien lo usa.
    strokeWidth: _grosor,
    ...rest
  }) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={GROSOR}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
      >
        {children}
      </svg>
    )
  }
}

/**
 * Icono de trazo dibujado en una caja de 48 (Icon Park, trazo de 4): se encoge a la caja de 24 y el trazo del grupo
 * se duplica para que, ya encogido, mida `GROSOR` como todo lo demás.
 */
export function custom48(children: ReactNode): IconComponent {
  return custom(
    <g transform="scale(.5)" strokeWidth={GROSOR * 2}>
      {children}
    </g>,
  )
}

/**
 * Icono relleno (Material Design Icons y Material Symbols): las siluetas de esas familias
 * no se dibujan con trazo, así que llevan `fill` y no `stroke`. Con `size` y `color` se comporta
 * igual que `custom`. `ajuste` lleva sus líneas a `GROSOR`, en unidades de 24: si es positivo añade un contorno del
 * mismo color (dibujos de trazo fino, como los de Fluent Emoji) y si es negativo les quita el borde con una máscara
 * (los de Material, que vienen a 2). La máscara lleva un id por copia, como en `conInsignia`.
 */
export function solid(children: ReactNode, viewBox = '0 0 24 24', ajuste = 0): IconComponent {
  const [x, y, ancho, alto] = viewBox.split(' ').map(Number)
  const trazo = (Math.abs(ajuste) * (ancho ?? 24)) / 24
  const contorno = ajuste > 0 ? { strokeWidth: trazo, strokeLinejoin: 'round' as const } : {}
  return function SolidIcon({
    size = 24,
    color = 'currentColor',
    absoluteStrokeWidth: _,
    // Quien llama no decide el grosor: es el del dibujo.
    strokeWidth: _grosor,
    ...rest
  }) {
    const id = `filo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={viewBox}
        fill={color}
        stroke={ajuste > 0 ? color : undefined}
        {...contorno}
        aria-hidden="true"
        {...rest}
      >
        {ajuste < 0 ? (
          <>
            <mask id={id} maskUnits="userSpaceOnUse" x={x} y={y} width={ancho} height={alto}>
              <rect x={x} y={y} width={ancho} height={alto} fill="#fff" />
              <g fill="none" stroke="#000" strokeWidth={trazo}>
                {children}
              </g>
            </mask>
            <g mask={`url(#${id})`}>{children}</g>
          </>
        ) : (
          children
        )}
      </svg>
    )
  }
}

/**
 * Mascota con una insignia (la cruz, el hospital) que muerde su esquina: la línea de la mascota se corta alrededor
 * de la silueta de la insignia con un hueco parejo, sin fondo, así que la mascota se ve entera y las dos piezas se
 * leen como una sola. Todo va con el mismo trazo (`GROSOR`), y la mascota escalada lo compensa en su grupo. `mascota` es la mascota ya escalada y colocada, `corte`
 * es la silueta de la insignia más su hueco (se pinta negra en una máscara) e `insignia` es su dibujo.
 *
 * La máscara necesita un id propio por copia: el mismo icono sale varias veces en una página (píldora, tarjetas,
 * panel de escritorio y hoja móvil) y con un id fijo todos los `url(#...)` apuntarían al primero que haya, que puede
 * estar en un contenedor oculto. `useId` da un id por instancia; se le quitan los signos que `url(#...)` no admite.
 */
export function conInsignia(
  mascota: ReactNode,
  corte: ReactNode,
  insignia: ReactNode,
): IconComponent {
  return function ConInsignia({
    size = 24,
    color = 'currentColor',
    absoluteStrokeWidth: _,
    strokeWidth: _grosor,
    ...rest
  }) {
    const id = `corte-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={GROSOR}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
      >
        <defs>
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
            <rect width="24" height="24" fill="#fff" stroke="none" />
            <g fill="#000" stroke="none">
              {corte}
            </g>
          </mask>
        </defs>
        <g mask={`url(#${id})`}>{mascota}</g>
        {insignia}
      </svg>
    )
  }
}
