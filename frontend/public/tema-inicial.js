// Aplica el tema guardado antes de que se dibuje la pantalla de carga (si no, sale en turquesa).
// Archivo aparte porque la política de seguridad (CSP) no permite scripts en línea.
try {
  var t = localStorage.getItem('odontoclinic.tema');
  if (t && t !== 'turquesa' && /^[a-z-]+$/.test(t)) document.documentElement.setAttribute('data-tema', t);
} catch (e) {
  /* sin almacenamiento */
}
