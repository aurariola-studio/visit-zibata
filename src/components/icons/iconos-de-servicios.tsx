/**
 * Los iconos de Servicios y de las categorías que le siguen (Entretenimiento y Fisioterapia, de Salud), en un
 * fragmento aparte, como los de Mascotas. `CategoryIcon` lo pide solo cuando se pinta uno de estos nombres (ver
 * `fragmentos.ts`): los iconos de sector (la campanilla, el boleto y el birrete) van en el registro general porque salen en
 * la primera pantalla, y el resto no hace falta hasta abrir el sector. Cada sector paga su peso en `iconosDeSectorJs`.
 */
import { Faucet } from 'lucide-react'
import { custom, custom48, type IconComponent, solid } from './dibujar.tsx'

/** Ambulancia de lado: la categoría Ambulancias y su giro. Tabler Icons `ambulance` (MIT). */
const Ambulancia = custom(
  <>
    <path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0m10 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
    <path d="M5 17H3V6a1 1 0 0 1 1-1h9v12m-4 0h6m4 0h2v-6h-8m0-5h5l3 5M6 10h4M8 8v4" />
  </>,
)

/** Cactus de dos brazos: la categoría Viveros y su giro. Phosphor `cactus` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const Cactus = solid(
  <path d="M216 208h-48v-24h4a68.07 68.07 0 0 0 68-68a28 28 0 0 0-56 0a12 12 0 0 1-12 12h-4V56a40 40 0 0 0-80 0v32h-4a12 12 0 0 1-12-12a28 28 0 0 0-56 0a68.07 68.07 0 0 0 68 68h4v64H40a8 8 0 0 0 0 16h176a8 8 0 0 0 0-16M96 128H84a52.06 52.06 0 0 1-52-52a12 12 0 0 1 24 0a28 28 0 0 0 28 28h12a8 8 0 0 0 8-8V56a24 24 0 0 1 48 0v80a8 8 0 0 0 8 8h12a28 28 0 0 0 28-28a12 12 0 0 1 24 0a52.06 52.06 0 0 1-52 52h-12a8 8 0 0 0-8 8v32h-48v-72a8 8 0 0 0-8-8" />,
  '0 0 256 256',
  0.26,
)

/** Letrero colgante con un signo de pesos: la categoría Informes y Ventas y su giro. UIX `for-sale-sign` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const LetreroEnVenta = custom(
  <>
    <path d="M3.5 21.5v-19m0 2.5h17M9.125 7.5h8.25A2.625 2.625 0 0 1 20 10.125v5.75a2.625 2.625 0 0 1-2.625 2.625h-8.25A2.625 2.625 0 0 1 6.5 15.875v-5.75A2.625 2.625 0 0 1 9.125 7.5M9 5v2.5M17.5 5v2.5" />
    <path d="M15.25 11.25c-.25-.75-1-1-2-1c-1.15 0-2 .6-2 1.5c0 1.75 4 1 4 2.75c0 .9-.85 1.25-2 1.25c-1.1 0-1.85-.5-2-1m2-5.5v1m0 5.5v1" />
  </>,
)

/** Sello de mesa: la categoría Administración y Trámites. Hugeicons `stamp` (MIT); el trazo de origen es de 1,5 y aquí va al grosor de la guía. */
const SelloOficial = custom(
  <>
    <path d="M17.667 21H6.333c-.31 0-.465 0-.592-.043c-.345-.115-.614-.452-.707-.884C5 19.915 5 19.722 5 19.334c0-.775 0-1.162.068-1.48c.185-.863.724-1.537 1.414-1.768C6.737 16 7.047 16 7.667 16h8.666c.62 0 .93 0 1.185.085c.69.231 1.229.905 1.414 1.768c.068.318.068.705.068 1.48c0 .388 0 .582-.034.74c-.093.432-.362.769-.707.884c-.127.043-.282.043-.592.043M9.5 16c.515-2.548.585-4.034.256-4.95a2.3 2.3 0 0 0-.316-.547c-.813-1.131-1.182-2.015-1.323-2.562a3.4 3.4 0 0 1-.093-.985a4.54 4.54 0 0 1 .855-2.394C9.729 3.372 11.313 3.007 12 3c.688.007 2.313.373 3.163 1.562a4.54 4.54 0 0 1 .855 2.394c.014.33-.011.665-.093.985c-.14.547-.51 1.43-1.323 2.562a2.3 2.3 0 0 0-.316.547c-.328.916-.3 2.402.214 4.95" />
    <path d="M14 13h-4" />
  </>,
)

/** Una playera sobre el agua: la categoría Lavandería y Tintorería y su giro Lavandería. Material Symbols `laundry-outline` (Apache 2.0). */
const PlayeraLavada = solid(
  <path d="m4.125 12l-3-5.2l6.6-3.8H9q.4 1.2.95 2.1T12 6t2.05-.9T15 3h1.275l6.575 3.825L19.875 12L18 10.975v4.8l-1.575 1.375q-.075.05-.2.125T16 17.4V7.575L19.125 9.3l1-1.75L16.3 5.325q-.6 1.225-1.763 1.95T12 8t-2.537-.725T7.7 5.325L3.85 7.55L4.875 9.3L8 7.575V13.5q-.525.05-1.025.163T6 13.975v-3zm.525 7.375l-1.3-1.525L5.525 16q.575-.5 1.313-.763t1.537-.262t1.525.263t1.3.762l2.9 2.475q.3.25.713.388t.837.137q.45 0 .838-.125t.687-.4L19.35 16.6l1.3 1.55L18.475 20q-.575.5-1.3.75T15.65 21t-1.537-.25T12.8 20l-2.9-2.475q-.3-.25-.687-.387T8.375 17q-.425 0-.837.138t-.713.387zM12 8" />,
  '-1 -1 26 26',
  -0.08,
)

/** Plancha: el giro Tintorería. Tabler Icons `ironing-3` (MIT). */
const Plancha = custom(
  <path d="M12 15h.01M9 6h7.459a3 3 0 0 1 2.959 2.507l.577 3.464l.81 4.865A1 1 0 0 1 19.82 18H3a7 7 0 0 1 7-7h9.8M9 15h.01M15 15h.01" />,
)

/** Lavadora: el giro Lavandería de Autoservicio. Lucide `washing-machine` (ISC). */
const Lavadora = custom(
  <>
    <path d="M3 6h3m11 0h.01" />
    <rect width="18" height="20" x="3" y="2" rx="2" />
    <circle cx="12" cy="13" r="5" />
    <path d="M12 18a2.5 2.5 0 0 0 0-5a2.5 2.5 0 0 1 0-5" />
  </>,
)

/** Aguja con hilo: el giro Sastrería. Tabler Icons `needle-thread` (MIT). */
const Aguja = custom(
  <>
    <path d="M3 21Q2 20 14.785 4.291a3.5 3.5 0 1 1 5.078 4.791Q4.001 22 3 21M17.5 6.5l-1 1" />
    <path d="M17 7c-2.333-2.667-3.5-4-5-4s-2 1-2 2c0 4 8.161 8.406 6 11c-1.056 1.268-3.363 1.285-5.75.808m-4.511-1.383C4.346 14.86 2 13.5 2 12m17.5-2.5L21 11" />
  </>,
)

/** Tarjeta: la categoría Bancos y Cajeros y su giro Banco. Lucide `credit-card` (ISC). */
const Tarjeta = custom(
  <>
    <rect width="20" height="14" x="2" y="5" rx="2" />
    <path d="M2 10h20M6 14h2" />
  </>,
)

/** Ranura de cajero con el billete saliendo: el giro Cajero Automático. Hugeicons `atm-02` (MIT), a la medida de sus vecinos. */
const Cajero = custom(
  <g transform="scale(0.91253) translate(1.15 1.15)" strokeWidth="1.918">
    <path d="M18 11c1.4 0 2.1 0 2.635-.273a2.5 2.5 0 0 0 1.092-1.092C22 9.1 22 8.4 22 7s0-2.1-.273-2.635a2.5 2.5 0 0 0-1.092-1.093C20.1 3 19.4 3 18 3H6c-1.4 0-2.1 0-2.635.272a2.5 2.5 0 0 0-1.093 1.093C2 4.9 2 5.6 2 7s0 2.1.272 2.635a2.5 2.5 0 0 0 1.093 1.092C3.9 11 4.6 11 6 11M5 7h14" />
    <path d="M6 7h12v8c0 2.828 0 4.243-.879 5.121C16.243 21 14.828 21 12 21s-4.243 0-5.121-.879C6 19.243 6 17.828 6 15zm4 14V7" />
  </g>,
)

/** Carriola: el giro Guardería. Tabler Icons `baby-carriage` (MIT). */
const Carriola = custom(
  <path d="M6 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0m10 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M2 5h2.5l1.632 4.897A6 6 0 0 0 11.825 14H14.5a5.5 5.5 0 0 0 0-11H14v6M6 9h14M9 17l1-3m6 0l1 3" />,
)

/** Un bebé: el giro Maternal. Lucide `baby` (ISC). */
const Bebe = custom(
  <>
    <path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5" />
    <path d="M15 12h.01" />
    <path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1" />
    <path d="M9 12h.01" />
  </>,
)

/** Una pieza de rompecabezas: el giro Preescolar. Lucide `puzzle` (ISC). */
const Rompecabezas = custom(
  <path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z" />,
)

/** Mochila: el giro Primaria. Phosphor `backpack` (línea de 1,5 px: lleva medio píxel de contorno) (MIT). */
const Mochila = solid(
  <path d="M168 40.58V32a24 24 0 0 0-24-24h-32a24 24 0 0 0-24 24v8.58A56.09 56.09 0 0 0 40 96v120a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16V96a56.09 56.09 0 0 0-48-55.42M112 24h32a8 8 0 0 1 8 8v8h-48v-8a8 8 0 0 1 8-8m56 136H88v-8a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8Zm-80 16h48v8a8 8 0 0 0 16 0v-8h16v40H88Zm112 40h-16v-64a24 24 0 0 0-24-24H96a24 24 0 0 0-24 24v64H56V96a40 40 0 0 1 40-40h64a40 40 0 0 1 40 40zM152 88a8 8 0 0 1-8 8h-32a8 8 0 0 1 0-16h32a8 8 0 0 1 8 8" />,
  '0 0 256 256',
  0.25,
)

/** Calculadora: el giro Secundaria. Lucide `calculator` (ISC). */
const Calculadora = custom(
  <>
    <rect width="16" height="20" x="4" y="2" rx="2" />
    <path d="M8 6h8m0 8v4m0-8h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01" />
  </>,
)

/** Libros: el giro Preparatoria. Phosphor `books` (línea de 1,5 px: lleva medio píxel de contorno) (MIT). */
const Libros = solid(
  <path d="m231.65 194.55l-33.19-157.8a16 16 0 0 0-19-12.39l-46.81 10.06a16.08 16.08 0 0 0-12.3 19l33.19 157.8A16 16 0 0 0 169.16 224a16.3 16.3 0 0 0 3.38-.36l46.81-10.06a16.09 16.09 0 0 0 12.3-19.03M136 50.15v-.09l46.8-10l3.33 15.87L139.33 66Zm6.62 31.47l46.82-10.05l3.34 15.9L146 97.53Zm6.64 31.57l46.82-10.06l13.3 63.24l-46.82 10.06ZM216 197.94l-46.8 10l-3.33-15.87l46.8-10.07l3.33 15.85zM104 32H56a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16M56 48h48v16H56Zm0 32h48v96H56Zm48 128H56v-16h48z" />,
  '0 0 256 256',
  0.25,
)

/** Edificio de universidad: el giro Universidad. Lucide `university` (ISC). */
const Universidad = custom(
  <>
    <path d="M14 21v-3a2 2 0 0 0-4 0v3m8-9h.01M18 16h.01" />
    <path d="M22 7a1 1 0 0 0-1-1h-2a2 2 0 0 1-1.143-.359L13.143 2.36a2 2 0 0 0-2.286-.001L6.143 5.64A2 2 0 0 1 5 6H3a1 1 0 0 0-1 1v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2zM6 12h.01M6 16h.01" />
    <circle cx="12" cy="10" r="2" />
  </>,
)

/** Idiomas: el giro Idiomas. Lucide `languages` (ISC). */
const Idiomas = custom(<path d="m5 8l6 6m-7 0l6-6l2-3M2 5h12M7 2h1m14 20l-5-10l-5 10m2-4h6" />)

/** Cerebro: el giro Refuerzo Académico. Lucide `brain` (ISC). */
const Cerebro = custom(
  <>
    <path d="M12 18V5m3 8a4.17 4.17 0 0 1-3-4a4.17 4.17 0 0 1-3 4m8.707-6.706A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294" />
    <path d="M17.996 5.125a4 4 0 0 1 2.526 5.77" />
    <path d="M18 18a4 4 0 0 0 2-7.465" />
    <path d="M19.967 17.482a4 4 0 1 1-7.967.517a4 4 0 1 1-7.967-.517" />
    <path d="M6 18a4 4 0 0 1-2-7.465" />
    <path d="M6.004 5.125a4 4 0 0 0-2.526 5.77" />
  </>,
)

/** Ladrillo de juguete: el giro Ludoteca. Hugeicons `toy-brick` (MIT), a la medida de sus vecinos. */
const Ladrillo = custom(
  <g transform="scale(0.91270) translate(1.146 1.15)" strokeWidth="1.917">
    <path d="M5 8V6.5c0-.935 0-1.402.201-1.75a1.5 1.5 0 0 1 .549-.549C6.098 4 6.565 4 7.5 4s1.402 0 1.75.201a1.5 1.5 0 0 1 .549.549C10 5.098 10 5.565 10 6.5V8zm11 12H8c-2.828 0-4.243 0-5.121-.879C2 18.243 2 16.828 2 14s0-4.243.879-5.121C3.757 8 5.172 8 8 8h8c2.828 0 4.243 0 5.121.879C22 9.757 22 11.172 22 14s0 4.243-.879 5.121C20.243 20 18.828 20 16 20M14 8V6.5c0-.935 0-1.402.201-1.75a1.5 1.5 0 0 1 .549-.549C15.098 4 15.565 4 16.5 4s1.402 0 1.75.201a1.5 1.5 0 0 1 .549.549C19 5.098 19 5.565 19 6.5V8z" />
  </g>,
)

/** Caballito mecedor: la categoría Guarderías y Ludotecas. Tabler Icons `horse-toy` (MIT). */
const Caballito = custom(
  <g transform="scale(0.98517) translate(-0.069 0.181)" strokeWidth="1.776">
    <path d="M3.5 17.5q8.5 7 17 0" />
    <path d="M19 18.5L17 10l1-2l2 1l1.5-1.5L19 3c-5.052.218-5.99 3.133-7 6H6a3 3 0 0 0-3 3m2 6.5L7 9" />
    <path d="m8 20l2-5h4l2 5" />
  </g>,
)

/** Camión de reparto: la categoría Envíos y su giro Paquetería. Tabler Icons `truck-delivery` (MIT). */
const CamionDeReparto = custom(
  <>
    <path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0m10 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
    <path d="M5 17H3v-4M2 5h11v12m-4 0h6m4 0h2v-6h-8m0-5h5l3 5M3 9h4" />
  </>,
)

/** Monitor y teléfono: la categoría Reparación de Equipos. Lucide `monitor-smartphone` (ISC). */
const MonitorCelular = custom(
  <>
    <path d="M18 8V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h8m-2 4v-3.96v3.15M7 19h5" />
    <rect width="6" height="10" x="16" y="12" rx="2" />
  </>,
)

/** Teléfono con engranaje: el giro Reparación de Celulares. Tabler Icons `device-mobile-cog` (MIT). */
const CelularEngranaje = custom(
  <path d="M12 21H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6.5M11 4h2m-1 13v.01M17.001 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0m2-3.5V17m0 4v1.5m3.031-5.25l-1.299.75m-3.463 2l-1.3.75m0-3.5l1.3.75m3.463 2l1.3.75" />,
)

/** Computadora con engranaje: el giro Reparación de Computadoras. Tabler Icons `device-desktop-cog` (MIT). */
const ComputadoraEngranaje = custom(
  <path d="M12 16H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v7M7 20h5m-3-4v4m8.001-1a2 2 0 1 0 4 0a2 2 0 1 0-4 0m2-3.5V17m0 4v1.5m3.031-5.25l-1.299.75m-3.463 2l-1.3.75m0-3.5l1.3.75m3.463 2l1.3.75" />,
)

/** Máscaras de teatro: la categoría Teatro y Espectáculos y su giro Teatro. Material Design Icons `drama-masks` (Apache 2.0). */
const Mascaras = solid(
  <path d="M8.11 19.45a6.95 6.95 0 0 1-4.4-5.1L2.05 6.54c-.24-1.08.45-2.14 1.53-2.37l9.77-2.07l.03-.01c1.07-.21 2.12.48 2.34 1.54l.35 1.67l4.35.93h.03c1.05.24 1.73 1.3 1.51 2.36l-1.66 7.82a6.993 6.993 0 0 1-8.3 5.38a6.9 6.9 0 0 1-3.89-2.34M20 8.18L10.23 6.1l-1.66 7.82v.03c-.57 2.68 1.16 5.32 3.85 5.89s5.35-1.15 5.92-3.84zm-4 8.32a2.96 2.96 0 0 1-3.17 1.39a2.97 2.97 0 0 1-2.33-2.55zM8.47 5.17L4 6.13l1.66 7.81l.01.03c.15.71.45 1.35.86 1.9c-.1-.77-.08-1.57.09-2.37l.43-2c-.45-.08-.84-.33-1.05-.69c.06-.61.56-1.15 1.25-1.31h.25l.78-3.81c.04-.19.1-.36.19-.52m6.56 7.06c.32-.53 1-.81 1.69-.66c.69.14 1.19.67 1.28 1.29c-.33.52-1 .8-1.7.64c-.69-.13-1.19-.66-1.27-1.27m-4.88-1.04c.32-.53.99-.81 1.68-.66c.67.14 1.2.68 1.28 1.29c-.33.52-1 .81-1.69.68c-.69-.17-1.19-.7-1.27-1.31m1.82-6.76l1.96.42l-.16-.8z" />,
  '0 0 24 24',
  -0.23,
)

/** Muletas: la categoría Fisioterapia (Salud) y su giro Fisioterapia. Tabler Icons `crutches` (MIT). */
const Muletas = custom(
  <path d="M8 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2m3 16h2m-1 0v-4.092a3 3 0 0 1 .504-1.664l.992-1.488A3 3 0 0 0 14 12.092V7m-2 14v-4.092a3 3 0 0 0-.504-1.664l-.992-1.488A3 3 0 0 1 10 12.092V7m0 4h4" />,
)

/** Tenis: el giro Calzado. Lucide Lab `sneaker` (ISC). */
const Calzado = custom(
  <>
    <path d="M14.1 7.9L12.5 10m4.9.1L16 12M2 16a2 2 0 0 0 2 2h13c2.8 0 5-2.2 5-5a2 2 0 0 0-2-2c-.8 0-1.6-.2-2.2-.7l-6.2-4.2c-.4-.3-.9-.2-1.3.1c0 0-.6.8-1.2 1.1a3.5 3.5 0 0 1-4.2.1C4.4 7 3.7 6.3 3.7 6.3A.92.92 0 0 0 2 7Z" />
    <path d="M2 11c0 1.7 1.3 3 3 3h7" />
  </>,
)

/** Mesa de juntas con sus sillas: la categoría Coworking y su giro. Iconoven `meeting-room` (MIT). */
const SalaDeJuntas = custom(
  <>
    <rect width="11.5" height="6.5" x="6.25" y="2.75" rx="1.5" />
    <rect width="13.5" height="2.5" x="5.25" y="13.25" rx="1.25" />
    <path d="M8 15.75v5.5m8-5.5v5.5M2.75 11v10.25m0-4h2.5m16-6.25v10.25m0-4h-2.5" />
  </>,
)

/** Plano enrollado: la categoría Arquitectura y Construcción y su giro. Iconoven `blueprint-roll` (MIT), subido 1. */
const Plano = custom(
  <g transform="translate(0 -1)">
    <rect width="18.5" height="5" x="2.75" y="4.75" rx="2.5" />
    <path d="M5.25 4.75v5m-.25 0h14v9.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z" />
    <path d="M8 13h4v5m0-2.5h4" />
  </g>,
)

/** Un pie: la categoría y el giro Podología. Icon Park `foot` (Apache 2.0). */
const Pie = custom48(
  <path
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M19 8c1.766 7.879 2.783 24.837-5.693 28.618c-.481.316-2.15.851-5.618.473c-2.006-.219-4.284 2.263-1.123 5.673c.776.838 2.504 1.702 6.741.945h7.705c1.926 0 5.105-2.363 8.186-8.036c1.124-1.576 4.334-4.822 8.187-5.2c2.408-.158 6.838-2.08 5.297-8.51C39.926 15.506 33.54 9.296 32 4"
  />,
)

/** Cara con destellos: la categoría y el giro Medicina Estética. Material Design Icons `face-woman-shimmer-outline` (Apache 2.0). */
const CaraConDestello = solid(
  <path d="m19.5 1l-1.09 2.41L16 4.5l2.41 1.09L19.5 8l1.1-2.41L23 4.5l-2.4-1.09M12 2C6.5 2 2 6.5 2 12v10h20V12c0-1.47-.33-2.87-.9-4.13l-1.24 2.7c.09.47.14.93.14 1.43c0 4.43-3.57 8-8 8s-8-3.57-8-8v-.14a9.93 9.93 0 0 0 5.74-5.55a10 10 0 0 0 9.09 3.6L17.96 8h-.46c-2.82 0-5.4-1.5-6.84-3.88c.44-.07.88-.12 1.34-.12c.5 0 .96.05 1.42.13l2.71-1.22A9.9 9.9 0 0 0 12 2M8.09 5a8.12 8.12 0 0 1-3.68 4.5C5.04 7.57 6.37 6 8.09 5M9 11.75a1.25 1.25 0 1 0 0 2.5a1.25 1.25 0 0 0 0-2.5m6 0a1.25 1.25 0 1 0 0 2.5a1.25 1.25 0 0 0 0-2.5M4 17.97c.58.77 1.26 1.45 2.03 2.03H4m16-2.03V20h-2.03c.77-.58 1.45-1.26 2.03-2.03" />,
  '0 0 24 24',
  -0.25,
)

/** Una tarjeta SIM: la categoría y el giro Telefonía. Phosphor `sim-card` (MIT). */
const Sim = solid(
  <path d="m213.66 82.34l-56-56A8 8 0 0 0 152 24H56a16 16 0 0 0-16 16v176a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16V88a8 8 0 0 0-2.34-5.66M200 216H56V40h92.69L200 91.31zm-24-104H80a8 8 0 0 0-8 8v72a8 8 0 0 0 8 8h96a8 8 0 0 0 8-8v-72a8 8 0 0 0-8-8m-8 72h-16v-32a8 8 0 0 0-16 0v32h-16v-32a8 8 0 0 0-16 0v32H88v-56h80Z" />,
  '0 0 256 256',
  0.25,
)

/** Un polvo compacto: la categoría Cosméticos y Accesorios y su giro Cosméticos. Icon Park `face-powder` (Apache 2.0). */
const PolvoCompacto = custom48(
  <g fill="none" stroke="currentColor" strokeLinejoin="round">
    <ellipse cx="24" cy="30" rx="16" ry="6" />
    <ellipse cx="24" cy="14" rx="16" ry="10" />
    <path
      strokeLinecap="round"
      d="m23 10l-5 3m12 1l-5 3m15 21c0 3.314-7.163 6-16 6S8 41.314 8 38m32 0v-8M8 38v-8"
    />
    <ellipse cx="24" cy="30" rx="7" ry="2" fill="currentColor" stroke="none" />
  </g>,
)

/** Un collar con dije: el giro Accesorios. Icon Park `diamond-necklace` (Apache 2.0). */
const Collar = custom48(
  <path
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M17 32.41L24 29l7 3.41v7.5L24 44l-7-4.09zM8 4c.455 8.333 6 25 16 25S40 12.784 40 4"
  />,
)

/** Nombre de icono a dibujo. Las claves son las de `src/data/iconos.ts`, y `fragmentos.ts` lleva los mismos nombres. */
export const ICONOS_DE_SERVICIOS: Record<string, IconComponent> = {
  'playera-lavada': PlayeraLavada,
  plancha: Plancha,
  lavadora: Lavadora,
  aguja: Aguja,
  tarjeta: Tarjeta,
  cajero: Cajero,
  carriola: Carriola,
  bebe: Bebe,
  rompecabezas: Rompecabezas,
  mochila: Mochila,
  calculadora: Calculadora,
  calzado: Calzado,
  libros: Libros,
  universidad: Universidad,
  idiomas: Idiomas,
  cerebro: Cerebro,
  ladrillo: Ladrillo,
  caballito: Caballito,
  'camion-de-reparto': CamionDeReparto,
  'monitor-celular': MonitorCelular,
  'celular-engranaje': CelularEngranaje,
  'computadora-engranaje': ComputadoraEngranaje,
  mascaras: Mascaras,
  muletas: Muletas,
  'sala-de-juntas': SalaDeJuntas,
  plano: Plano,
  pie: Pie,
  'cara-con-destello': CaraConDestello,
  sim: Sim,
  'polvo-compacto': PolvoCompacto,
  collar: Collar,
  ambulancia: Ambulancia,
  cactus: Cactus,
  'letrero-en-venta': LetreroEnVenta,
  'llave-de-agua': Faucet,
  'sello-oficial': SelloOficial,
}
