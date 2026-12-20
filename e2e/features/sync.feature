Feature: Sync reliability
  Writes go through the IndexedDB queue: offline ops replay without
  double application, network failures keep the op queued, and server
  rejections surface a toast and drop the op (it would re-fail forever).

  Scenario: Offline edit replays after going back online
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I go offline
    And I toggle completion of "Milch kaufen" in the "aufgaben" column
    Then the queue holds 1 op(s)
    When I go back online
    And I reload the app
    Then the item "Milch kaufen" is marked completed
    And the queue is empty

  Scenario: A blocked sync endpoint keeps the op queued without a toast
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I block the sync endpoint
    And I toggle completion of "Milch kaufen" in the "aufgaben" column
    Then the queue holds 1 op(s)
    And no toast is shown
    When I lift the sync block
    And I reload the app
    Then the item "Milch kaufen" is marked completed
    And the queue is empty

  Scenario: Ops rejected by the server are discarded and show a toast
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I make the server reject every op with reason "boom"
    And I toggle completion of "Milch kaufen" in the "aufgaben" column
    Then the save-failed toast is shown
    And the queue is empty
    When I lift the sync block
    And I reload the app
    Then the item "Milch kaufen" is not marked completed

  Scenario: Replaying a drained request applies no changes (opId dedupe)
    Given a board with:
      | title        |
      | Milch kaufen |
    When I open the board
    And I record the drained sync request
    And I toggle completion of "Milch kaufen" in the "aufgaben" column
    Then the item "Milch kaufen" is marked completed
    And the queue is empty
    When replaying the recorded request applies no changes: Milch kaufen

  Scenario: Two offline clients creating items with colliding priorities
    # Both windows compute "bucket max + 1" = 2 while offline and send it.
    # The server sanitizes the colliding insert to the bottom slot, so moves
    # on the sanitized item keep working (before the fix both sat at 2 and
    # the move was a silent no-op).
    Given a board with:
      | title          |
      | Zettel ablegen |
      | Buch lesen     |
    When I open the board
    And the second window opens the board
    And I go offline
    And the second window goes offline
    When I open the new-item dialog
    And I enter the title "Eierschwammerl"
    And I save the item
    And the second window opens the new-item dialog
    And the second window enters the title "Bruschetta"
    And the second window saves the item
    When I go back online
    And I reload the app
    And the item "Eierschwammerl" exists
    When the second window goes back online
    And the second window reloads the app
    And the item "Bruschetta" exists
    Then the item "Eierschwammerl" has priority 2
    And the item "Bruschetta" has priority 3
    And the "aufgaben" column contains the item "Bruschetta"
    When I move the "Bruschetta" Aufgabe up
    Then the "aufgaben" column lists the items in the order: Zettel ablegen, Buch lesen, Bruschetta, Eierschwammerl