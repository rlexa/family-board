Feature: Members
  Members are added on the members page; duplicate names are rejected
  client-side; deleting a member cascades to their owned items.

  Scenario: Add a member
    Given an empty board
    When I open the members page
    And I open the add-member form
    And I type the name "Ben"
    And I submit the add-member form
    Then the member "Ben" is listed

  Scenario: A duplicate name is rejected (case-insensitive)
    Given members:
      | name |
      | Anna |
    When I open the members page
    And I open the add-member form
    And I type the name "anna"
    And I submit the add-member form
    Then the name-taken error is shown

  Scenario: Deleting a member deletes their owned items
    Given members owning items:
      | member | item        |
      | Anna   | Milch kaufen |
    When I open the members page
    And I delete the member "Anna"
    And I confirm the member deletion
    Then the member "Anna" is gone
    And the item "Milch kaufen" owned by the member is gone