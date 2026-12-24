@ignore
Feature: Un alquiler pagado con su contrato en borrador

  Scenario: Aprobar y pagar
    * def solicitud = call read('classpath:comun/solicitud.feature')
    * def landId = solicitud.landId
    * def titulo = solicitud.titulo
    * def requestId = solicitud.requestId
    * url apiUrl

    Given path 'rental-requests', requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 200
    And match response.data.status == 'approved'

    Given path 'payments/checkout-session'
    And header x-dev-user-id = personas.interesado
    And request { rentalRequestId: '#(requestId)', currency: 'USD', successUrl: 'http://localhost:8180/ok', cancelUrl: 'http://localhost:8180/no' }
    When method post
    Then status 201
    And match response.data.status == 'pending'
    * def paymentId = response.data.paymentId

    # QA no tiene Stripe: su aviso se simula sin firma, algo que producción rechaza.
    * def aviso = { id: '#("evt_" + paymentId)', type: 'checkout.session.completed', data: { object: { id: '#("cs_" + paymentId)', client_reference_id: '#(paymentId)', payment_status: 'paid' } } }
    Given path 'webhooks/stripe'
    And request aviso
    When method post
    Then status 200
    And match response.data.status == 'paid'

    Given path 'webhooks/stripe'
    And request aviso
    When method post
    Then status 200
    And match response.data.duplicate == true

    Given path 'contracts'
    And header x-dev-user-id = personas.dueno
    When method get
    Then status 200
    * def propios = karate.filter(response.data, function(c){ return c.rentalRequestId == requestId })
    * match propios == '#[1]'
    * match propios[0].status == 'draft'
    * def contractId = propios[0].id
