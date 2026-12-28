# Big Data & AI Solutions: sitio web

Sitio corporativo de **Soluciones de Inteligencia y Datos Avanzados, S.A.**

**En vivo:** https://jpcastillo2391.github.io/bigdataandiasolutionswebpage/ (inglés en [`/en/`](https://jpcastillo2391.github.io/bigdataandiasolutionswebpage/en/))

Es un sitio **estático**: HTML, CSS y JavaScript sin servidor propio. Los mensajes y suscriptores se guardan en Firebase cuando se configura. Un script de Python genera las páginas a partir de plantillas y textos, y GitHub Actions lo publica solo en GitHub Pages con cada cambio en `main`.

---

## Índice

1. [Qué incluye](#qué-incluye)
2. [Cómo funciona](#cómo-funciona)
3. [Estructura del repositorio](#estructura-del-repositorio)
4. [Tareas comunes](#tareas-comunes)
5. [Configuración (`static/config.js`)](#configuración-staticconfigjs)
6. [Formulario de cotización](#formulario-de-cotización)
7. [Servicios externos: cómo activarlos](#servicios-externos-cómo-activarlos)
8. [Publicación y dominio propio](#publicación-y-dominio-propio)
9. [Trabajar en local](#trabajar-en-local)
10. [Costos](#costos)
11. [Solución de problemas](#solución-de-problemas)
12. [Pendientes](#pendientes)

---

## Qué incluye

| Pestaña | Archivo | Contenido |
|---|---|---|
| Inicio | `index.html` | Mensaje principal, cifras, las tres capas (datos, analítica, IA), vista previa de servicios y casos |
| Servicios | `servicios.html` | Seis líneas de servicio, modelos predictivos por SKU, proceso de trabajo animado y tecnologías |
| Pronósticos | `pronosticos.html` | Tablero interactivo de ventas y pronóstico por país y producto (SARIMA, Holt-Winters, ML y ensamble con Monte Carlo), casos de uso, familias de modelos y preguntas frecuentes |
| IA generativa | `ia-generativa.html` | Asistente de IA para conversar, cómo responde, qué construimos y preguntas frecuentes |
| Arquitectura y datos | `arquitectura.html` | Recorrido interactivo de los datos (fuentes, ingesta, bronce, plata, oro, consumo) por nube, metodologías con ejemplos (Kimball, Data Vault 2.0, Inmon, SCD, CDC, DAMA), buenas prácticas y Databricks/AWS/Azure |
| Proyectos | `proyectos.html` y `casos.html` | Proyectos realizados y casos de éxito, anónimos por industria; dos botones llevan de una página a la otra |
| Nosotros | `nosotros.html` | Equipo fundador, forma de trabajo y sectores |
| Contacto | `contacto.html` | Cotización (con Google Sign-In opcional), agenda con Calendly y WhatsApp |

En todas las páginas:

- **Banner fijo** que se compacta y se desvanece al bajar.
- **Fondo animado:** red de nodos neón en `<canvas>`. Se pausa si la pestaña no está visible y respeta *reducir movimiento* del sistema.
- **Banner de cierre** con ondas animadas y botones de cotizar, agendar y WhatsApp.
- **Botón flotante de WhatsApp.** En móvil lo reemplaza una barra fija con *Solicitar cotización* y WhatsApp (excepto en Contacto).
- **Selector de idioma** español / inglés.

> El tablero de pronóstico (`pronosticos.js`) entrena de verdad SARIMA(0,1,1)(0,1,1)₁₂, Holt-Winters y una regresión Ridge en el navegador sobre datos ficticios y deterministas, y calcula los rangos con 500 simulaciones Monte Carlo.

> `ia.html` y `demo.html` ya no existen como páginas: `MOVED`, en `build.py`, genera redirecciones para no romper enlaces compartidos.

> El asistente usa un modelo abierto real cuando `asistenteUrl` está configurado (ver [`asistente/`](asistente/README.md)). Mientras esté vacío, el chat responde con los textos fijos de `bot.kb`.

---

## Cómo funciona

```mermaid
flowchart LR
  A[content/es.json<br>content/en.json] --> C[build.py]
  B[templates/*.html] --> C
  S[static/<br>css · js · imagen · config.js] --> C
  C --> D[dist/<br>español en la raíz<br>inglés en /en/]
  D -->|GitHub Actions| P[GitHub Pages]
```

```mermaid
sequenceDiagram
  participant V as Visitante
  participant W as Sitio (contacto.html)
  participant F as FormSubmit
  participant J as Su correo (+ copias)
  V->>W: Llena la cotización (o "Continuar con Google")
  W->>F: POST JSON a formsubmit.co/ajax/<token>
  F->>J: Correo con la cotización (Responder = correo del cliente)
  F->>V: Confirmación automática "recibimos su solicitud"
```

- `dist/` **no se guarda en el repo**: lo genera el workflow `.github/workflows/pages.yml` en cada push a `main`.
- Los textos viven en JSON y las plantillas solo definen la estructura, así que el mismo HTML sirve para los dos idiomas.

---

## Estructura del repositorio

```
.
├── .github/workflows/pages.yml   # Construye y publica en GitHub Pages
├── firestore.rules               # Reglas de seguridad de la base de datos (se pegan en Firebase)
├── asistente/                    # IA del chat: Worker de Cloudflare y panel de documentos
├── build.py                      # Genera dist/ (Jinja2)
├── content/
│   ├── es.json                   # Todos los textos en español
│   └── en.json                   # Todos los textos en inglés
├── templates/
│   ├── base.html                 # Estructura común: banner, pestañas, cierre, pie
│   ├── macros.html               # Tarjeta de servicio, tarjeta de caso e íconos
│   ├── index.html  servicios.html  casos.html
│   ├── pronosticos.html  ia-generativa.html  arquitectura.html
│   ├── proyectos.html  nosotros.html  contacto.html
│   ├── compartir.html            # Vista previa en WhatsApp y redes, e íconos
│   └── movida.html               # Redirección de páginas que cambiaron de nombre
└── static/                       # Se copia tal cual a dist/
    ├── config.js                 # ← CONFIGURACIÓN (correo, WhatsApp, Google…)
    ├── site.css                  # Estilos de todo el sitio
    ├── site.js                   # Banner, fondo animado, WhatsApp, Analytics, sesión
    ├── contacto.js               # Formulario, Google Sign-In, Calendly
    ├── db.js                     # Base de datos, sesión de Firebase y newsletter
    ├── visitas.js               # Registro de visitas y su vínculo con las cotizaciones
    ├── actividad.js             # Páginas, servicios, clics, cotización sin terminar y puntaje
    ├── arquitectura.js          # Recorrido interactivo de la arquitectura
    ├── asistente.js              # Chat del asistente (botón flotante y página IA generativa)
    ├── pronosticos.js           # Tablero de pronóstico por país y SKU (modelos en el navegador)
    ├── hero.jpg                  # Imagen de marca
    ├── compartir.jpg             # Imagen al compartir el enlace (1200×630)
    └── favicon.svg  icono.png    # Ícono de la pestaña y del celular
```

---

## Tareas comunes

Cualquier cambio que se suba a `main` se publica solo en 1 o 2 minutos. Puede editar directo en GitHub con el ícono del lápiz.

| Quiero… | Edite |
|---|---|
| Cambiar un texto (títulos, servicios, casos, equipo, sectores) | `content/es.json` **y** `content/en.json` |
| Agregar un servicio | Agregue un objeto a `services` en ambos JSON: `icon` (`arch`, `etl`, `dash`, `ai`, `llm`, `edu`), color `c`, título `t` y lista `l` |
| Agregar un caso de éxito | Agregue un objeto a `cases` con `sector`, `t`, `m` (cifra), `ml` (texto de la cifra), `p` (reto), `s` (solución), `r` (resultado) y `tags` |
| Agregar un proyecto | Agregue un objeto a `projects` en ambos JSON con `s` (industria), `t`, `p` (contexto), `w` (lista de lo que se hizo), `r` (resultado) y `tags`; opcionales: `c` (país), `m` (cifra) y `ml` (texto de la cifra) |
| Cambiar el perfil de un fundador | `people` en ambos JSON |
| Cambiar textos de Pronósticos | `ai` en ambos JSON |
| Cambiar textos de IA generativa | `genai` en ambos JSON |
| Cambiar textos, pasos o datos de Arquitectura | `arch` en ambos JSON (`!` marca una celda con problema y `+` una corregida) |
| Cambiar respuestas del asistente | `bot.kb`: lista de `[[palabras clave], "respuesta"]` |
| Cambiar la confirmación que recibe el cliente | `contact.js.autoresponse` (`{name}` se reemplaza por su nombre) |
| Cambiar correo, WhatsApp o activar Google, Calendly o Analytics | `static/config.js` |
| Cambiar colores o tipografía | Variables `:root` al inicio de `static/site.css` |
| Cambiar la imagen del banner | Reemplace `static/hero.jpg` (proporción 16:9) |
| Cambiar la imagen que sale al compartir el enlace | Reemplace `static/compartir.jpg` (1200×630, menos de 600 KB) |
| Agregar una pestaña nueva | Cree `templates/nueva.html` (extiende `base.html`), agréguela a `PAGES` en `build.py` y a `nav` y `titles` en ambos JSON |

> **Ojo con el JSON:** una coma de más o comillas sin cerrar rompen el build. Si el workflow falla en "Run python build.py", revise el último JSON que editó (puede validarlo en jsonlint.com).

---

## Configuración (`static/config.js`)

Es el único archivo de configuración. **Si deja un valor vacío (`''`), esa función se oculta sola** y el resto del sitio sigue funcionando.

| Clave | Para qué sirve | Valor actual |
|---|---|---|
| `email` | Correo que recibe las cotizaciones y abre el botón "Correo" del pie (la dirección no se muestra) | ver `config.js` |
| `formToken` | Código de FormSubmit (llega en el correo de activación). Evita publicar el correo real en el código | configurado |
| `ccEmails` | Correos que reciben copia de cada cotización, separados por coma | vacío |
| `whatsapp` | Número en formato internacional, solo dígitos | `50232700123` |
| `googleClientId` | Activa "Continuar con Google" en Contacto | configurado |
| `calendlyUrl` | Activa la agenda en la pestaña *Agendar llamada* | vacío |
| `firebase` | `projectId` y `apiKey`: activan la base de datos de mensajes y el newsletter | proyecto `bigdataandiasolutions` |
| `visitas` | Registro de visitas: `'europa'` (aviso solo allí), `'consentimiento'` (aviso en todos) o vacío para apagarlo | `'europa'` |
| `asistenteUrl` | Conecta el chat (botón flotante y página IA generativa) con el modelo de [`asistente/`](asistente/README.md) | configurado |
| `gaId` | Activa Google Analytics 4 (`G-XXXXXXXXXX`) | `G-WNWVWGP6Y2` |
| `linkedin` | Enlace del pie | página de la empresa |
| `instagram` | Enlace del pie | perfil de la empresa |
| `linkedinJobs` | Botón de Carreras, al final de cada página | empleos de la empresa en LinkedIn |

---

## Formulario de cotización

**Qué pasa al pulsar "Enviar cotización":**

1. Se validan nombre, empresa, correo, al menos un servicio y una descripción de 20 caracteres o más.
2. Se envía a FormSubmit (`https://formsubmit.co/ajax/<formToken>`).
3. FormSubmit le manda a usted (y a `ccEmails`) un correo en tabla con todos los datos. Al pulsar **Responder** le contesta directo al cliente (`_replyto`).
4. El cliente recibe una **confirmación automática** de que su solicitud fue recibida (`_autoresponse`).
5. Si el cliente inició sesión con Google, el correo llega marcado como **"Correo verificado con Google"**.
6. Si algo falla, el sitio ofrece enviarlo por correo o WhatsApp con los datos ya llenos, y muestra el motivo que devolvió FormSubmit.

**"Enviar por WhatsApp"** abre WhatsApp con la solicitud ya escrita y no pasa por FormSubmit.

**Protección contra spam:** campo oculto *honeypot* (`_honey`). Si llegan muchos envíos basura, cambie `_captcha: 'false'` a `'true'` en `static/contacto.js`.

### Que los correos no caigan en spam (Gmail)

1. En la búsqueda escriba `from:formsubmit.co`.
2. Pulse ⋮ → **Filtrar mensajes como estos** → **Crear filtro**.
3. Marque **Nunca enviarlo a Spam** y **Aplicar la etiqueta "Cotizaciones"**.

---

## Servicios externos: cómo activarlos

### FormSubmit (envío de cotizaciones): ✅ activo
No necesita cuenta. Si cambia el correo en `config.js`, el primer envío le mandará otro correo de activación con un **nuevo código**: actívelo y ponga ese código en `formToken`.

### Firebase: base de datos, newsletter y login con Google
Un solo proyecto de Firebase cubre las tres cosas, y también Analytics.

1. **Proyecto.** En [console.firebase.google.com](https://console.firebase.google.com) pulse **Crear un proyecto**. Deje activado **Google Analytics**. No hace falta tarjeta.
2. **App web.** En **Configuración del proyecto → Tus apps** agregue una app **Web** (`</>`). De lo que muestra copie:
   - `projectId` y `apiKey` → `firebase` en `config.js`.
   - `measurementId` (`G-…`) → `gaId` en `config.js`.
3. **Base de datos.** En **Firestore Database → Crear base de datos** elija el modo de producción y deje el ID `(default)`. Luego, en la pestaña **Reglas**, reemplace todo por el contenido de [`firestore.rules`](firestore.rules) y pulse **Publicar**.
4. **Login.** En **Authentication → Método de acceso** habilite **Google**. En ese mismo panel, en **Configuración del SDK web**, copie el **ID de cliente web** (`….apps.googleusercontent.com`) → `googleClientId`.
5. **Origen autorizado.** En [Google Cloud → Credenciales](https://console.cloud.google.com/apis/credentials), con el mismo proyecto, abra ese cliente web y agregue `https://jpcastillo2391.github.io` (y su dominio propio cuando lo tenga) en **Orígenes de JavaScript autorizados**.

Los cuatro valores son públicos por diseño. **No ponga en el repo** el *secreto del cliente* ni una clave de *cuenta de servicio*.

**Dónde ver los datos** (solo quien tenga acceso al proyecto de Firebase):

| Qué | Dónde |
|---|---|
| Mensajes del formulario y de WhatsApp | Firestore → colección `mensajes` |
| Visitas: IP, ciudad, proveedor, dispositivo, navegador, origen y número de visita | Firestore → colección `sesiones` |
| Interés de cada visita: páginas, servicios, clics, cotización sin terminar, campaña y puntaje | Firestore → colección `actividad` (mismo id que en `sesiones`; ordene por `puntaje`) |
| Qué sesión hizo cada cotización | Firestore → colección `vinculos` (mismo id que el mensaje; `sesion` es el id en `sesiones`) |
| Suscriptores | Firestore → colección `newsletter` (el id es el correo; para dar de baja, borre el documento) |
| Personas que iniciaron sesión | Firestore → colección `usuarios` (nombre, correo, foto, primer y último acceso, número de accesos) |

- La base de datos es una copia: el correo de cada cotización sigue llegando igual. Si el correo falla, el mensaje queda guardado.
- `verificado` es `true` solo si la sesión de Google demuestra que el correo es de quien escribe.
- El mensaje de WhatsApp se guarda al pulsar el botón, aunque la persona no llegue a enviarlo.
- **Visitas** (`static/visitas.js`): `sesion` dura mientras la pestaña siga abierta; `visitante` es el mismo cuando la persona vuelve con el mismo navegador, y `visita` cuenta cuántas lleva. Filtre `sesiones` por `visitante` para ver su historial.
- **Actividad** (`static/actividad.js`): `segundos` cuenta solo tiempo activo. `cotizacion` es `no`, `incompleta` o `enviada`; si quedó incompleta, `ultimo_campo` dice dónde, sin guardar lo escrito. `mensaje` es el id de la cotización enviada.
- **Puntaje**: de 0 a 100; `alto` desde 60 y `medio` desde 30. Los pesos están en `scoreOf`, al inicio de `actividad.js`.
- **Campañas**: comparta enlaces como `…/servicios?utm_source=linkedin&utm_medium=post&utm_campaign=enero` y verá `fuente`, `medio` y `campana` en `actividad`.
- La IP y la ciudad vienen de [GeoJS](https://www.geojs.io). La ciudad es la del proveedor de internet, así que es aproximada, y con VPN no es real. El navegador no revela la marca de la laptop; el modelo solo aparece en algunos Android.
- El aviso de cookies solo aparece en Europa (según la zona horaria), donde es obligatorio aceptar antes; allí Analytics tampoco carga hasta aceptar. En el resto, **Privacidad**, en el pie, explica qué se guarda y permite rechazarlo. Se ajusta con `visitas` en `config.js`. La cotización se guarda igual aunque rechace.
- Si cambia `firestore.rules`, hay que volver a publicarlas en la consola (paso 3).
- El sitio solo **guarda** suscriptores. Para enviar el newsletter hace falta un servicio de envíos (por ejemplo Brevo o Mailchimp).

### Calendly
1. Cree una cuenta gratis en [calendly.com](https://calendly.com) y conecte su Google Calendar.
2. Cree un evento, por ejemplo "Diagnóstico 45 min".
3. Copie el enlace del evento (`https://calendly.com/usuario/diagnostico`) en `calendlyUrl`.

### Google Analytics 4
1. Entre a [analytics.google.com](https://analytics.google.com) → **Crear propiedad** → flujo **Web** con la URL del sitio.
2. Copie el **ID de medición** (`G-…`) en `gaId`.

Eventos que envía el sitio:

| Evento | Cuándo |
|---|---|
| `generate_lead` | Cotización enviada (`method`: `form`, `whatsapp` o `calendly`) |
| `whatsapp_click` | Clic en cualquier botón de WhatsApp |
| `login` | Inicio de sesión con Google |
| `newsletter_signup` | Suscripción al newsletter |
| `ver_inicio`, `ver_servicios`, `ver_pronosticos`, `ver_ia_generativa`, `ver_arquitectura`, `ver_proyectos`, `ver_casos`, `ver_nosotros`, `ver_contacto` | Entrada a cada pestaña, en español o inglés |
| `asistente_abrir` | Se abrió la ventana flotante del asistente |
| `asistente_pregunta` | Le preguntaron algo al asistente (`origen`: `escrita` o `sugerida`). No se envía el texto |
| `ia_lab_*` / `arq_*` | Uso del tablero de pronóstico y del recorrido de arquitectura |

**Dónde verlos:** en **Informes → Tiempo real** al momento; en **Interacción → Eventos** y **Páginas y pantallas** tras 24 a 48 horas. En ese último, elija la dimensión **Grupo de contenido** para comparar pestañas y su tiempo de interacción medio con los dos idiomas juntos.

En GA4 marque `generate_lead` como **evento clave** para medir conversiones.

---

## Publicación y dominio propio

### Cómo se publica
El workflow **Publicar sitio** (`.github/workflows/pages.yml`) corre en cada push a `main`: instala Jinja2, ejecuta `build.py` y sube `dist/` a GitHub Pages. Puede verlo en la pestaña **Actions**, y correrlo a mano con **Run workflow**.

Requisitos que ya están configurados:
- El repositorio es **público**, porque Pages gratis lo exige.
- En **Settings → Pages → Source** está elegido **GitHub Actions**.

### Conectar un dominio propio (p. ej. `bigdataia.com`)
1. Compre el dominio (Cloudflare, Namecheap o GoDaddy).
2. En el DNS del dominio cree:
   - Cuatro registros **A** para `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153` y `185.199.111.153`.
   - Un registro **CNAME** para `www` → `jpcastillo2391.github.io`.
3. En **Settings → Pages → Custom domain** escriba el dominio y guarde. Cuando valide, active **Enforce HTTPS**.
4. En `build.py` cambie `SITE_URL` por la dirección nueva (con `/` al final): de ahí sale la vista previa al compartir.
5. Agregue el dominio a los *Orígenes autorizados* de Google Sign-In.
6. Para el correo de la empresa (`contacto@sudominio.com`) use Zoho Mail (tiene plan gratis) o Google Workspace. Luego cambie `email` en `config.js` y active FormSubmit de nuevo.

---

## Trabajar en local

```bash
pip install jinja2
python build.py --serve                  # genera dist/ y lo sirve en http://localhost:8000
```

Ábralo con `--serve` y no con doble clic sobre el archivo: FormSubmit y Google Sign-In no funcionan desde `file://`, y los enlaces internos no llevan `.html`.

**URLs limpias:** los enlaces apuntan a `/nosotros` en lugar de `/nosotros.html`. Los archivos siguen siendo `.html` y GitHub Pages los sirve sin la extensión. Las direcciones viejas con `.html` siguen funcionando y la barra del navegador las muestra sin la extensión.

---

## Costos

| Servicio | Costo |
|---|---|
| GitHub Pages y GitHub Actions (repo público) | Gratis |
| FormSubmit | Gratis |
| Google Sign-In y Google Analytics | Gratis |
| Firebase (plan Spark: 1 GiB y 20,000 escrituras al día) | Gratis, sin tarjeta |
| Calendly (1 tipo de evento) | Gratis |
| Cloudflare Workers AI (10,000 neuronas al día) | Gratis, sin tarjeta; al agotarse se detiene, no cobra |
| Dominio propio | Aproximadamente USD 10 a 15 al año (opcional) |
| Correo con dominio | Zoho: plan gratis; Google Workspace: de pago (opcional) |

---

## Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| Actions falla en `configure-pages` con *Get Pages site failed* | Pages no está activado: Settings → Pages → Source = **GitHub Actions** |
| Actions falla en `Run python build.py` | Error de sintaxis en un JSON de `content/` o en una plantilla. El log indica archivo y línea |
| "No pudimos enviar el formulario" + *This form needs Activation* | Falta activar FormSubmit: busque el correo de activación (revise Spam) |
| Las cotizaciones caen en Spam | Cree el filtro de Gmail de la sección [Formulario de cotización](#formulario-de-cotización) |
| No aparece "Continuar con Google" | `googleClientId` vacío, o el dominio no está en *Orígenes autorizados* |
| La pestaña *Agendar llamada* muestra el texto alterno | `calendlyUrl` vacío |
| Cambié algo y no se ve | Espere a que termine el workflow en Actions y recargue con Ctrl+F5 |

---

## Pendientes

- [ ] Completar el perfil de **Juan Fernando Medrano** (`people` en ambos JSON) con su experiencia real.
- [ ] Agregar su correo en `ccEmails`.
- [ ] Crear las cuentas de Google Sign-In, Calendly y Analytics y llenar `config.js`.
- [ ] Comprar el dominio y crear el correo de la empresa.

> Los **casos de éxito** son proyectos que miembros del equipo hicieron en empleos anteriores. Se presentan sin nombres de clientes por confidencialidad; manténgalos así.
