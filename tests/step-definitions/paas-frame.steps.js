/**
 * @file The frame of the app: the menu of the sidebar, the cards a person chooses from (the onboarding's server
 * types, the kinds of resource), the onboarding's steps and summary, the lists of "Open …" cards and rows, and the
 * notices.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./paas-helpers');

/**
 * Open a page from the menu of the sidebar ("Projects", "Servers", "Dashboard"), as a person does, and let it load.
 *
 * Example #1: When I open "Projects" from the menu
 * Example #2: When I open "Servers" from the menu
 * Example #3: And we open "Dashboard" from the menu
 * Example #4: When open "Projects" from the menu
 * Example #5: Given I open "Servers" from the menu
 */
When(/^(?:I |we )*open "([^"]*)" from the menu$/, async function (name) {
  const menu = this.page.getByRole('navigation').filter({ has: this.page.getByRole('link', { name: 'Dashboard', exact: true }) });
  const link = menu.getByRole('link', { name, exact: true });
  await h.shown(this, link, {
    message: `The menu has no link "${name}".`,
    found: async () => `the menu offers ${h.quoted(await h.visibleTexts(menu.getByRole('link')))}`,
    hint: 'sign in first, and name a link as the menu shows it: When I open "Projects" from the menu',
  }, 'page');
  const href = await link.filter({ visible: true }).first().getAttribute('href');
  await h.clickLocator(this.page, link, name, { world: this });
  if (href) {
    const wanted = new URL(href, this.parameters.launchUrl).pathname;
    await h.reached(this, (url) => url.pathname === wanted, { message: `The "${name}" page did not open.` });
  }
});

/**
 * Choose a card of the page by its heading, as a person does: a server type of the onboarding ("This machine"), a
 * kind of resource ("Docker Image", "PostgreSQL"); the step waits until the page has moved past the cards.
 *
 * Example #1: When I choose the "This machine" card
 * Example #2: When I choose the "Docker Image" card
 * Example #3: And we choose the "Public Git Repository" card
 * Example #4: When choose the "Dockerfile" card
 * Example #5: When I choose the "PostgreSQL" card
 */
When(/^(?:I |we )*choose the "([^"]*)" card$/, async function (name) {
  const target = h.card(this, name);
  await h.shown(this, target, {
    message: `The page shows no card "${name}".`,
    found: async () => `the cards ${h.quoted(await h.cardNames(this))}`,
    hint: 'name a card by its heading, letter case included.',
  }, 'page');
  await h.clickLocator(this.page, target, name, { world: this });
  // A card leads on (the form of a kind of resource, the next step of the onboarding): wait until the page has moved
  // past the cards, so the next step finds what the card opened.
  await h.gone(this, h.card(this, name).filter({ visible: true }), {
    message: `The page did not move on after the card "${name}" was chosen.`,
    found: async () => `the notices ${h.quoted((await h.notices(this)).map((n) => n.text))}; ${await h.headings(this)}`,
    hint: 'a server that is not reachable keeps the onboarding on its cards: When I open the server "localhost"',
  }, 'page');
  await this.smartSettle();
});

/**
 * The onboarding (or any page) shows a step by its heading ("Choose Server Type", "Project Setup", "Setup
 * complete"); the step waits for it, so a server being checked over SSH is waited for (the page wait length).
 *
 * Example #1: Then the onboarding should show the "Project Setup" step
 * Example #2: Then the onboarding should show the "Choose Server Type" step
 * Example #3: And the onboarding should show the "Setup complete" step
 * Example #4: Then onboarding should show the "Project Setup" step
 * Example #5: Then the onboarding should not show the "Choose Server Type" step
 */
Then(/^(?:the )*onboarding should( not)* show the "([^"]*)" step$/, async function (not, name) {
  const heading = this.page.getByRole('main').getByRole('heading', { name, exact: true });
  const miss = {
    message: not ? `The onboarding still shows the "${name}" step.` : `The onboarding does not show the "${name}" step.`,
    found: async () => h.headings(this),
    hint: not ? 'a step goes once what it asks is done; a server is checked over SSH first.' : 'name a step by its heading; check the server is reachable first.',
  };
  if (not) await h.gone(this, heading, miss, 'page');
  else await h.shown(this, heading, miss, 'page');
});

/**
 * Create the project the onboarding offers (its button "Create "<name>"") and wait for the summary.
 *
 * Example #1: When I create the suggested project
 * Example #2: And we create the suggested project
 * Example #3: When create the suggested project
 * Example #4: Then I create the suggested project
 * Example #5: And I create the suggested project
 */
When(/^(?:I |we )*create the suggested project$/, async function () {
  const button = this.page.getByRole('main').getByRole('button', { name: /^Create "/ });
  await h.shown(this, button, {
    message: 'The onboarding offers no project to create.',
    found: async () => `the buttons ${h.quoted(await h.visibleTexts(this.page.getByRole('main').getByRole('button')))}`,
    hint: 'the offer is on the "Project Setup" step: Then the onboarding should show the "Project Setup" step',
  }, 'page');
  await h.clickLocator(this.page, button, 'the suggested project', { world: this });
});

/**
 * The onboarding's summary lists an item as done (its line carries the "Done" mark): "Server: localhost", "Project:
 * My first project", "Docker Engine".
 *
 * Example #1: Then the setup should list "Server: localhost" as done
 * Example #2: Then the setup should list "Project: My first project" as done
 * Example #3: And the setup should list "Docker Engine" as done
 * Example #4: Then setup should list "Server: localhost" as done
 * Example #5: Then the setup should not list "Server: remote" as done
 */
Then(/^(?:the )*setup should( not)* list "([^"]*)" as done$/, async function (not, text) {
  const main = this.page.getByRole('main');
  const done = main.locator('div, li').filter({ has: this.page.getByRole('img', { name: 'Done', exact: true }) });
  const lines = async () => (await h.visibleTexts(done)).filter((t) => t.length < 120);
  const item = done.filter({ hasText: text });
  const miss = {
    message: not ? `The setup lists "${text}" as done.` : `The setup does not list "${text}" as done.`,
    found: async () => `the items done ${h.quoted(await lines())}`,
    hint: 'the summary is the last step of the onboarding: Then the onboarding should show the "Setup complete" step',
  };
  if (not) await h.gone(this, item, miss, 'lookup');
  else await h.shown(this, item, miss, 'page');
});

/**
 * The list of the page (projects, environments, resources, servers) has an item of that name, by the link that
 * opens it ("Open <name>"), or has none; it is read again until it holds, so an item an action adds or removes is
 * waited for.
 *
 * Example #1: Then the page should list "Webship"
 * Example #2: Then the page should not list "webship-test-project"
 * Example #3: And the page should list "production"
 * Example #4: Then page should list "webship-web"
 * Example #5: Then the page should not list "webship-test-app"
 */
Then(/^(?:the )*page should( not)* list "([^"]*)"$/, async function (not, name) {
  await h.listDrawn(this);
  await h.eventually(this, () => h.listedNames(this), (names) => names.includes(name) !== !!not, {
    message: not ? `The page lists "${name}".` : `The page does not list "${name}".`,
    found: (names) => `the items ${h.quoted(names)}`,
    hint: not ? 'an item goes once the app has removed it; check the notice of the action.' : 'name an item as its card or row shows it, whole.',
  });
});

/**
 * A notice of the app shows (a status message at the corner of the page: "Application settings updated!",
 * "Project created."), or none of that text does; the step waits for it.
 *
 * Example #1: Then I should see the notice "Application settings updated!"
 * Example #2: Then I should not see the notice "Error"
 * Example #3: And we should see the notice "updated"
 * Example #4: Then should see the notice "Success"
 * Example #5: Then I should see the notice "Application settings updated!"
 */
Then(/^(?:I |we )*should( not)* see the notice "([^"]*)"$/, async function (not, text) {
  const notice = this.page.locator(h.sel(this, 'notice')).filter({ hasText: text });
  const miss = {
    message: not ? `A notice says "${text}".` : `No notice says "${text}".`,
    found: async () => `the notices ${h.quoted((await h.notices(this)).map((n) => n.text))}`,
    hint: 'a notice shows for some seconds after the action; check it right after the action that makes it.',
  };
  if (not) await h.gone(this, notice, miss, 'lookup');
  else await h.shown(this, notice, miss, 'step');
});

/**
 * Confirm the confirmation dialog that is open (deleting, stopping), as a person does: leave the server's images
 * (uncheck "Run Docker Cleanup" when it is offered), type the name the dialog shows, give the password of the account
 * signed in in this scenario when it asks for it, and press its last button; the dialog must close.
 *
 * Example #1: When I confirm the dialog
 * Example #2: And we confirm the dialog
 * Example #3: When confirm the dialog
 * Example #4: Then I confirm the dialog
 * Example #5: And I confirm the dialog
 */
When(/^(?:I |we )*confirm the dialog$/, async function () {
  await h.confirmDialog(this);
});
