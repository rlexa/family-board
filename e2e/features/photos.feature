Feature: Photos and idle views
  Clicking the clock enters the idle slideshow, which rotates every 15 s;
  during the night window (22:00–07:00 local) the idle view is the night clock.

  Scenario: Slideshow rotates on the 15 s tick
    # start-server.ts seeds photo-a/b/c.jpg with descending mtimes → order a, b, c.
    Given an empty board
    When I open the board
    And I click the clock
    Then the slideshow is shown
    And the slideshow shows the photo "photo-a.jpg"
    When I fast-forward 15 seconds
    Then the slideshow shows the photo "photo-b.jpg"

  Scenario: Night window shows the night clock, not the slideshow
    Given an empty board
    When I switch to the night clock
    And I click the clock
    Then the night clock shows "22:00"
    And no slideshow is shown