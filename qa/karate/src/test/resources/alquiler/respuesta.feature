Feature: Rechazar y cancelar una solicitud

  Background:
    * url apiUrl
    * def solicitud = call read('classpath:comun/solicitud.feature')
    * def avisos = function(lista, tipo){ return karate.filter(lista, function(n){ return n.type == tipo && n.body.includes(solicitud.titulo) }).length }

  Scenario: ALQ-07 El dueño rechaza, el interesado recibe un aviso y las fechas quedan libres
    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'rejected' }
    When method patch
    Then status 200
    And match response.data.status == 'rejected'

    Given path 'notifications'
    And header x-dev-user-id = personas.interesado
    When method get
    Then status 200
    And match avisos(response.data, 'request_rejected') == 1

    # Rechazada es definitivo.
    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 409

    Given path 'rental-requests'
    And header x-dev-user-id = personas.ajeno
    And request alquiler(solicitud.landId, '2095-01-01', '2095-06-30')
    When method post
    Then status 201

  Scenario: ALQ-06 El interesado cancela y el dueño recibe un aviso
    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.interesado
    And request { status: 'cancelled' }
    When method patch
    Then status 200
    And match response.data.status == 'cancelled'

    Given path 'notifications'
    And header x-dev-user-id = personas.dueno
    When method get
    Then status 200
    And match avisos(response.data, 'request_received') == 1
    And match avisos(response.data, 'request_cancelled') == 1

  Scenario: ALQ-10 Cancelada con el pago abierto, ya no se puede pagar
    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 200

    * def pago = { rentalRequestId: '#(solicitud.requestId)', currency: 'USD', successUrl: 'http://localhost:8180/ok', cancelUrl: 'http://localhost:8180/no' }
    Given path 'payments/checkout-session'
    And header x-dev-user-id = personas.interesado
    And request pago
    When method post
    Then status 201
    * def paymentId = response.data.paymentId

    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.interesado
    And request { status: 'cancelled' }
    When method patch
    Then status 200

    Given path 'payments', paymentId
    And header x-dev-user-id = personas.interesado
    When method get
    Then status 200
    And match response.data.status == 'failed'

    Given path 'payments/checkout-session'
    And header x-dev-user-id = personas.interesado
    And request pago
    When method post
    Then status 422
