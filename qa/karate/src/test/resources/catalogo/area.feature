Feature: Filtro del catálogo por área

  Background:
    * url apiUrl
    * path 'lands'
    * param pageSize = 100

  Scenario Outline: FIL-01 Con <caso>, solo salen terrenos dentro del rango
    * params { areaMin: <min>, areaMax: <max> }
    When method get
    Then status 200
    * def areas = response.data.items.map(x => x.area)
    And assert areas.length > 0
    And assert areas.every(a => a >= <desde> && a <= <hasta>)
    And match response.data.pagination.totalItems == areas.length

    Examples:
      | caso      | min  | max  | desde | hasta  |
      | un mínimo | 50   | null | 50    | 999999 |
      | un máximo | null | 50   | 0     | 50     |
      | los dos   | 20   | 60   | 20    | 60     |

  Scenario Outline: FIL-02 Se rechaza <caso>
    * params { areaMin: '<min>', areaMax: '<max>' }
    When method get
    Then status 400
    And match response.error.code == 'VALIDATION_ERROR'

    Examples:
      | caso                    | min   | max |
      | un mínimo mayor         | 60    | 20  |
      | un área negativa        | -1    | 20  |
      | un texto                | mucho | 20  |
