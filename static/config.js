// ============================================================
//  Configuración del sitio. Es el ÚNICO archivo que hay que editar.
//  Deje un valor vacío ('') para desactivar esa función.
// ============================================================
window.SITE = Object.freeze({
  // Correo que recibe las cotizaciones (vía FormSubmit; el primer envío pide confirmarlo).
  email: 'mscjosecastillo@gmail.com',

  // Código de FormSubmit (viene en su correo de activación). Oculta el correo real en el código.
  formToken: '17de161e9ce647c1574c58ed54d0ccfa',

  // Correos que reciben copia de cada cotización, separados por coma (p. ej. el de Juan Fernando).
  ccEmails: '',

  // WhatsApp en formato internacional, solo dígitos (código de país + número).
  whatsapp: '50232700123',

  // Google Sign-In: Client ID de Google Cloud Console (termina en .apps.googleusercontent.com).
  googleClientId: '',

  // Calendly: enlace del evento, p. ej. 'https://calendly.com/su-usuario/diagnostico'.
  calendlyUrl: '',

  // Google Analytics 4: ID de medición, p. ej. 'G-XXXXXXXXXX'.
  gaId: '',

  // LinkedIn de la empresa o del fundador.
  linkedin: 'https://linkedin.com/in/mscjosecastillo',

  get formEndpoint() { return `https://formsubmit.co/ajax/${this.formToken || this.email}`; },
  waLink(text) { return `https://wa.me/${this.whatsapp}?text=${encodeURIComponent(text)}`; },
});
