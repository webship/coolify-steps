@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test site is not, at its last step. tests/check-must-fail.js runs them and checks
  that each one fails with the message of its description, a hint and the page, so that a step that would pass
  anywhere is caught. They only read the site; nothing they try is saved.

  Scenario: An account is not another
    Fails with: No session is open as "administrator".
    Given I am logged in as "member"
    Then I should be logged in as "administrator"

  Scenario: A signed-in account is not a visitor
    Fails with: A session is open, and it should not be.
    Given I am logged in as "member"
    Then I should not be logged in

  Scenario: A visitor is not signed in
    Fails with: No session is open.
    When I try to log in with the email "visitor-1@example.com" and the password "Not-the-password-1"
    Then I should be logged in

  Scenario: An account that is not in the users registry
    Fails with: There is no account "manager" in worldParameters.users.
    Given I log in as "manager"

  Scenario: A wrong password is not refused with another message
    Fails with: The login form does not say "Account disabled".
    When I try to log in with the email "visitor-2@example.com" and the password "Not-the-password-1"
    Then the login should be refused with "Account disabled"

  Scenario: A right password is not refused
    Fails with: The login was not refused: the session of "member" is open.
    Given I log in as "member"
    Then the login should be refused with "These credentials do not match our records."

  Scenario: A visitor has no account menu
    Fails with: There is no account menu to sign out from: nobody is signed in on this page.
    When I try to log in with the email "visitor-3@example.com" and the password "Not-the-password-1"
    And I log out

  Scenario: The registration form is closed once the first account is there
    Fails with: The registration form is not there.
    When I register the first account as "administrator"

  Scenario: The menu has no such page
    Fails with: The menu has no link "Billing".
    Given I am logged in as "member"
    When I open "Billing" from the menu

  Scenario: The page has no such card
    Fails with: The page shows no card "Mainframe".
    Given I am logged in as "administrator"
    And I add a resource to the environment "staging" of the project "Webship"
    When I choose the "Mainframe" card

  Scenario: The page is not the onboarding
    Fails with: The onboarding does not show the "Project Setup" step.
    Given I am logged in as "member"
    Then the onboarding should show the "Project Setup" step

  Scenario: The page has no onboarding offer
    Fails with: The onboarding offers no project to create.
    Given I am logged in as "member"
    When I create the suggested project

  Scenario: The page has no setup summary
    Fails with: The setup does not list "Server: localhost" as done.
    Given I am logged in as "member"
    Then the setup should list "Server: localhost" as done

  Scenario: A project the team does not have is not listed
    Fails with: The page does not list "webship-no-project".
    Given I am logged in as "member"
    When I open "Projects" from the menu
    Then the page should list "webship-no-project"

  Scenario: A project the team has is listed
    Fails with: The page lists "Webship".
    Given I am logged in as "member"
    When I open "Projects" from the menu
    Then the page should not list "Webship"

  Scenario: No notice shows on a page that was only opened
    Fails with: No notice says "Application settings updated!".
    Given I am logged in as "member"
    Then I should see the notice "Application settings updated!"

  Scenario: There is no dialog to confirm on a page that was only opened
    Fails with: There is no dialog to confirm.
    Given I am logged in as "member"
    When I confirm the dialog

  Scenario: A project that is not there cannot be opened
    Fails with: The projects page lists no project "webship-no-project".
    Given I am logged in as "member"
    When I open the project "webship-no-project"

  Scenario: An environment that is not there cannot be opened
    Fails with: The project lists no environment "webship-no-env".
    Given I am logged in as "member"
    When I open the environment "webship-no-env" of the project "Webship"

  Scenario: A project that is not there cannot be deleted
    Fails with: There is no project "webship-no-project" to delete.
    Given I am logged in as "administrator"
    When I delete the project "webship-no-project"

  Scenario: An environment that is not there cannot be deleted
    Fails with: The project lists no environment "webship-no-env" to delete.
    Given I am logged in as "administrator"
    And I open the project "Webship"
    When I delete the environment "webship-no-env"

  Scenario: An environment cannot be made outside a project
    Fails with: There is no button or link "New environment" here.
    Given I am logged in as "administrator"
    When I create the environment "webship-test-env"

  Scenario: A server that is not there cannot be opened
    Fails with: The servers page lists no server "build-server".
    Given I am logged in as "member"
    When I open the server "build-server"

  Scenario: A server card does not show a text it lacks
    Fails with: The server "localhost" does not show "Unreachable".
    Given I am logged in as "member"
    When I open "Servers" from the menu
    Then the server "localhost" should show "Unreachable"

  Scenario: The server is not unready
    Fails with: The server is ready to host resources.
    Given I am logged in as "administrator"
    When I open the server "localhost"
    Then the server should not be ready

  Scenario: The projects page is not a server's page
    Fails with: The page is not a server's own page.
    Given I am logged in as "member"
    When I open "Projects" from the menu
    Then the server should be ready

  Scenario: A resource that is not there cannot be opened
    Fails with: The environment lists no resource "webship-no-app".
    Given I am logged in as "member"
    When I open the resource "webship-no-app" in the environment "production" of the project "Webship"

  Scenario: A resource that was never deployed is not running
    Fails with: The resource's status is not "Running".
    Given I am logged in as "member"
    And I open the resource "webship-web" in the environment "production" of the project "Webship"
    Then the resource status should be "Running"

  Scenario: A resource row does not show a text it lacks
    Fails with: The resource "webship-web" does not show "Running".
    Given I am logged in as "member"
    When I open the environment "production" of the project "Webship"
    Then the resource "webship-web" should show "Running"

  Scenario: A resource that was never deployed has no deployment
    Fails with: The page lists no deployment.
    Given I am logged in as "member"
    And I open the resource "webship-web" in the environment "production" of the project "Webship"
    Then the deployment should succeed within 20 seconds

  Scenario: A resource page has no deployment log
    Fails with: The page shows no deployment log.
    Given I am logged in as "member"
    And I open the resource "webship-web" in the environment "production" of the project "Webship"
    Then the deployment log should show "Rolling update completed."

  Scenario: A page without a resource has nothing to deploy
    Fails with: The page shows no resource to deploy.
    Given I am logged in as "administrator"
    When I open "Projects" from the menu
    And I deploy the resource

  Scenario: A page without a resource has nothing to delete
    Fails with: The page shows no resource to delete.
    Given I am logged in as "administrator"
    When I open "Projects" from the menu
    And I delete the resource

  Scenario: A resource menu has no such action
    Fails with: The "More actions" menu has no item "Teleport".
    Given I am logged in as "administrator"
    And I open the resource "webship-web" in the environment "production" of the project "Webship"
    When I choose "Teleport" from the "More actions" menu

  Scenario: A page without changes has nothing to save
    Fails with: The page offers no "Save changes" button: nothing was changed, or the page has no settings.
    Given I am logged in as "administrator"
    When I open "Projects" from the menu
    And I save the changes
