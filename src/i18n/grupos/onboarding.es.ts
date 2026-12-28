import type { Forma } from '../es.ts'

export const onboardingEs = {
  'onboarding.step1.title': '¿Cómo me muevo por el mapa?',
  'onboarding.step1.body':
    'Arrastra para recorrer Zibatá, pellizca o usa la rueda para acercarte, y gira con dos dedos o con clic derecho. Toca una zona o un punto para ver qué hay, y usa los botones de la esquina para orientarte o volver a la vista general.',
  'onboarding.step2.title': '¿Cómo busco y filtro?',
  'onboarding.step2.body':
    'Escribe lo que buscas o elige un sector y su categoría. También puedes acotar por zona, dejar solo lo que está abierto ahora o tus favoritos, y quitar los filtros cuando quieras.',
  'onboarding.step3.title': '¿Qué encuentro en la ficha?',
  'onboarding.step3.body':
    'Aquí encuentras el horario, el contacto y las redes, la dirección y cómo llegar. También puedes compartir la ficha con quien quieras.',
  'onboarding.step4.title': '¿Qué pasa con lo que marco?',
  'onboarding.step4.body':
    'Guarda lo que quieres visitar, marca como visitado, califica y da corazón a tu favorito. Tu guía se ordena con eso, y de los demás solo ves de cuántas personas es favorito.',
  'onboarding.step5.title': '¿Qué es Tu Zibatá?',
  'onboarding.step5.body':
    'Es el botón redondo de arriba a la derecha. Cada plaza o parque que visitas pinta su estampilla, y ahí encuentras también tu podio, tus gustos y tus lugares.',
  'onboarding.step6.title': '¿Cómo sugiero un cambio?',
  'onboarding.step6.body':
    '¿Viste un horario equivocado, un teléfono que ya no funciona o un lugar que cerró? ¿Tienes un local en Zibatá que quieres promocionar o actualizar? Escríbenos desde "Contacto". Nos encantará leerte.',
  'onboarding.demo.place2': 'Cafetería del parque',
  'onboarding.demo.place3': 'Pizzería de la plaza',
  'onboarding.demo.place4': 'Café de la Abuela',
  'onboarding.demo.place5': 'Desayunos del Día',
  'onboarding.demo.place6': 'Café de la Ciudad',
  'onboarding.demo.query': 'café',
  'onboarding.demo.description': 'Café de barrio con desayunos y pan del día.',
  'onboarding.next': 'Siguiente',
  'onboarding.skip': 'Saltar',
  'onboarding.start': 'Empezar a explorar',
  'onboarding.close': 'Cerrar',
  'onboarding.progress': 'Paso {current} de {total}',
} as const

export type GrupoOnboarding = Forma<typeof onboardingEs>
