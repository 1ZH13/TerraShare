@ignore
Feature: Una petición como la persona indicada

  Scenario: Enviar
    Given url apiUrl + '/' + ruta
    And headers como(persona)
    And request cuerpo
    When method metodo
