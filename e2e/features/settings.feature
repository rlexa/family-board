Feature: Settings
  The theme applies live and persists across reloads via the cached state;
  clicking the backdrop cancels the dialog.

  Scenario: Theme applies live and persists
    Given an empty board
    When I open the app
    And I open the settings dialog
    And I select the theme "Hell"
    Then the page theme is "light"
    When I reload the app
    Then the page theme is "light"

  Scenario: Clicking the backdrop closes the dialog
    Given an empty board
    When I open the app
    And I open the settings dialog
    And I click the backdrop
    Then the settings dialog is closed