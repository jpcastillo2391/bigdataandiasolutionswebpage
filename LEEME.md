# Sitio web: Big Data & IA Solutions

Sitio estático (HTML + JS, sin servidor). Español en la raíz y inglés en `/en/`.

## Estructura

```
content/es.json, en.json   ← TODOS los textos (servicios, casos, demo, equipo…)
templates/*.html           ← plantillas Jinja2 de cada pestaña
static/                    ← css, js, imagen y config.js
build.py                   ← genera dist/
dist/                      ← el sitio listo para publicar
```

Para cambiar textos: edite `content/*.json` y ejecute `pip install jinja2 && python build.py`.
Para cambiar correo, WhatsApp, Google, Calendly o Analytics: edite solo `dist/config.js` (o `static/config.js` y vuelva a construir).

## Publicarlo (gratis)

1. Cree una cuenta en **Netlify** (o Cloudflare Pages).
2. Arrastre la carpeta `dist/` a "Deploy manually". Le dan una URL `algo.netlify.app`.
3. Conecte su dominio en *Domain settings*.

## Cuentas que hay que crear

| Qué | Dónde | Qué poner en `config.js` |
|---|---|---|
| Dominio (p. ej. `bigdataia.com` o `.com.gt`) | Namecheap, Cloudflare o GoDaddy | — |
| Correo de la empresa (`contacto@sudominio`) | Google Workspace o Zoho Mail (Zoho tiene plan gratis) | `email` |
| Envío de cotizaciones | FormSubmit: no requiere cuenta. El **primer envío** manda un correo de activación a `email`; confírmelo una vez. | — |
| Inicio de sesión con Google | console.cloud.google.com → APIs y servicios → Credenciales → *ID de cliente OAuth* (tipo "Aplicación web"). En *Orígenes de JavaScript autorizados* agregue `https://sudominio.com` y la URL de Netlify. | `googleClientId` |
| Agendar llamadas | calendly.com (plan gratis) → cree un evento "Diagnóstico 45 min" y copie su enlace. | `calendlyUrl` |
| Google Analytics | analytics.google.com → crear propiedad GA4 → flujo web → copie el *ID de medición* `G-…`. | `gaId` |

Mientras un valor esté vacío, esa función se oculta sola: el sitio funciona igual.

## Cómo funciona el login con Google

El visitante pulsa "Continuar con Google"; se llenan su nombre y correo, y el correo queda bloqueado. La cotización le llega a usted marcada como **"Correo verificado con Google"**, y al pulsar *Responder* en su correo le contesta directo a esa persona.

## Eventos que se miden en Analytics

`generate_lead` (formulario, WhatsApp o Calendly), `whatsapp_click`, `login`, `demo_filter`, `demo_bot_question`.
