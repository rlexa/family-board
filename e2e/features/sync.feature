Feature: Sync reliability
  Writes go through the IndexedDB queue: offline ops replay without
  double application, failed drains keep the op queued, and server
  rejections surface a toast.

  Scenario: Offline edit replays after going back online
    Given a board with:
      | title        | due_at                |
      | Milch kaufen | 2026-12-16T13:00:00.000Z |
    When I open the board
    And I go offline
    And I toggle completion of "Milch kaufen" in the "today" column
    Then the queue holds 1 op(s)
    When I go back online
    And I reload the app
    Then the item "Milch kaufen" is marked completed
    And the queue is empty

  Scenario: A blocked sync endpoint keeps the op queued without a toast
    Given a board with:
      | title        | due_at                |
      | Milch kaufen | 2026-12-16T13:00:00.000Z |
    When I open the board
    And I block the sync endpoint
    And I toggle completion of "Milch kaufen" in the "today" column
    Then the queue holds 1 op(s)
    And no toast is shown
    When I lift the sync block
    And I reload the app
    Then the item "Milch kaufen" is marked completed
    And the queue is empty

  Scenario: Server-rejected ops keep the queue and show a toast
    Given a board with:
      | title        | due_at                |
      | Milch kaufen | 2026-12-16T13:00:00.000Z |
    When I open the board
    And I make the server reject every op with reason "boom"
    And I toggle completion of "Milch kaufen" in the "today" column
    Then the save-failed toast is shown
    And the queue holds 1 op(s)
    When I lift the sync block
    And I reload the app
    Then the item "Milch kaufen" is marked completed
    And the queue is empty

  Scenario: Replaying a drained request applies no changes (opId dedupe)
    Given a board with:
      | title        | due_at                |
      | Milch kaufen | 2026-12-16T13:00:00.000Z |
    When I open the board
    And I record the drained sync request
    And I toggle completion of "Milch kaufen" in the "today" column
    Then the item "Milch kaufen" is marked completed
    And the queue is empty
    When replaying the recorded request applies no changes: Milch kaufen