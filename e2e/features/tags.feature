Feature: Tags
  Tags are created through the edit dialog (the add-tag chip renders only
  while no tags exist) and filter the board when clicked.

  Scenario: Create a tag while no tags exist
    Given an empty board
    When I open the new-item dialog
    And I create the tag "Reisen" in the dialog
    And I enter the title "Paris"
    And I save the item
    Then the tag "Reisen" exists
    And the item "Paris" exists

  Scenario: Filtering by a tag toggles on re-click
    Given a board with tagged items:
      | title        | tags     |
      | Paris        | Reisen   |
      | Milch kaufen | Haushalt |
    When I open the board
    And I filter the board by the tag "Reisen"
    Then the "aufgaben" column contains the item "Paris"
    And the "aufgaben" column does not contain the item "Milch kaufen"
    When I click the tag chip "Reisen" again
    Then the "aufgaben" column contains the item "Milch kaufen"