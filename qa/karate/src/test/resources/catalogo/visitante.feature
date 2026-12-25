Feature: Qué ve un visitante del catálogo

  Background:
    * url apiUrl

  Scenario Outline: INV-03 El catálogo <caso> no identifica a los dueños
    Given path 'lands'
    And params <filtros>
    When method get
    Then status 200
    And assert response.data.items.length > 0
    And match each response.data.items contains { status: 'active', deletedAt: null, ownerId: '#notpresent' }

    Examples:
      | caso         | filtros                                      |
      | completo     | { pageSize: 100 }                            |
      | por texto    | { q: 'finca' }                               |
      | por cercanía | { lat: 8.5, lng: -80.5, radius: 500 }        |

  Scenario: INV-03 Con sesión sí se conoce al dueño
    Given path 'lands'
    And headers como('interesado')
    When method get
    Then status 200
    And match each response.data.items contains { ownerId: '#string' }

  Scenario: INV-04 La ficha y su dueño, sin nombre, contacto ni id
    * def terreno = call read('classpath:comun/terreno.feature')
    Given path 'lands', terreno.landId
    When method get
    Then status 200
    And match response.data contains { id: '#(terreno.landId)', ownerId: '#notpresent' }

    Given path 'lands', terreno.landId, 'owner'
    When method get
    Then status 200
    And match response.data == { verified: '#boolean', memberSince: '##string', activeLandsCount: '#number', averageRating: '#number', totalReviews: '#number' }
