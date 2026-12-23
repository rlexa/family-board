Feature: Recurrence
  Weekly occurrences expand forward from the base date into the Termine
  windows; occurrences beyond the upcoming window are not shown. Editing a
  recurring entry changes the whole series — the base item row, from which
  every occurrence derives.

  Scenario: Weekly occurrence lands in today and the upcoming window
    # Base Wed Dec 16 09:00Z → occurrences Dec 16 (today) and Dec 23 (upcoming);
    # Dec 30 falls outside every stack.
    Given a board with:
      | title         | due_at                  | type  | recurrence                  |
      | Wochenmeeting | 2026-12-16T09:00:00.000Z | event | {"freq": "weekly", "interval": 1} |
    When I open the board
    Then the "today" column contains the item "Wochenmeeting"
    And the "upcoming" column contains the item "Wochenmeeting"
    And the "aufgaben" column does not contain the item "Wochenmeeting"

  Scenario: Weekly occurrence beyond the upcoming window is absent
    Given a board with:
      | title         | due_at                  | type  | recurrence                 |
      | Monatsmeeting | 2026-12-16T09:00:00.000Z | event | {"freq": "monthly", "interval": 1} |
    When I open the board
    Then the "today" column contains the item "Monatsmeeting"
    And the "upcoming" column does not contain the item "Monatsmeeting"

  Scenario: Editing an occurrence renames the whole series
    Given a board with:
      | title         | due_at                  | type  | recurrence                 |
      | Wochenmeeting | 2026-12-16T09:00:00.000Z | event | {"freq": "weekly", "interval": 1} |
    When I open the board
    And I edit the "Wochenmeeting" item in the "today" column
    And I enter the title "Teammeeting"
    And I save the item
    Then the "today" column contains the item "Teammeeting"
    And the "upcoming" column contains the item "Teammeeting"
    And the "today" column does not contain the item "Wochenmeeting"