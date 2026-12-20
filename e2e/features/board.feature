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