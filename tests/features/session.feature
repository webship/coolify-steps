Feature: Signing in and out
  As a person who runs the self-hosted PaaS
  I want to sign in with my account and sign out again
  So that only the people of the team reach the servers and the resources

  Scenario: The administrator signs in and out
    Given I am logged in as "administrator"
    Then I should be logged in as "administrator"
    When I log out
    Then I should not be logged in

  Scenario: A member signs in
    Given I am logged in as "member"
    Then I should be logged in as "member"
    And I should not be logged in as "administrator"

  Scenario: A wrong password is refused
    When I try to log in as "member" with a wrong password
    Then the login should be refused with "These credentials do not match our records."
    And I should not be logged in

  Scenario: An unknown account is refused
    When I try to log in with the email "nobody@example.com" and the password "Not-the-password-1"
    Then the login should be refused with "do not match our records"
