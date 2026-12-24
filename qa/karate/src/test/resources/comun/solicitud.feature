@ignore
Feature: Una solicitud pendiente sobre un terreno nuevo

  Scenario: Publicar y solicitar
    * def terreno = call read('classpath:comun/terreno.feature')
    * def landId = terreno.landId
    * def titulo = terreno.titulo
    * url apiUrl
    Given path 'rental-requests'
    And header x-dev-user-id = personas.interesado
    And request alquiler(landId, '2095-01-01', '2095-06-30')
    When method post
    Then status 201
    And match response.data contains { status: 'pending_owner', tenantId: '#(personas.interesado)' }
    * def requestId = response.data.id
