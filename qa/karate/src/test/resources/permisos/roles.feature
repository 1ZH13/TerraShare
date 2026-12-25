Feature: Qué puede hacer cada persona con cada recurso

  # El terreno es del dueño; el alquiler, el chat y la visita son del dueño y el interesado.
  # Cada fila es una operación y cada columna, el estado que recibe esa persona.
  Background:
    * url apiUrl
    * def ids = callonce read('classpath:comun/recursos.feature')
    * def probar =
      """
      function(metodo, ruta, cuerpo) {
        var obtenido = {};
        ['visitante', 'interesado', 'dueno', 'ajeno', 'admin', 'bloqueado'].forEach(function(persona) {
          var r = karate.call('classpath:comun/peticion.feature', { metodo: metodo, ruta: ruta, cuerpo: cuerpo, persona: persona });
          obtenido[persona] = r.responseStatus;
        });
        return obtenido;
      }
      """

  Scenario Outline: PER-04 Leer <recurso>
    * def esperado = { visitante: <visitante>, interesado: <interesado>, dueno: <dueno>, ajeno: <ajeno>, admin: <admin>, bloqueado: <bloqueado> }
    * match probar('get', <ruta>, null) == esperado

    Examples:
      | recurso                  | ruta                                 | visitante | interesado | dueno | ajeno | admin | bloqueado |
      | un terreno publicado     | 'lands/' + ids.terreno               | 200       | 200        | 200   | 200   | 200   | 200       |
      | un terreno en borrador   | 'lands/' + ids.borrador              | 404       | 404        | 200   | 404   | 200   | 404       |
      | la solicitud             | 'rental-requests/' + ids.solicitud   | 401       | 200        | 200   | 403   | 200   | 403       |
      | el contrato              | 'contracts/' + ids.contrato          | 401       | 200        | 200   | 403   | 200   | 403       |
      | el PDF del contrato      | 'contracts/' + ids.contrato + '/pdf' | 401       | 200        | 200   | 403   | 200   | 403       |
      | el pago                  | 'payments/' + ids.pago               | 401       | 200        | 200   | 403   | 200   | 403       |
      | los mensajes del chat    | 'chats/' + ids.chat + '/messages'    | 401       | 200        | 200   | 403   | 200   | 403       |
      | un aviso del interesado  | 'notifications/' + ids.aviso         | 401       | 200        | 403   | 403   | 200   | 403       |
      | las analíticas del dueño | 'analytics/owner/' + personas.dueno  | 401       | 403        | 200   | 403   | 200   | 403       |
      | los favoritos propios    | 'users/me/favorites'                 | 401       | 200        | 200   | 200   | 200   | 403       |
      | el perfil del dueño      | 'users/' + personas.dueno + '/public'  | 401     | 200        | 200   | 200   | 200   | 403       |
      | las reseñas del dueño    | 'users/' + personas.dueno + '/reviews' | 401     | 200        | 200   | 200   | 200   | 403       |
      | la nota del dueño        | 'users/' + personas.dueno + '/rating'  | 401     | 200        | 200   | 200   | 200   | 403       |

  Scenario Outline: PER-02 Solo el administrador abre <ruta>
    * match probar('get', '<ruta>', null) == { visitante: 401, interesado: 403, dueno: 403, ajeno: 403, admin: 200, bloqueado: 403 }

    Examples:
      | ruta                    |
      | admin/users             |
      | admin/lands             |
      | admin/rental-requests   |
      | admin/leads             |
      | admin/summary           |
      | admin/reports           |
      | admin/security-settings |
      | analytics/overview      |
      | audit-events            |

  Scenario Outline: PER-06 <operacion>
    * def esperado = { visitante: <visitante>, interesado: <interesado>, dueno: <dueno>, ajeno: <ajeno>, admin: <admin>, bloqueado: <bloqueado> }
    * def cuerpo = <cuerpo>
    * match probar('<metodo>', <ruta>, cuerpo) == esperado

    Examples:
      | operacion            | metodo | ruta                              | cuerpo                  | visitante | interesado | dueno | ajeno | admin | bloqueado |
      | Editar el terreno    | patch  | 'lands/' + ids.terreno            | { area: 6 }             | 401       | 403        | 200   | 403   | 200   | 403       |
      | Escribir en el chat  | post   | 'chats/' + ids.chat + '/messages' | { text: 'Hola' }        | 401       | 201        | 201   | 403   | 201   | 403       |
      | Responder una visita | patch  | 'visits/' + ids.visita            | { status: 'confirmed' } | 401       | 403        | 200   | 403   | 403   | 403       |

  # Aprobar solo se puede una vez: cada persona usa una solicitud nueva.
  Scenario Outline: PER-05 Aprobar una solicitud como <persona> da <estado>
    * def nueva = call read('classpath:comun/solicitud.feature')
    Given path 'rental-requests', nueva.requestId, 'status'
    And headers como('<persona>')
    And request { status: 'approved' }
    When method patch
    Then status <estado>

    Given path 'rental-requests', nueva.requestId
    And headers como('admin')
    When method get
    Then status 200
    And match response.data.status == '<queda>'

    Examples:
      | persona    | estado | queda         |
      | visitante  | 401    | pending_owner |
      | interesado | 403    | pending_owner |
      | dueno      | 200    | approved      |
      | ajeno      | 403    | pending_owner |
      | admin      | 200    | approved      |
      | bloqueado  | 403    | pending_owner |

  Scenario Outline: PER-04 <accion> como <persona> no se permite
    Given url apiUrl + '/' + <ruta>
    And headers como('<persona>')
    And request {}
    When method post
    Then status <estado>

    Examples:
      | accion                | ruta                                      | persona    | estado |
      | Firmar el contrato    | 'contracts/' + ids.contrato + '/sign'     | visitante  | 401    |
      | Firmar el contrato    | 'contracts/' + ids.contrato + '/sign'     | ajeno      | 403    |
      | Firmar el contrato    | 'contracts/' + ids.contrato + '/sign'     | bloqueado  | 403    |
      | Completar el contrato | 'contracts/' + ids.contrato + '/complete' | visitante  | 401    |
      | Completar el contrato | 'contracts/' + ids.contrato + '/complete' | interesado | 403    |
      | Completar el contrato | 'contracts/' + ids.contrato + '/complete' | ajeno      | 403    |
      | Completar el contrato | 'contracts/' + ids.contrato + '/complete' | bloqueado  | 403    |
      | Reembolsar el pago    | 'payments/' + ids.pago + '/refund'        | visitante  | 401    |
      | Reembolsar el pago    | 'payments/' + ids.pago + '/refund'        | interesado | 403    |
      | Reembolsar el pago    | 'payments/' + ids.pago + '/refund'        | dueno      | 403    |
      | Reembolsar el pago    | 'payments/' + ids.pago + '/refund'        | ajeno      | 403    |
      | Reembolsar el pago    | 'payments/' + ids.pago + '/refund'        | bloqueado  | 403    |
