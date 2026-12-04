// ============================================================
//  Configuración del sitio. Es el ÚNICO archivo que hay que editar.
//  Deje un valor vacío ('') para desactivar esa función.
// ============================================================
window.SITE = Object.freeze({
  // Correo que recibe las cotizaciones (vía FormSubmit; el primer envío pide confirmarlo).
  email: 'mscjosecastillo@gmail.com',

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

  get formEndpoint() { return `https://formsubmit.co/ajax/${this.email}`; },
  waLink(text) { return `https://wa.me/${this.whatsapp}?text=${encodeURIComponent(text)}`; },
});
