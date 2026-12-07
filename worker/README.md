# Worker de cotizaciones

Recibe el formulario de `contacto.html` y lo envía por correo con Cloudflare Email Routing. Reemplaza a FormSubmit; los destinatarios quedan como secreto y no aparecen en el código público.

## Desplegar (una vez)
1. Cloudflare → dominio → **Email → Email Routing → Destination addresses**: agregue y verifique cada correo que recibirá cotizaciones (p. ej. su Gmail y el de Juan).
2. En esta carpeta:
   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put TO   # pegue: correo1@gmail.com,correo2@gmail.com
   ```
3. Copie la URL que imprime `deploy` (`https://bigdata-cotizaciones.<su-cuenta>.workers.dev`) en `workerUrl` de `static/config.js` y haga push.

## Notas
- `TO` solo acepta direcciones verificadas en el paso 1 (regla de Cloudflare).
- `ALLOWED_ORIGINS` en `wrangler.toml` lista los dominios que pueden enviar. Agregue el suyo si cambia.
- Con el Worker no hay confirmación automática al cliente: Cloudflare solo envía a direcciones verificadas.
