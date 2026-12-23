Feature: Item lifecycle
  Items are created through the new-item dialog — Aufgaben can be drafted
  with sub-points — edited from any board row, and completed and deleted
  from the board. The type invariant holds in the form: a Termin requires a
  due date, an Aufgabe never has one, and the type cannot be changed when
  editing an existing item.

  Scenario: Create a todo assigned to a member
    Given members:
      | name |
      | Anna |
    When I open the new-item dialog
    And I enter the title "Milch kaufen"
    And I assign the item to member "Anna"
    And I save the item
    Then the item "Milch kaufen" exists
    And the item "Milch kaufen" has no due date

  Scenario: The create dialog focuses the title input
    Given an empty board
    When I open the new-item dialog
    Then the title input is focused

  Scenario: Aufgabe type hides the due date field
    Given an empty board
    When I open the new-item dialog
    And I choose the type "Aufgabe"
    Then the dialog does not offer a due date field

  Scenario: Termin type cannot be saved without a due date
    Given an empty board
    When I open the new-item dialog
    And I enter the title "Zahnarzt"
    And I choose the type "Termin"
    And I save the item
    Then the dialog stays open
    And the item "Zahnarzt" does not exist
    When I set the due date to "2026-12-16T14:30"
    And I save the item
    Then the item "Zahnarzt" exists

  Scenario: Create an event with a wall-clock time
    Given an empty board
    When I open the new-item dialog
    And I enter the title "Zahnarzt"
    And I choose the type "Termin"
    And I set the due date to "2026-12-16T14:30"
    And I save the item
    Then the item "Zahnarzt" exists
    And the item "Zahnarzt" is due at "2026-12-16T14:30"

  Scenario: Create an Aufgabe with drafted sub-points
    Given an empty board
    When I open the new-item dialog
    And I enter the title "Umzug planen"
    And I draft the sub-point "Kartons"
    And the dialog shows the drafted sub-point "Kartons"
    And I draft the sub-point "Autos"
    And I save the item
    Then the item "Umzug planen" exists
    And the Aufgabe "Umzug planen" shows counter "0 / 2"
    And the Aufgabe "Umzug planen" has the saved sub-point "Kartons"
    And the Aufgabe "Umzug planen" has the saved sub-point "Autos"

  Scenario: Complete an item from the board
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I toggle completion of "Milch kaufen" in the "aufgaben" column
    Then the item "Milch kaufen" is marked completed

  Scenario: Delete an item after confirming
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I delete "Milch kaufen" from the "aufgaben" column
    And I confirm the deletion
    Then the item "Milch kaufen" does not exist

  Scenario: Cancelling the delete confirmation keeps the item
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I delete "Milch kaufen" from the "aufgaben" column
    And I cancel the deletion
    Then the item "Milch kaufen" exists

  Scenario: Edit an Aufgabe from the board
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I edit the "Milch kaufen" item in the "aufgaben" column
    And I enter the title "Einkaufsliste"
    And I save the item
    Then the item "Einkaufsliste" exists
    And the item "Milch kaufen" does not exist

  Scenario: Editing an existing item locks the type select
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I edit the "Milch kaufen" item in the "aufgaben" column
    Then the type select is disabled

  Scenario: The edit dialog offers no delete action
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I edit the "Milch kaufen" item in the "aufgaben" column
    Then the dialog offers no delete button