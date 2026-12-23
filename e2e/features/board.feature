Feature: Board layout
  The board splits open items into Termine (today events, then next-7-days
  events below) and Aufgaben (todos plus legacy undated events). Aufgaben
  are ordered by priority and can be moved one step up or down.

  Scenario: Undated todos land in the Aufgaben column
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    Then the "aufgaben" column contains the item "Milch kaufen"
    And the "termine" column shows the hint "Nichts geplant."

  Scenario: Dated todos also land in Aufgaben (type wins over date)
    Given a board with:
      | title        | due_at                  | type |
      | Milch kaufen | 2026-12-16T13:00:00.000Z | todo |
    When I open the board
    Then the "aufgaben" column contains the item "Milch kaufen"
    And the "today" column does not contain the item "Milch kaufen"

  Scenario: Events are ordered by time within today
    Given a board with:
      | title        | due_at                  | type  |
      | Frühstück     | 2026-12-16T05:30:00.000Z | event |
      | Mittagessen   | 2026-12-16T10:00:00.000Z | event |
    When I open the board
    Then the "today" column lists the items in the order: Frühstück, Mittagessen

  Scenario: Today rows show a wall-clock time label
    # 13:00Z = 14:00 Berlin local (December = UTC+1).
    Given a board with:
      | title        | due_at                  | type  |
      | Zahnarzt     | 2026-12-16T13:00:00.000Z | event |
    When I open the board
    Then the "today" row "Zahnarzt" shows the time "14:00"
    And the "termine" column shows no empty hint

  Scenario: Upcoming rows show weekday, short date and time
    # 22:20Z Sunday Dec 20 = 23:20 Berlin local (December = UTC+1).
    Given a board with:
      | title         | due_at                  | type  |
      | Sonntagessen  | 2026-12-20T22:20:00.000Z | event |
    When I open the board
    Then the "upcoming" row "Sonntagessen" shows the label "So 20.12 23:20"

  Scenario: All-day events show no time today
    # UTC midnight sentinel = all-day.
    Given a board with:
      | title      | due_at                  | type  |
      | Geburtstag | 2026-12-16T00:00:00.000Z | event |
    When I open the board
    Then the "today" column contains the item "Geburtstag"
    And the "today" row "Geburtstag" shows no time

  Scenario: Aufgaben are ordered by priority, not title
    # Seeds receive priorities in insertion order: Zettel=0, Buch=1.
    Given a board with:
      | title            |
      | Zettel ablegen   |
      | Buch lesen        |
    When I open the board
    Then the "aufgaben" column lists the items in the order: Zettel ablegen, Buch lesen

  Scenario: Moving an Aufgabe down swaps it with the next one
    Given a board with:
      | title            |
      | Zettel ablegen   |
      | Buch lesen        |
    When I open the board
    And I move the "Zettel ablegen" Aufgabe down
    Then the "aufgaben" column lists the items in the order: Buch lesen, Zettel ablegen
    And the item "Zettel ablegen" has priority 1

  Scenario: Moving an Aufgabe up swaps it with the previous one
    Given a board with:
      | title            |
      | Zettel ablegen   |
      | Buch lesen        |
    When I open the board
    And I move the "Buch lesen" Aufgabe up
    Then the "aufgaben" column lists the items in the order: Buch lesen, Zettel ablegen
    And the item "Buch lesen" has priority 0

  Scenario: Completed Aufgaben keep their place in the ordering
    Given a board with:
      | title            |
      | Zettel ablegen   |
      | Buch lesen        |
    When I open the board
    And I toggle completion of "Zettel ablegen" in the "aufgaben" column
    Then the "aufgaben" column lists the items in the order: Zettel ablegen, Buch lesen

  Scenario: Move buttons are hidden while a member filter is active
    Given members owning items:
      | member | item          |
      | Anna   | Milch kaufen  |
    When I open the board
    And I filter the board by the member "Anna"
    Then the "aufgaben" row "Milch kaufen" has no move buttons

  Scenario: Row edit/delete actions appear only when the row is expanded
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    Then the "aufgaben" row "Milch kaufen" has no edit button
    And the "aufgaben" row "Milch kaufen" has no delete button
    When I click the title of the Aufgabe "Milch kaufen"
    Then the "aufgaben" row "Milch kaufen" shows the edit button
    And the "aufgaben" row "Milch kaufen" shows the delete button

  Scenario: Clicking the title of a plain event expands the tile, a second click collapses it
    Given a board with:
      | title     | due_at                  | type  |
      | Zahnarzt  | 2026-12-16T13:00:00.000Z | event |
    When I open the board
    Then the "today" row "Zahnarzt" is not expanded
    When I click the title of the "today" row "Zahnarzt"
    Then the "today" row "Zahnarzt" is expanded
    When I click the title of the "today" row "Zahnarzt"
    Then the "today" row "Zahnarzt" is not expanded

  Scenario: Aufgabe rows without sub-points expand too — tile floor, no sub-list
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    When I click the title of the Aufgabe "Milch kaufen"
    Then the "aufgaben" row "Milch kaufen" is expanded
    And the Aufgabe "Milch kaufen" shows no sub-points

  Scenario: Aufgaben with sub-points show a done counter
    Given a board with:
      | title        | type | substeps             |
      | Umzug planen | todo | ["Kartons", "Autos"] |
    When I open the board
    Then the Aufgabe "Umzug planen" shows counter "0 / 2"

  Scenario: Clicking the title expands the sub-points, a second click collapses them
    Given a board with:
      | title        | substeps             |
      | Umzug planen | ["Kartons", "Autos"] |
    When I open the board
    Then the Aufgabe "Umzug planen" shows no sub-points
    When I click the title of the Aufgabe "Umzug planen"
    Then the Aufgabe "Umzug planen" shows the sub-point "Kartons"
    And the Aufgabe "Umzug planen" shows the sub-point "Autos"
    When I click the title of the Aufgabe "Umzug planen"
    Then the Aufgabe "Umzug planen" shows no sub-points

  Scenario: Clicking the counter also toggles — the whole head is the hit area
    Given a board with:
      | title        | substeps             |
      | Umzug planen | ["Kartons", "Autos"] |
    When I open the board
    And I click the counter of the Aufgabe "Umzug planen"
    Then the Aufgabe "Umzug planen" shows the sub-point "Kartons"

  Scenario: Toggling a sub-point persists across a reload
    Given a board with:
      | title        | substeps    |
      | Umzug planen | ["Kartons"] |
    When I open the board
    And I click the title of the Aufgabe "Umzug planen"
    And I toggle the sub-point "Kartons" of the Aufgabe "Umzug planen"
    And I reload the app
    Then the Aufgabe "Umzug planen" shows counter "1 / 1"