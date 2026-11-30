# Biblioteca autorizada con Cloudflare R2

LOBO almacena en R2 solo archivos que el usuario sube y declara propios o autorizados. Los archivos públicos quedan en revisión del administrador. LOBO no extrae videos desde páginas de Instagram, TikTok o YouTube.

## Configuración

1. En Cloudflare abre **R2 Object Storage** y crea un bucket privado, por ejemplo `lobo-media`.
2. Crea un token de API de R2 con permisos Object Read & Write limitados a ese bucket. Copia Account ID, Access Key ID y Secret Access Key.
3. En Render → servicio LOBO → Environment agrega `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET_NAME`. No subas las claves a Git ni las compartas por chat.
4. En la configuración CORS del bucket R2 usa este origen permitido: `https://lobo-video-downloader.onrender.com`. Permite `PUT`, `GET`, `HEAD` y el header `Content-Type`; expón `ETag` si está disponible. Para desarrollo local añade `http://localhost:3000`.
5. Guarda las variables y espera a que Render termine el despliegue. La biblioteca informa si R2 aparece conectado.

## Límites y flujo

- Subida directa del navegador a R2 con una URL firmada válida durante 5 minutos. Render no recibe el cuerpo del archivo.
- Se aceptan tipos de audio y video indicados en la página, hasta 512 MiB por archivo.
- Cada cuenta dispone de 1 GiB de biblioteca Gratis o 5 GiB con Premium; el bucket reserva un máximo global configurable (8 GiB por defecto).
- Los archivos propios privados quedan listos al terminar la subida. Los archivos que se quieren compartir se mantienen privados hasta que un administrador los previsualiza y aprueba.
- Las descargas se firman por 2 minutos y tienen un límite de 10 diarias Gratis o 100 Premium.
- Catálogo de películas: `/` (también `/peliculas.html`). Admin sube títulos y sus fichas desde `/admin/movies.html`; los estrenos Premium solo se descargan con suscripción activa.
- Biblioteca personal y archivos autorizados: `/library.html`. Moderación de publicaciones públicas de usuarios: `/admin/media.html`.

Las URLs firmadas son credenciales temporales: compártelas solo con el destinatario previsto. Cloudflare explica la firma de URLs para `PUT` y `GET` en [R2 Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).
