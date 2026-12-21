Feature: Resources
  As a person who deploys applications
  I want to add an application from a container image, deploy it and remove it
  So that I can run software on my server from the dashboard

  Scenario: An environment lists its resources and their state
    Given I am logged in as "member"
    When I open the environment "production" of the project "Webship"
    Then the page should list "webship-web"
    And the resource "webship-web" should show "Application"
    When I open the resource "webship-web"
    Then the resource status should be "Exited"

  Scenario: Add an application from an image, deploy it, stop it and delete it
    Given I am logged in as "administrator"
    And there is no resource "webship-test-app" in the environment "production" of the project "Webship"
    When I add a resource to the environment "production" of the project "Webship"
    And I choose the "Docker Image" card
    And I fill in "Image name" with "nginx"
    And I fill in "Tag" with "alpine"
    And I press "Create application"
    Then the resource status should be "Exited"
    When I fill in "Name" with "webship-test-app"
    And I save the changes
    Then I should see the notice "Application settings updated!"
    When I deploy the resource
    Then the deployment should succeed
    And the deployment log should show "Rolling update completed."
    And the deployment log should not show "Deployment failed"
    And the resource status should be "Running"
    When I choose "Stop" from the "More actions" menu
    And I confirm the dialog
    Then the resource status should be "Exited" within 60 seconds
    When I delete the resource
    Then the page should not list "webship-test-app"
    And the page should list "webship-web"
