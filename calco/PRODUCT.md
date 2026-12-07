# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dueños y tatuadores de estudios de tatuaje en España. Hoy llevan las citas por WhatsApp,
Instagram, papel o una agenda genérica, y quieren que sus clientes pidan cita sin
perder el control de la hora y la duración. Deciden en el móvil, entre cliente y cliente.

## Product Purpose

Calco es una agenda de citas por suscripción para estudios de tatuaje. Cada estudio tiene
su web de citas con su marca (logo, colores, nombre) y un panel para gestionarlo todo:
solicitudes, agenda por tatuador, clientes y fichas, consentimiento informado firmado en
el móvil, señal por Bizum, pagos, tarjetas regalo, galería de trabajos y avisos.
Éxito de la web de venta: que el dueño de un estudio escriba por WhatsApp para darse de alta.

## Positioning

- La web de citas es del estudio, con su marca, en su propia dirección; no una página genérica de Calco.
- Todo en un sitio: consentimiento, señal, pagos, regalos y galería, sin pegar herramientas distintas.
- El cliente envía una solicitud con su idea y el tatuador decide la hora y la duración
  (no es un calendario de reservas automáticas).

## Operating Context

Alta y cobro a mano: el estudio escribe por WhatsApp, se le da de alta y se cobra cada mes
por transferencia o Bizum de empresa, con factura aparte. Sin pasarela de pago, pruebas
gratis ni facturas automáticas. La web del estudio vive en `<estudio>.calco.app`.

## Capabilities and Constraints

- Precio: 19 €/mes el primer tatuador y 10 €/mes cada tatuador más, sin IVA.
- Cada estudio apaga los módulos que no use (regalos, Bizum, galería, consentimientos, cuidados, Telegram).
- Los datos de cada estudio están aislados; Calco solo los ve con permiso de soporte del estudio (48 h, solo lectura, queda registrado).
- Baja: exportación de los datos y borrado completo tras 90 días.
- El consentimiento es un modelo de partida por comunidad autónoma; el texto final es responsabilidad del estudio.
- Contacto de venta por WhatsApp (el número aún no está decidido: `NEXT_PUBLIC_WHATSAPP`).
- Aún no hay datos legales de Calco (titular, NIF, domicilio, correo) ni dominio `calco.app` conectado.

## Brand Commitments

Nombre: Calco. Español de España, tono cercano y directo, de tatuadores a tatuadores,
sin jerga de empresa. Se puede decir que nació en un estudio de tatuaje real y que allí
se usa a diario, sin nombrarlo.

## Evidence on Hand

- Un estudio real (Origin Tattoo Studio, sin nombrar en la web) lo usa a diario.
- Vídeo y capturas del estudio de demostración en `public/venta/` (datos inventados).
- No hay clientes de pago, testimonios, cifras ni reseñas: no inventarlos.

## Product Principles

1. La marca del estudio manda: Calco no se interpone entre el estudio y su cliente.
2. El tatuador conserva el control de su agenda.
3. Todo en el móvil y en pocos toques.
4. Honestidad: nada de cifras, clientes ni garantías que no existan.

## Accessibility & Inclusion

Mobile first. Respetar «reducir movimiento»; texto legible sobre fondo oscuro; vídeo ligero y sin sonido.
