Feature: Alquiler de principio a fin

  Background:
    * url apiUrl

  Scenario: ALQ-09 Publicar, solicitar, aprobar, pagar, firmar, completar y reseñar
    * def pagado = call read('classpath:comun/alquiler-pagado.feature')
    * def contractId = pagado.contractId

    Given path 'rental-requests', pagado.requestId
    And header x-dev-user-id = personas.interesado
    When method get
    Then status 200
    And match response.data.status == 'paid'

    Given path 'payments', pagado.paymentId, 'receipt'
    And header x-dev-user-id = personas.interesado
    When method get
    Then status 200
    And match response.data contains { receiptNumber: '#regex REC-.+', amount: 100, currency: 'USD', status: 'paid' }

    # Antes de completarlo no se puede reseñar.
    * def resena = { contractId: '#(contractId)', receiverId: '#(personas.dueno)', rating: 5, comment: 'Todo correcto' }
    Given path 'reviews'
    And header x-dev-user-id = personas.interesado
    And request resena
    When method post
    Then assert responseStatus >= 400 && responseStatus < 500

    Given path 'contracts', contractId, 'sign'
    And header x-dev-user-id = personas.dueno
    When method post
    Then status 200
    And match response.data contains { status: 'active' }
    And match response.data.terms.signedAt == '#string'

    Given path 'contracts', contractId, 'complete'
    And header x-dev-user-id = personas.dueno
    When method post
    Then status 200
    And match response.data.status == 'completed'

    Given path 'reviews'
    And header x-dev-user-id = personas.interesado
    And request resena
    When method post
    Then status 201
    And match response.data contains { rating: 5, contractId: '#(contractId)' }

    Given path 'reviews'
    And header x-dev-user-id = personas.interesado
    And request resena
    When method post
    Then status 409

  Scenario: ALQ-10 Una solicitud pagada ya no se cancela
    * def pagado = call read('classpath:comun/alquiler-pagado.feature')
    Given path 'rental-requests', pagado.requestId, 'status'
    And header x-dev-user-id = personas.interesado
    And request { status: 'cancelled' }
    When method patch
    Then status 409
