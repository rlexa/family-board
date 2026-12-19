Feature: Board layout
  The board splits open items into Heute, Nächste 7 Tage and Ohne Datum,
  ordered and time-labelled per column rules.

  Scenario: Undated items land in the undated column
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    Then the "undated" column contains the item "Milch kaufen"
    And the "today" column shows the hint "Nichts geplant."
    And the "upcoming" column shows the hint "Steht nichts an."

  Scenario: Dated items are ordered by time within today
    Given a board with:
      | title        | due_at                |
      | Frühstück     | 2026-12-16T05:30:00.000Z |
      | Mittagessen   | 2026-12-16T10:00:00.000Z |
    When I open the board
    Then the "today" column lists the items in the order: Frühstück, Mittagessen

  Scenario: Today rows show a wall-clock time label
    # 13:00Z = 14:00 Berlin local (December = UTC+1).
    Given a board with:
      | title        | due_at                |
      | Milch kaufen | 2026-12-16T13:00:00.000Z |
    When I open the board
    Then the "today" row "Milch kaufen" shows the time "14:00"

  Scenario: All-day items show no time today
    # UTC midnight sentinel = all-day.
    Given a board with:
      | title      | due_at                |
      | Geburtstag | 2026-12-16T00:00:00.000Z |
    When I open the board
    Then the "today" column contains the item "Geburtstag"
    And the "today" row "Geburtstag" shows no time