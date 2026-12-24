/**
 * Por stdio, stdout es el canal del protocolo. El código compartido con la API
 * escribe en consola (p. ej. al enviar correos) y corrompería los mensajes, así
 * que todo lo que va a stdout desde `console` pasa a stderr.
 */
export function redirectConsoleToStderr(): void {
  console.log = console.info = console.debug = console.error;
}
