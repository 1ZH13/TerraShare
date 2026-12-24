function fn() {
  karate.configure('connectTimeout', 5000);
  karate.configure('readTimeout', 15000);
  var personas = {
    interesado: 'demo_bob',
    dueno: 'demo_main',
    ajeno: 'demo_diego',
    admin: 'demo_admin',
    bloqueado: 'demo_user_08'
  };
  return {
    apiUrl: karate.properties['api.url'] || 'http://localhost:3400/api/v1',
    // Personas sembradas por `qa:reset`.
    personas: personas,
    // El visitante no se identifica: no envía cabecera.
    como: function (persona) {
      return persona == 'visitante' ? {} : { 'x-dev-user-id': personas[persona] };
    },
    alquiler: function (landId, inicio, fin) {
      return { landId: landId, operation: 'alquiler', intendedUse: 'ganaderia', period: { startDate: inicio, endDate: fin } };
    }
  };
}
