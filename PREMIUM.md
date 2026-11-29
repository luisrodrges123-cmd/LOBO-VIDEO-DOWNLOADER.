# LOBO Premium y páginas administrativas

## Plan

- Gratis: hasta 10 consultas registradas al día.
- Premium: hasta 100 consultas diarias por $50 MXN al mes.
- Las consultas no descargan archivos multimedia. La app registra enlaces y abre la plataforma original cuando no existe integración autorizada.
- Premium se activa o desactiva únicamente por eventos de suscripción verificados con Stripe.

## Conectar Stripe

1. En [Stripe Products](https://dashboard.stripe.com/products), crea `LOBO Premium` con un precio recurrente de `$50 MXN` cada mes. El endpoint Checkout valida que el precio tenga moneda MXN, monto 5000 centavos e intervalo mensual.
2. En Stripe, crea un webhook para `https://lobo-video-downloader.onrender.com/api/billing/webhook` y marca los eventos `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` y `customer.subscription.deleted`.
3. En Render → servicio LOBO → Environment, guarda `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` (el ID del precio mensual) y `STRIPE_WEBHOOK_SECRET`. Nunca los publiques ni los guardes en Git.
4. En Stripe habilita Customer Portal. La página Premium permite al usuario activo abrirlo para administrar su suscripción.

Sin estas variables y la confirmación de Stripe no se habilitan los pagos ni se concede el plan.

## Páginas

- Usuarios: `/`
- Comprar/administrar Premium: `/premium.html`
- Admin resumen: `/admin/`
- Admin usuarios: `/admin/users.html`
- Admin actividad: `/admin/activity.html`
- Admin Premium: `/admin/premium.html`
- Admin ajustes: `/admin/settings.html`
- Admin auditoría: `/admin/logs.html`

Las rutas administrativas requieren una cuenta con rol `admin`.

En **Usuarios**, el administrador puede otorgar 30 días Premium manuales, revocar el acceso, ajustar el límite Gratis, bloquear/desbloquear y eliminar cuentas. Quitar acceso Premium no cancela automáticamente una suscripción con Stripe; cancelar desde Stripe es necesario para detener cobros. La eliminación es permanente, elimina el historial del usuario y está bloqueada para cuentas admin o suscripciones que sigan activas.
