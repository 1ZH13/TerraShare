Feature: Fechas de una solicitud

  Background:
    * url apiUrl

  Scenario Outline: ALQ-03 Con 2095-01-01 a 2095-06-30 ya aprobado, <caso> da <estado>
    * def solicitud = call read('classpath:comun/solicitud.feature')
    Given path 'rental-requests', solicitud.requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 200

    Given path 'rental-requests'
    And header x-dev-user-id = personas.ajeno
    And request alquiler(solicitud.landId, '<inicio>', '<fin>')
    When method post
    Then status <estado>

    Examples:
      | caso                   | inicio     | fin        | estado |
      | el mismo periodo       | 2095-01-01 | 2095-06-30 | 409    |
      | pisar el principio     | 2094-10-01 | 2095-01-15 | 409    |
      | pisar el final         | 2095-06-15 | 2095-12-31 | 409    |
      | quedar dentro          | 2095-02-01 | 2095-03-01 | 409    |
      | abarcarlo entero       | 2094-01-01 | 2096-01-01 | 409    |
      | empezar al día siguiente | 2095-07-01 | 2095-12-31 | 201  |
      | terminar antes         | 2094-01-01 | 2094-12-31 | 201    |

  Scenario: ALQ-04 De dos pendientes que se pisan solo se aprueba una
    * def primera = call read('classpath:comun/solicitud.feature')
    Given path 'rental-requests'
    And header x-dev-user-id = personas.ajeno
    And request alquiler(primera.landId, '2095-03-01', '2095-09-30')
    When method post
    Then status 201
    * def segundaId = response.data.id

    Given path 'rental-requests', primera.requestId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 200

    Given path 'rental-requests', segundaId, 'status'
    And header x-dev-user-id = personas.dueno
    And request { status: 'approved' }
    When method patch
    Then status 409

    Given path 'rental-requests', segundaId
    And header x-dev-user-id = personas.ajeno
    When method get
    Then status 200
    And match response.data.status == 'pending_owner'

  Scenario Outline: ALQ-08 Se rechaza <caso>
    * def terreno = call read('classpath:comun/terreno.feature')
    Given path 'rental-requests'
    And header x-dev-user-id = personas.interesado
    And request alquiler(terreno.landId, '<inicio>', '<fin>')
    When method post
    Then status 400
    And match response.error.message == '<mensaje>'

    Examples:
      | caso                    | inicio     | fin        | mensaje                                         |
      | empezar en el pasado    | 2020-01-01 | 2095-06-30 | La fecha de inicio no puede ser anterior a hoy. |
      | terminar antes de empezar | 2095-06-30 | 2095-01-01 | Invalid rental period                         |
