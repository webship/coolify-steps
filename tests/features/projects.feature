Feature: Projects and environments
  As a person who deploys applications
  I want to group my resources in projects and environments
  So that each application has a place of its own for each stage

  Scenario: The projects page lists the projects of the team
    Given I am logged in as "administrator"
    When I open "Projects" from the menu
    Then the page should list "Webship"
    And the page should not list "webship-test-project"

  Scenario: A project lists its environments
    Given I am logged in as "member"
    When I open the project "Webship"
    Then the page should list "production"
    And the page should list "staging"

  Scenario: Make a project with an environment of its own, then delete both
    Given I am logged in as "administrator"
    And there is no project "webship-test-project"
    When I create the project "webship-test-project" described as "Made by a scenario"
    When I open the project "webship-test-project"
    Then the page should list "production"
    When I create the environment "webship-test-env"
    And I open the project "webship-test-project"
    Then the page should list "webship-test-env"
    When I delete the environment "webship-test-env"
    Then the page should not list "webship-test-env"
    When I delete the project "webship-test-project"
    Then the page should not list "webship-test-project"
