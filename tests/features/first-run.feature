@first-run
Feature: The first run of a new instance
  As the person who installed the self-hosted PaaS
  I want to make the root account and connect the first server
  So that the instance is ready to deploy

  # Runs once, on a site built with FIRST_RUN=1, in the minutes after its start:
  #   CUCUMBER_TAGS=@first-run npx cucumber-js
  Scenario: Register the root account and walk the onboarding on this machine
    When I register the first account as "administrator"
    Then the onboarding should show the "Welcome to Coolify" step
    When I press "Continue"
    Then the onboarding should show the "Choose Server Type" step
    When I choose the "This machine" card
    Then the onboarding should show the "Project Setup" step
    When I create the suggested project
    Then the onboarding should show the "Setup complete" step
    And the setup should list "Server: localhost" as done
    And the setup should list "Project: My first project" as done
    When I press "Go to dashboard"
    Then I should be logged in as "administrator"
    And the page should list "My first project"
