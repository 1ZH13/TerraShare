@ignore
Feature: Un recurso de cada tipo entre el dueño y el interesado

  Scenario: Crear los recursos
    * def pagado = call read('classpath:comun/alquiler-pagado.feature')
    * def terreno = pagado.landId
    * def solicitud = pagado.requestId
    * def contrato = pagado.contractId
    * def pago = pagado.paymentId
    * url apiUrl

    Given path 'lands'
    And headers como('dueno')
    And request { title: 'Borrador Karate', area: 5, allowedUses: ['ganaderia'], location: { province: 'Coclé', district: 'Penonomé' }, availability: {}, priceRule: { currency: 'USD', pricePerMonth: 100 } }
    When method post
    Then status 201
    * def borrador = response.data.id

    Given path 'chats'
    And headers como('interesado')
    And request { landId: '#(terreno)', participants: [{ userId: '#(personas.interesado)', role: 'tenant' }] }
    When method post
    Then status 201
    * def chat = response.data.id

    Given path 'lands', terreno, 'visits'
    And headers como('interesado')
    And request { proposedDate: '2095-01-10', proposedTime: '10:00' }
    When method post
    Then status 201
    * def visita = response.data.id

    Given path 'notifications'
    And headers como('interesado')
    When method get
    Then status 200
    * def aviso = response.data[0].id
