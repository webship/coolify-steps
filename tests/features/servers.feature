Feature: Servers
  As a person who deploys applications
  I want to see the servers my resources run on
  So that I know they are reachable before I deploy

  Scenario: The first server is ready
    Given I am logged in as "administrator"
    When I open "Servers" from the menu
    Then the server "localhost" should show "This is the server"
    When I open the server "localhost"
    Then the server should be ready

  Scenario: A member sees the servers of the team
    Given I am logged in as "member"
    When I open "Servers" from the menu
    Then the server "localhost" should show "localhost"
