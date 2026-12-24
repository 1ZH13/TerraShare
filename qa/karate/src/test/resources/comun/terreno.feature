@ignore
Feature: Un terreno nuevo del dueño

  Scenario: Crear y publicar
    * url apiUrl
    * configure headers = { 'x-dev-user-id': '#(personas.dueno)' }
    * def titulo = 'Finca Karate ' + java.util.UUID.randomUUID()
    Given path 'lands'
    And request { title: '#(titulo)', area: 5, allowedUses: ['ganaderia'], location: { province: 'Coclé', district: 'Penonomé' }, availability: {}, priceRule: { currency: 'USD', pricePerMonth: 100 } }
    When method post
    Then status 201
    And match response.data contains { status: 'draft', ownerId: '#(personas.dueno)' }
    * def landId = response.data.id

    Given path 'lands', landId, 'status'
    And request { status: 'active' }
    When method patch
    Then status 200
    And match response.data.status == 'active'
