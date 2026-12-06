# VIDEOGO — plataforma de videos autorizados

Aplicación web VIDEOGO para obtener opciones de descarga de videos autorizados desde TikTok, YouTube e Instagram, con cuentas de usuario y panel de administración.

VIDEOGO llama a InterAPI desde el servidor. La clave no se envía al navegador y cada solicitud exige que el usuario confirme que el video es suyo o tiene permiso para guardarlo. InterAPI es independiente y no está afiliado a TikTok, YouTube ni Instagram.

## Estado real de esta entrega

Incluye backend REST con PostgreSQL, sesiones en cookie HttpOnly, registro/inicio/cierre de sesión, perfil, historial, estadísticas y límites diarios; validación de URLs con rechazo de hosts locales; control administrativo de cuentas, roles, proveedores y permisos; 2FA TOTP obligatoria para entrar al panel; portada responsive VIDEOGO y migraciones SQL. La navegación pública se limita a la plataforma de video y al acceso de administrador.

La app Android es un esqueleto visual de Android Studio y todavía **no** implementa autenticación, consumo del API, historial ni compilación verificada. Recuperación de contraseña, envío de correo, eliminación de cuenta, permisos editoriales avanzados, borrado/retención automatizados, configuración UI de APK/integraciones y gráficos del panel siguen pendientes. La web está publicada en Render; no se publica un APK funcional. El registro público crea rol `user`; el panel `/admin/` requiere una cuenta con rol admin.

## Tecnologías y requisitos

- Node.js 20 o superior y npm.
- PostgreSQL 14 o superior (extensiones `pgcrypto` y `citext`).
- Android Studio con Android SDK 35 y JDK compatible con Gradle/AGP 8.7.

## Ejecutar localmente

1. Copia `.env.example` a `.env` y configura valores propios, especialmente `SESSION_SECRET` (32+ caracteres), `DATABASE_URL` y el origen web.
2. Crea una base de datos PostgreSQL vacía.
3. Instala dependencias y migra:

   ```sh
   npm install
   npm run db:migrate
   npm run admin:create
   npm start
   ```

4. Abre `http://localhost:3000`. Para desarrollo, puedes usar `npm run dev`.

`INITIAL_ADMIN_EMAIL` y `INITIAL_ADMIN_PASSWORD` solo se usan al ejecutar el script explícito de creación. Cambia o elimina esas variables después. El script actualiza el hash si el correo ya existe y asigna rol admin; guárdalas fuera de Git.

## API disponible

- Auth: registro, inicio de sesión, `POST /api/auth/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password` y `/login/2fa`; `GET /api/auth/me`.
- Usuario: perfil, cambio de contraseña, cierre de otras sesiones, solicitud de baja, historial selectivo, notificaciones y preferencias.
- Enlaces: `POST /api/download/validate`, `/process` y `/file`; `GET /api/download/history`, `/status/:id`. La respuesta de archivo se transmite como descarga adjunta desde el servidor.
- Admin: dashboard, usuarios, asignación de roles, permisos, proveedores, reportes, auditoría y configuración 2FA; todos los cambios sensibles se verifican en el servidor.
- Configuración: `GET /api/settings`, `PUT /api/admin/settings`, `GET /api/maintenance`, `PUT /api/admin/maintenance`.
- App: `GET /api/app/version`, `/api/app/update?versionCode=1`.
- Salud: `GET /api/health`.

Verificación de correo y recuperación requieren `RESEND_API_KEY` y `EMAIL_FROM` configurados para Resend. Si el correo no está configurado, la aplicación informa que esos flujos no están disponibles y permite el registro sin verificación; no se envían correos simulados. Las URL de enlaces se guardan en el historial; define y comunica una política de retención apropiada antes de producción.

## Seguridad y producción

La contraseña se procesa con bcrypt (12 rondas); las consultas usan parámetros SQL; Helmet, límite de solicitudes de autenticación, CORS por origen, cookie HttpOnly/SameSite y controles de rol están configurados. HTTPS es obligatorio para cookies seguras en producción. CORS/CSRF deben revisarse al cambiar el modelo de dominios. El archivo se obtiene desde el enlace HTTPS firmado y cifrado por el servidor, con sesión requerida, límite de tamaño y comprobación de destinos públicos en DNS antes de cada salto. No guardes secretos en Git.

Antes de producción: configura dominio HTTPS, `APP_ORIGIN`, `PUBLIC_BASE_URL`, `DATABASE_URL`, `SESSION_SECRET`, proxy de Render, políticas de retención, correo transaccional, términos y privacidad revisados, monitoreo y copias de seguridad. La verificación de URL bloquea IP literal/locales, pero la protección SSRF completa (DNS rebinding y rangos IPv6 privados) será necesaria antes de habilitar cualquier fetch remoto. Actualmente no se hace ese fetch.

## Despliegue y páginas

La web está en Render Free con Node.js (`npm install --include=dev && npm run build`), arranque `npm run db:migrate && npm start`, health check `/api/health` y Neon PostgreSQL. Las claves se guardan como secretos de entorno de Render; no las guardes en Git. El servicio funciona en `https://lobo-video-downloader.onrender.com`.

- Usuarios: `https://lobo-video-downloader.onrender.com/` (registro e inicio de sesión en la misma página).
- Administración: `https://lobo-video-downloader.onrender.com/admin/` (requiere sesión con rol admin).
- Salud de aplicación y base: `https://lobo-video-downloader.onrender.com/api/health`.

La primera cuenta superadministradora debe crearse explícitamente con `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_USERNAME` (opcional) y `INITIAL_ADMIN_PASSWORD`, luego ejecuta `npm run admin:create` después de `npm run db:migrate`. Ese comando asigna los roles `admin` y `superadmin`; no guardes la contraseña en Git. Al iniciar sesión por primera vez, abre `/admin/security.html` y configura una aplicación TOTP. El panel normal requiere 2FA activa.

La integración de InterAPI queda desactivada hasta que se configure `INTERAPI_API_KEY` como variable secreta en Render. El costo publicado por respuesta exitosa es 6 créditos para TikTok, 6 para Instagram y 15 para YouTube; InterAPI indica 1,000 créditos de bienvenida, después se compran paquetes. [Documentación de TikTok](https://interapi.dev/en/docs/tiktok/), [Instagram](https://interapi.dev/en/docs/instagram/), [YouTube](https://interapi.dev/en/docs/youtube/) y [precios](https://interapi.dev/en/pricing/). No se incluyó ninguna clave en este repositorio. Render Free puede tardar en despertar después de inactividad; Neon Free tiene límites de uso y no ofrece SLA.

Cada cuenta tiene un máximo de 10 consultas registradas al día; el servidor aplica el límite de forma atómica y el administrador puede bajar el límite por cuenta. Las consultas no equivalen a descargas de archivo.

## Android

Abre la carpeta `android/` desde Android Studio y configura el SDK 35. Este scaffold todavía no contiene la conexión autenticada al backend ni una URL de API configurable; no distribuir como APK funcional. Para publicar se requiere implementar sesión segura, networking HTTPS y verificación de firma/versiones, probar en dispositivo y firmar un release con una clave administrada fuera del repositorio.

## Proveedor de video

- Render: agrega `INTERAPI_API_KEY` con una clave recién generada. La clave compartida en el chat debe revocarse y reemplazarse.
- El backend usa `X-API-Key` para consultar el proveedor y su endpoint oficial de archivos para entregar el video como adjunto desde VIDEOGO, sin enviar la clave ni el enlace temporal al navegador.
- El límite de entrega por archivo es 512 MiB (`VIDEO_DOWNLOAD_MAX_BYTES`); puede ajustarse en la configuración del servidor.
- Los enlaces solo deben solicitarse para videos propios o autorizados. Las respuestas exitosas usan créditos del proveedor según la plataforma.
- Usuario: `https://lobo-video-downloader.onrender.com/`. Administración: `https://lobo-video-downloader.onrender.com/admin/` (requiere sesión y 2FA).
- Las contraseñas de usuario/admin no se guardan en el repositorio. La cuenta inicial se crea con `INITIAL_ADMIN_EMAIL` y `INITIAL_ADMIN_PASSWORD` en Render.

## Comprobaciones

`npm test` ejecuta tests del validador. `npm run db:migrate` necesita una base disponible; el arranque, flujos de autenticación, permisos y Android requieren instalar dependencias/configurar PostgreSQL y se deben verificar en un entorno de desarrollo antes del despliegue.

### Rutas administrativas

- Panel general: `/admin/`.
- Usuarios: `/admin/users.html`.
- Roles y permisos: `/admin/roles.html` (solo superadministrador puede cambiar roles y permisos).
- Proveedores: `/admin/providers.html` (los secretos se referencian por nombre de variable; las claves nunca aparecen en el navegador).
- Seguridad y 2FA: `/admin/security.html`.
- Reportes de moderación: `/moderator.html` (requiere permiso `reports.read`).

La integración de InterAPI se configura con `INTERAPI_API_KEY` en Render; el panel de proveedores no muestra ni guarda el valor de esa clave.

### Identidad visual

Se utiliza el logo principal recibido en `frontend/assets/logo-lobo.png` y en los recursos Android. Paleta de la marca: fondo azul negro `#070812`, cyan `#19DFF5`, azul `#257BF2`, verde menta `#2EF2C0`, plata `#DCE7EF` y acento ámbar `#E7A34B`.


## TikTok Login Kit

- Configura `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` y `TIKTOK_REDIRECT_URI` en Render. El callback debe ser exactamente `https://lobo-video-downloader.onrender.com/api/auth/tiktok/callback` y también debe registrarse en TikTok Developers.
- `GET /api/auth/tiktok` inicia OAuth con `user.info.basic`; `video.list` se solicita solo cuando `TIKTOK_VIDEO_LIST_APPROVED=true` después de que TikTok apruebe Display API.
- `GET /api/auth/tiktok/callback` valida state firmado y de un solo uso, intercambia el código en el servidor, obtiene el perfil básico y vincula los tokens cifrados en PostgreSQL.
- Acceso inicial: TikTok Login Kit no entrega correo con `user.info.basic`. Por seguridad y para respetar los términos, primero crea una cuenta VIDEOGO, inicia sesión y vincula TikTok desde el perfil. Después, “Continuar con TikTok” inicia sesión con esa identidad vinculada.
- El estado de la conexión renueva tokens próximos a expirar y guarda el refresh token rotado. “Desconectar TikTok” revoca el token con TikTok y elimina la copia local; si TikTok no confirma la revocación, el acceso local se elimina y la app muestra el aviso.
- Los tokens usan cifrado AES-256-GCM en PostgreSQL; la clave se deriva de `SESSION_SECRET` y nunca llega al cliente. Cambiar `SESSION_SECRET` requiere volver a vincular TikTok.
