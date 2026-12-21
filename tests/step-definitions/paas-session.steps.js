/**
 * @file Signing in and out of the self-hosted PaaS, who is signed in, and the first-run registration of its first
 * account.
 */
const { Before, Given, When, Then } = require('@cucumber/cucumber');
const h = require('./paas-helpers');

// webship-js fills the selector registry in its own Before hook, which is registered first: the preset's names are
// added after it, so the project's own names win.
Before(function () {
  h.mergeSelectorPreset(this);
  this.__paasHandle = null;
});

/**
 * Opens the sign-in page from no session, fills its form and presses "Login".
 *
 * @param {object} world - The cucumber World.
 * @param {string} email - The email address.
 * @param {string} password - The password.
 */
async function submitSignIn(world, email, password) {
  // A new sign-in starts from no session: the app keeps its session in a cookie.
  await world.context.clearCookies();
  await h.openPage(world, 'login');
  const button = world.page.getByRole('button', { name: 'Login', exact: true });
  await h.shown(world, button, {
    message: 'There is no sign-in form on the sign-in page of the app.',
    found: async () => h.headings(world),
    hint: 'check launchUrl in cucumber.js: it is the address of the app.',
  }, 'page');
  await h.fillLocator(world.page, world.page.getByLabel('Email', { exact: true }), email, 'Email');
  await h.fillLocator(world.page, world.page.getByLabel('Password', { exact: true }), password, 'Password');
  await h.clickLocator(world.page, button, 'Login', { world });
}

/**
 * The sessions this run opened, by account handle: the browser storage of each, so a later scenario of the same
 * account starts from it instead of sending the sign-in form again (the app allows five sign-ins a minute for an
 * address; a suite of many scenarios would meet that limit). A session the app no longer knows is dropped and the
 * form is used. worldParameters.paas.reuseSessions: false always uses the form.
 */
const SESSIONS = new Map();

/**
 * Starts from the session this run saved for an account, when there is one and the app still knows it: the account
 * menu of the dashboard names the account.
 *
 * @param {object} world - The cucumber World.
 * @param {string} handle - The handle of the account.
 * @returns {Promise<boolean>} True when the session was taken up again.
 */
async function resumeSession(world, handle) {
  const saved = SESSIONS.get(handle);
  if (!saved || h.settings(world).reuseSessions === false) return false;
  await world.replaceContext({ storageState: saved });
  await h.openPage(world, '');
  if ((await h.signedInAs(world)) === h.displayName(world, handle)) return true;
  SESSIONS.delete(handle);
  return false;
}

/**
 * Signs in as an account of worldParameters.users and proves the session from the account menu of the page, which
 * names the account.
 *
 * @param {object} world - The cucumber World.
 * @param {string} handle - The handle of the account.
 */
async function signIn(world, handle) {
  const user = h.resolveUser(world, handle);
  if (await resumeSession(world, handle)) {
    world.__paasHandle = handle;
    return;
  }
  await submitSignIn(world, user.username, user.password);
  await h.reached(world, (url) => !/\/login$/.test(url.pathname), {
    message: `The sign-in as "${handle}" did not leave the sign-in page.`,
    found: async () => {
      const said = await h.formAlert(world);
      return said ? `the sign-in page says "${said}"` : 'no message at all';
    },
    hint: 'check the email address and the password of the account in worldParameters.users, and that the build made it (ACCOUNTS_ONLY=1 .github/scripts/build-ddev-site.sh makes the accounts again); the app allows five sign-ins a minute for an address.',
  });
  const who = await h.signedInAs(world);
  const wanted = h.displayName(world, handle);
  if (who !== wanted) {
    throw h.failure(world.page, `The sign-in as "${handle}" did not open a session of "${wanted}".`, {
      found: who ? `the account menu names "${who}"` : `no account menu; ${await h.headings(world)}`,
      hint: 'an account that has not finished the onboarding lands on it: finish it first, or give the account its "name" in worldParameters.users.',
    });
  }
  world.__paasHandle = handle;
  SESSIONS.set(handle, await world.context.storageState());
}

/**
 * Sign in through the sign-in form as an account of worldParameters.users, by its handle, and prove the session from
 * the account menu of the page (it names the account).
 *
 * Example #1: Given I log in as "administrator"
 * Example #2: When I log in as "member"
 * Example #3: And we log in as "administrator"
 * Example #4: Given log in as "member"
 * Example #5: When I log in as "administrator"
 */
When(/^(?:I |we )*log in as "([^"]*)"$/, async function (handle) {
  await signIn(this, handle);
});

/**
 * A session of an account of worldParameters.users, opened through the sign-in form, as the first step of a scenario
 * (each scenario starts with a browser of its own). The account menu proves it.
 *
 * Example #1: Given I am logged in as "administrator"
 * Example #2: Given I am logged in as "member"
 * Example #3: And we are logged in as "administrator"
 * Example #4: Given am logged in as "member"
 * Example #5: Given I am logged in as "administrator"
 */
Given(/^(?:I |we )*(?:am|are) logged in as "([^"]*)"$/, async function (handle) {
  await signIn(this, handle);
});

/**
 * Try to sign in with an email address and a password a scenario gives (for the refusals): the step only fills and
 * sends the form; the next step says what the page should show.
 *
 * Example #1: When I try to log in with the email "administrator@example.com" and the password "wrong-password"
 * Example #2: When I try to log in with the email "nobody@example.com" and the password "Not-the-password-1"
 * Example #3: And we try to log in with the email "member@example.com" and the password "123"
 * Example #4: When try to log in with the email "member@example.com" and the password "not-it"
 * Example #5: When I try to log in with the email "someone@example.org" and the password "secret"
 */
When(/^(?:I |we )*try to log in with the email "([^"]*)" and the password "([^"]*)"$/, async function (email, password) {
  await submitSignIn(this, email, password);
});

/**
 * Try to sign in as an account of worldParameters.users with a password that is not its own.
 *
 * Example #1: When I try to log in as "administrator" with a wrong password
 * Example #2: When I try to log in as "member" with a wrong password
 * Example #3: And we try to log in as "administrator" with a wrong password
 * Example #4: When try to log in as "member" with a wrong password
 * Example #5: Given I try to log in as "administrator" with a wrong password
 */
When(/^(?:I |we )*try to log in as "([^"]*)" with a wrong password$/, async function (handle) {
  const user = h.resolveUser(this, handle);
  await submitSignIn(this, user.username, `${user.password}-not-it`);
});

/**
 * The sign-in or the registration form refused what it was sent, with a message in its alert ("These credentials do
 * not match our records."), and no session is open.
 *
 * Example #1: Then the login should be refused with "These credentials do not match our records."
 * Example #2: Then the registration should be refused with "The password field confirmation does not match."
 * Example #3: And the login should be refused with "do not match our records"
 * Example #4: Then login should be refused with "These credentials"
 * Example #5: Then the registration should be refused with "confirmation does not match"
 */
Then(/^(?:the )*(login|registration) should be refused with "([^"]*)"$/, async function (form, message) {
  const said = this.page.locator(h.sel(this, 'form alert')).filter({ hasText: message });
  try {
    await said.first().waitFor({ state: 'visible', timeout: h.waitBudget(this, 'step') });
  } catch (e) {
    if (!h.isTimeout(e)) throw e;
    const who = await h.signedInAs(this);
    if (who) {
      throw h.failure(this.page, `The ${form} was not refused: the session of "${who}" is open.`, {
        hint: 'check the values the scenario gives; a refusal needs a wrong one.',
      });
    }
    const text = await h.formAlert(this);
    throw h.failure(this.page, `The ${form} form does not say "${message}".`, {
      found: text ? `it says "${text}"` : 'no message at all',
      hint: 'use the message as the form shows it above its fields, letter case included.',
    });
  }
});

/**
 * Sign out through the account menu at the foot of the sidebar ("Log out"), then prove the session ended: the
 * sign-in form shows.
 *
 * Example #1: When I log out
 * Example #2: And we log out
 * Example #3: When log out
 * Example #4: Then I log out
 * Example #5: And I log out
 */
When(/^(?:I |we )*log out$/, async function () {
  const page = this.page;
  const menu = h.accountMenu(this);
  await h.shown(this, menu, {
    message: 'There is no account menu to sign out from: nobody is signed in on this page.',
    hint: 'sign in first: Given I am logged in as "member"',
  }, 'page');
  await h.clickLocator(page, menu, 'the account menu', { world: this });
  await h.clickLocator(page, page.getByRole('button', { name: 'Log out', exact: true }), 'Log out', { world: this });
  await h.shown(this, page.getByRole('button', { name: 'Login', exact: true }), {
    message: 'The session did not end: the sign-in form did not show after "Log out".',
    hint: 'check that the account menu offers "Log out".',
  }, 'page');
  if (this.__paasHandle) SESSIONS.delete(this.__paasHandle);
  this.__paasHandle = null;
});

/**
 * Who is signed in, from the account menu of the page: any account, or the account of a handle (its "name" in
 * worldParameters.users). "not" holds when the page shows the sign-in form or another account.
 *
 * Example #1: Then I should be logged in as "administrator"
 * Example #2: Then I should not be logged in
 * Example #3: And we should be logged in as "member"
 * Example #4: Then I should be logged in
 * Example #5: Then I should not be logged in as "member"
 */
Then(/^(?:I |we )*should( not)* be logged in(?: as "([^"]*)")?$/, async function (not, handle) {
  const who = await h.signedInAs(this);
  const wanted = handle ? h.displayName(this, handle) : null;
  const holds = wanted ? who === wanted : !!who;
  if (holds === !!not) {
    throw h.failure(this.page, not
      ? `A session is open${handle ? ` as "${handle}"` : ''}, and it should not be.`
      : `No session is open${handle ? ` as "${handle}"` : ''}.`, {
      found: who ? `the account menu names "${who}"` : 'the sign-in form, or a page without the account menu',
      hint: not ? 'sign out first: When I log out' : `sign in first: Given I am logged in as "${handle || 'administrator'}"`,
    });
  }
});

/**
 * Register the first account of a new instance (it becomes the root account) through the registration form, with
 * the name, the email address and the password of an account of worldParameters.users, and prove the app took it:
 * the page leaves the registration form. Only a new instance shows the form, in the minutes after its start.
 *
 * Example #1: When I register the first account as "administrator"
 * Example #2: Given I register the first account as "administrator"
 * Example #3: And we register the first account as "administrator"
 * Example #4: When register the first account as "owner"
 * Example #5: When I register the first account as "root"
 */
When(/^(?:I |we )*register the first account as "([^"]*)"$/, async function (handle) {
  SESSIONS.delete(handle);
  const page = this.page;
  const user = h.resolveUser(this, handle);
  await this.context.clearCookies();
  await h.openPage(this, 'register');
  const button = page.getByRole('button', { name: 'Create account', exact: true });
  await h.shown(this, button, {
    message: 'The registration form is not there.',
    found: async () => {
      const said = await h.formAlert(this);
      return said ? `the page says "${said}"` : (await h.headings(this));
    },
    hint: 'only a new instance shows it, for some minutes after its start: build the site with FIRST_RUN=1 and run this scenario at once.',
  }, 'page');
  await h.fillLocator(page, page.getByLabel('Name', { exact: true }), h.displayName(this, handle), 'Name');
  await h.fillLocator(page, page.getByLabel('Email', { exact: true }), user.username, 'Email');
  await h.fillLocator(page, page.getByLabel('Password', { exact: true }), user.password, 'Password');
  await h.fillLocator(page, page.getByLabel('Password again', { exact: true }), user.password, 'Password again');
  await h.clickLocator(page, button, 'Create account', { world: this });
  await h.reached(this, (url) => !/\/register$/.test(url.pathname), {
    message: `The registration of "${handle}" did not leave the registration form.`,
    found: async () => {
      const said = await h.formAlert(this);
      return said ? `the form says "${said}"` : 'no message at all';
    },
    hint: 'check the password of the account: the app asks for 8 characters with upper and lower case, a number and a symbol.',
  });
  this.__paasHandle = handle;
});
