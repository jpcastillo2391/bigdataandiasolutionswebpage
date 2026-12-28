# Asistente con IA

Chat de la web que responde con **sus documentos**. Usa un modelo abierto (Gemma 4 26B) en Cloudflare Workers AI; no hay servidor que mantener.

## Activarlo (una sola vez)

1. Cree una cuenta gratis en [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). Es independiente de la cuenta que maneja el dominio.
2. **Workers & Pages → Create → Import a repository** y elija este repo. En la configuración ponga:
   - Nombre: `asistente-bigdata`
   - Directorio raíz (*Root directory*): `asistente`
   - Comando de despliegue: `npx wrangler deploy`
3. Al terminar, en el Worker: **Settings → Variables and Secrets → Add**, tipo **Secret**, nombre `CLAVE_PANEL` y una clave de 12 caracteres o más. No la guarde en el repo.
4. Copie la dirección del Worker (`https://asistente-bigdata.….workers.dev`) en `asistenteUrl`, en `static/config.js`.

Después, cada cambio en `main` vuelve a publicar el Worker.

## Enseñarle

Abra la dirección del Worker y entre con la clave:

- **Documentos:** PDF con texto, Word, Excel, TXT, Markdown o CSV, o texto escrito ahí mismo.
- **Instrucciones:** tono, qué ofrecer y qué no responder.
- **Lo que preguntan:** cada pregunta de los visitantes con su fecha y la respuesta. No se guarda la IP, las pruebas del panel no cuentan y se borran solas al año (`QUESTION_TTL`, en `src/index.js`).
- **Probar:** pregunte antes de que lo haga un cliente.

Los servicios, la forma de trabajo y las preguntas frecuentes de la web ya los conoce (`content/es.json`).

> Cualquier visitante puede preguntar por lo que suba. **No suba documentos confidenciales.**

## Límites

- 10,000 neuronas gratis al día. Una pregunta gasta unas 35 (estimado con los precios publicados), es decir, unas 250 preguntas diarias. En el plan gratis, al agotarse falla hasta las 00:00 UTC y no cobra.
- El plan gratis de KV guarda 1,000 preguntas al día; si se pasa, el chat sigue respondiendo.
- 10 preguntas por minuto por IP y 600 fragmentos por documento.
- Para usar un dominio propio, agréguelo en `ORIGENES`, en `wrangler.jsonc`.

## Entrenamiento propio (siguiente paso)

Esto busca en documentos (RAG); no cambia el modelo. Para un ajuste fino propio, Workers AI acepta adaptadores LoRA (beta, gratis) sobre modelos base compatibles, como Mistral 7B: rango hasta 32 y menos de 300 MB. El adaptador se entrena en Google Colab y se sube con `npx wrangler ai finetune create`. El Worker todavía no lo usa: hay que pasar `lora` en la llamada al modelo y ajustar los parámetros a ese modelo base. Ver la [documentación](https://developers.cloudflare.com/workers-ai/features/fine-tunes/loras/).

## Desarrollo

```bash
cd asistente && npm install
npm test
npx wrangler dev   # la IA se ejecuta en su cuenta de Cloudflare y gasta cuota
```
