// ============================================================
//  Configuración del sitio. Es el ÚNICO archivo que hay que editar.
//  Deje un valor vacío ('') para desactivar esa función.
// ============================================================
window.SITE = Object.freeze({
  // Access Key de Web3Forms (https://web3forms.com, llega al correo que la pidió). Es pública por diseño.
  // Si está vacía se usa FormSubmit como respaldo.
  web3formsKey: '182628b9-2709-46f3-8bac-101bfba599b8',

  // Correo que abre el botón "Correo" del pie; la dirección no se muestra (y destino de FormSubmit si no hay web3formsKey).
  email: 'mscjosecastillo@bigdataaisolutions.com',

  // Código de FormSubmit (viene en su correo de activación). Oculta el correo real en el código.
  // Vacío a propósito: el código anterior apuntaba al Gmail. Péguelo aquí cuando llegue la activación a ceo@.
  formToken: '',

  // Correos que reciben copia de cada cotización, separados por coma (p. ej. el de Juan Fernando).
  ccEmails: 'pdhjuanmedrano@bigdataaisolutions.com',

  // WhatsApp en formato internacional, solo dígitos (código de país + número).
  whatsapp: '50232700123',

  // Google Sign-In: Client ID de Google Cloud Console (termina en .apps.googleusercontent.com).
  googleClientId: '226121977549-68b5dfhnau57kbsj6smgp9kg64midspu.apps.googleusercontent.com',

  // Base de datos y newsletter: Firebase > Configuración del proyecto > Tus apps > Web. Ambos valores son públicos por
  // diseño; lo que protege los datos son las reglas de firestore.rules.
  firebase: Object.freeze({projectId: 'bigdataandiasolutions', apiKey: 'AIzaSyDkGZEtMsCDf-4cPJQqrKjCpTTF0YNKfJA'}),

  // Registro de visitas (IP, ubicación aproximada, dispositivo y sesión) en Firestore; requiere `firebase`.
  //   'europa'          pide aceptar solo en Europa, donde es obligatorio; en el resto no muestra aviso.
  //   'consentimiento'  pide aceptar antes en todos los países.
  //   ''                desactivado.
  visitas: 'europa',

  // Asistente con IA: dirección del Worker de asistente/, p. ej. 'https://asistente-bigdata.su-cuenta.workers.dev'.
  // Vacío: el chat responde con textos predefinidos.
  asistenteUrl: 'https://asistente-bigdata.mscjosecastillo.workers.dev',

  // Calendly: enlace del evento, p. ej. 'https://calendly.com/su-usuario/diagnostico'.
  calendlyUrl: '',

  // Enlace para agendar llamada (TidyCal u otro). Se ofrece tras enviar la cotización y en la pestaña de llamada.
  bookingUrl: 'https://tidycal.com/mscjosecastillo/30-minute-meeting',

  // Google Analytics 4: ID de medición, p. ej. 'G-XXXXXXXXXX'.
  gaId: 'G-WNWVWGP6Y2',

  // Página pública de LinkedIn de la empresa (id 144220253). No usar enlaces /admin/ ni con el id: piden iniciar sesión.
  linkedin: 'https://www.linkedin.com/company/big-data-ai-solutions/',
  // Empleos en LinkedIn (sección Carreras, al final de cada página).
  linkedinJobs: 'https://www.linkedin.com/company/big-data-ai-solutions/jobs/',

  // Perfil de Instagram de la empresa.
  instagram: 'https://www.instagram.com/bigdata.ai.solutions/',

  get formEndpoint() {
    return this.web3formsKey ? 'https://api.web3forms.com/submit' : `https://formsubmit.co/ajax/${this.formToken || this.email}`;
  },
  waLink(text) { return `https://wa.me/${this.whatsapp}?text=${encodeURIComponent(text)}`; },
});
