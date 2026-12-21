/**
 * @file The resources of an environment (an application from a container image, among others): add one, open it,
 * save its settings, deploy it and wait for the deployment, read its log and its status, run an action of its menu,
 * and delete it.
 */
const { Given, When, Then } = require('@cucumber/cucumber');
const { OWN_LENGTH } = require('webship-js/tests/step-definitions/webship');
const h = require('./paas-helpers');

/** The kinds of deployment status the deployment list shows in the title of its last column. */
const DONE = { succeed: 'Success', fail: 'Failed' };

/**
 * Opens a resource from the environment open now, by the link of its row.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The resource's name.
 */
async function openResource(world, name) {
  await h.listDrawn(world);
  const link = h.openLink(world, name);
  await h.shown(world, link, {
    message: `The environment lists no resource "${name}".`,
    found: async () => `the resources ${h.quoted(await h.listedNames(world))}`,
    hint: 'open its environment first: When I open the environment "production" of the project "Webship"',
  });
  await h.clickLocator(world.page, link, `Open ${name}`, { world });
  await h.reached(world, /\/(application|database|service)\/[^/]+$/, { message: `The resource "${name}" did not open.` });
  await h.shown(world, h.header(world), { message: `The page of the resource "${name}" did not load.` }, 'page');
}

/**
 * Deletes the resource open now: its "Danger Zone" page, its delete button, then the dialog; waits for the
 * environment's page the app opens after it.
 *
 * @param {object} world - The cucumber World.
 */
async function deleteResource(world) {
  const page = world.page;
  const name = h.clean(await h.header(world).getByRole('link').last().innerText());
  const danger = page.getByRole('navigation').getByRole('link', { name: 'Danger Zone', exact: true });
  await h.shown(world, danger, {
    message: 'The page offers no "Danger Zone" to delete a resource from.',
    hint: 'open a resource first: When I open the resource "webship-test-app"',
  });
  const href = await danger.filter({ visible: true }).first().getAttribute('href');
  // The link sits low in a long menu; a person scrolls to it, which the click does.
  await h.clickLocator(page, danger, 'Danger Zone', { world });
  await h.reached(world, (url) => url.href === new URL(href, url).href, { message: 'The "Danger Zone" page did not open.' });
  const button = page.getByRole('main').getByRole('button', { name: /^Delete (application|database|service|resource)$/ });
  await h.shown(world, button, {
    message: 'The "Danger Zone" page offers no delete button.',
    found: async () => `the buttons ${h.quoted(await h.visibleTexts(page.getByRole('main').getByRole('button')))}`,
    hint: 'a member may not delete resources: sign in as "administrator".',
  }, 'page');
  await h.clickLocator(page, button, 'the delete button', { world });
  await h.confirmDialog(world);
  await h.reached(world, /\/environment\/[^/]+$/, { message: `The app did not go back to the environment after "${name}" was deleted.` });
  await h.listDrawn(world);
  await h.eventually(world, () => h.listedNames(world), (names) => !names.includes(name), {
    message: `The resource "${name}" is still listed after it was deleted.`,
    found: (names) => `the resources ${h.quoted(names)}`,
    hint: 'check the notice of the deletion: Then I should see the notice "…"',
  });
}

/**
 * Add a resource to an environment of a project: its "Add resource to …" link on the project's page opens the list
 * of kinds of resource; choose one next with: When I choose the "Docker Image" card
 *
 * Example #1: When I add a resource to the environment "production" of the project "Webship"
 * Example #2: When I add a resource to the environment "staging" of the project "Webship"
 * Example #3: And we add a resource to the environment "production" of the project "webship-test-project"
 * Example #4: When add a resource to the environment "production" of the project "Webship"
 * Example #5: Given I add a resource to the environment "production" of the project "Webship"
 */
When(/^(?:I |we )*add a resource to the environment "([^"]*)" of the project "([^"]*)"$/, async function (environment, project) {
  await h.openProject(this, project);
  const link = this.page.getByRole('main').getByRole('link', { name: `Add resource to ${environment}`, exact: true });
  await h.shown(this, link, {
    message: `The project "${project}" has no environment "${environment}" to add a resource to.`,
    found: async () => `the environments ${h.quoted(await h.listedNames(this))}`,
    hint: `make it first: When I create the environment "${environment}"`,
  }, 'page');
  await h.clickLocator(this.page, link, `Add resource to ${environment}`, { world: this });
  await h.reached(this, /\/environment\/[^/]+\/new/, { message: 'The list of kinds of resource did not open.' });
});

/**
 * Open a resource by its row: in the environment open now, or in an environment of a project the step names.
 *
 * Example #1: When I open the resource "webship-web"
 * Example #2: When I open the resource "webship-web" in the environment "production" of the project "Webship"
 * Example #3: And we open the resource "webship-test-app"
 * Example #4: When open the resource "webship-web"
 * Example #5: Given I open the resource "webship-test-app" in the environment "production" of the project "Webship"
 */
When(/^(?:I |we )*open the resource "([^"]*)"(?: in the environment "([^"]*)" of the project "([^"]*)")?$/, async function (name, environment, project) {
  if (environment) await h.openEnvironment(this, environment, project);
  await openResource(this, name);
});

/**
 * Save the changes of the settings page open now (its "Save changes" button) and wait for the app's notice that it
 * saved them.
 *
 * Example #1: When I save the changes
 * Example #2: And we save the changes
 * Example #3: When save the changes
 * Example #4: Then I save the changes
 * Example #5: And I save the changes
 */
When(/^(?:I |we )*save the changes$/, async function () {
  const main = this.page.getByRole('main');
  const button = main.getByRole('button', { name: /^Save changes/ });
  await h.shown(this, button, {
    message: 'The page offers no "Save changes" button: nothing was changed, or the page has no settings.',
    hint: 'change a field first: When I fill in "Name" with "webship-test-app"',
  });
  await h.clickLocator(this.page, button, 'Save changes', { world: this });
  const notice = this.page.locator(h.sel(this, 'notice'));
  await h.shown(this, notice, {
    message: 'The app showed no notice after "Save changes".',
    found: async () => `the form says ${h.quoted(await h.visibleTexts(main.locator('[role="alert"], .text-error')))}`,
    hint: 'a field the app refuses keeps the change from being saved; check the fields.',
  }, 'step');
  const said = await h.notices(this);
  const error = said.find((n) => /^(Error|Failed)/i.test(n.title));
  if (error) {
    throw h.failure(this.page, 'The app refused to save the changes.', { found: `the notice "${error.text}"`, hint: 'correct the field the notice names.' });
  }
});

/**
 * Deploy the resource open now with its "Deploy" button (or "Redeploy" once it runs) in the header; the app opens
 * the new deployment, which the step waits for. Wait for it to end next with: Then the deployment should succeed
 *
 * Example #1: When I deploy the resource
 * Example #2: And we deploy the resource
 * Example #3: When deploy the resource
 * Example #4: Then I deploy the resource
 * Example #5: And I deploy the resource
 */
When(/^(?:I |we )*deploy the resource$/, async function () {
  const bar = h.header(this);
  await h.shown(this, bar, {
    message: 'The page shows no resource to deploy.',
    hint: 'open a resource first: When I open the resource "webship-web"',
  }, 'page');
  const button = bar.getByRole('button', { name: /^(Deploy|Redeploy)$/ });
  await h.shown(this, button, {
    message: 'The resource offers no "Deploy" button.',
    found: async () => `its header offers ${h.quoted(await h.visibleTexts(bar.getByRole('button')))}`,
    hint: 'a member may not deploy: sign in as "administrator".',
  });
  await h.clickLocator(this.page, button, 'Deploy', { world: this });
  await h.reached(this, /\/deployment\/[^/]+$/, {
    message: 'The deployment did not start: the app did not open it.',
    found: async () => `the notices ${h.quoted((await h.notices(this)).map((n) => n.text))}`,
    hint: 'check that the server is ready: When I open the server "localhost"',
  });
});

/**
 * The latest deployment of the resource open now ends as it should: "succeed" (its status "Success") or "fail"
 * ("Failed"), within the length the scenario gives, or PAAS_DEPLOY_WAIT, or worldParameters.paas.deployWait (in
 * seconds; 180 by default). A deployment pulls its image on the server, so it may take minutes.
 *
 * Example #1: Then the deployment should succeed
 * Example #2: Then the deployment should succeed within 3 minutes
 * Example #3: And the deployment should fail within 90 seconds
 * Example #4: Then deployment should succeed within 120 seconds
 * Example #5: Then the deployment should fail
 */
Then(/^(?:the )*deployment should (succeed|fail)(?: within (\d+) (seconds?|minutes?))?$/, OWN_LENGTH, async function (how, amount, unit) {
  const wanted = DONE[how];
  const length = h.deployWait(this, amount, unit);
  await h.shown(this, this.page.locator(h.sel(this, 'deployment row')), {
    message: 'The page lists no deployment.',
    hint: 'deploy first: When I deploy the resource',
  }, 'page');
  const last = await h.eventually(this, () => h.latestDeploymentStatus(this), (status) => !!status && /^(Success|Failed|Cancelled)/.test(status), {
    timeout: length,
    message: `The deployment did not end within ${Math.round(length / 1000)} s.`,
    found: (status) => `its status is "${status || 'none'}"`,
    hint: 'give it more time: Then the deployment should succeed within 5 minutes (or set worldParameters.paas.deployWait)',
  });
  if (!last.startsWith(wanted)) {
    const lines = await h.visibleTexts(this.page.locator(h.sel(this, 'deployment log line')));
    throw h.failure(this.page, `The deployment ended as "${last}", not "${wanted}".`, {
      found: `the last lines of its log ${h.quoted(lines.slice(-3))}`,
      hint: 'read the whole log: Then the deployment log should show "…"',
    });
  }
});

/**
 * The log of the deployment open now has a line with a text ("Rolling update completed."), or has none; the log is
 * read again until it holds, so a line the deployment is still writing is waited for.
 *
 * Example #1: Then the deployment log should show "Rolling update completed."
 * Example #2: Then the deployment log should not show "Deployment failed"
 * Example #3: And the deployment log should show "Starting deployment of nginx:alpine"
 * Example #4: Then deployment log should show "New container started."
 * Example #5: Then the deployment log should not show "error"
 */
Then(/^(?:the )*deployment log should( not)* show "([^"]*)"$/, async function (not, text) {
  const log = this.page.locator(h.sel(this, 'deployment log'));
  await h.shown(this, log, {
    message: 'The page shows no deployment log.',
    hint: 'deploy first, the app opens the log: When I deploy the resource',
  }, 'page');
  const lines = this.page.locator(h.sel(this, 'deployment log line'));
  const read = async () => lines.evaluateAll((els) => els.map((e) => (e.getAttribute('data-log-content') || e.textContent || '').replace(/\s+/g, ' ').trim()));
  await h.eventually(this, read, (all) => all.some((l) => l.includes(text)) !== !!not, {
    message: not ? `The deployment log shows "${text}".` : `The deployment log does not show "${text}".`,
    found: (all) => `${all.length} lines, the last ${h.quoted(all.slice(-3))}`,
    hint: 'the log grows while the deployment runs; wait for its end first: Then the deployment should succeed',
  });
});

/**
 * The header of the resource open now shows a status that starts with a text ("Running", "Exited"), or does not; it
 * is read again until it holds (the app updates it live), within the step wait length or the length the scenario
 * gives.
 *
 * Example #1: Then the resource status should be "Running"
 * Example #2: Then the resource status should not be "Running"
 * Example #3: And the resource status should be "Exited" within 60 seconds
 * Example #4: Then resource status should be "Running (no healthcheck)"
 * Example #5: Then the resource status should be "Exited"
 */
Then(/^(?:the )*resource status should( not)* be "([^"]*)"(?: within (\d+) (seconds?|minutes?))?$/, OWN_LENGTH, async function (not, text, amount, unit) {
  const length = amount ? h.deployWait(this, amount, unit) : h.waitBudget(this, 'step');
  await h.shown(this, h.header(this), {
    message: 'The page shows no resource.',
    hint: 'open a resource first: When I open the resource "webship-web"',
  }, 'page');
  await h.eventually(this, () => h.resourceStatus(this), (status) => !!status && status.startsWith(text) !== !!not, {
    timeout: length,
    message: not ? `The resource's status is "${text}".` : `The resource's status is not "${text}".`,
    found: (status) => `its header shows "${status || 'no status'}"`,
    hint: 'a status follows the containers on the server; deploy or start the resource first: When I deploy the resource',
  });
});

/**
 * The row of a resource of the environment open now shows a text (its status "Running", its kind "Application"),
 * or does not; the list is read again until it holds.
 *
 * Example #1: Then the resource "webship-web" should show "Exited"
 * Example #2: Then the resource "webship-test-app" should show "Running"
 * Example #3: And the resource "webship-web" should show "Application"
 * Example #4: Then resource "webship-web" should not show "Running"
 * Example #5: Then the resource "webship-test-app" should not show "Exited"
 */
Then(/^(?:the )*resource "([^"]*)" should( not)* show "([^"]*)"$/, async function (name, not, text) {
  await h.listDrawn(this);
  const link = h.openLink(this, name);
  await h.shown(this, link, {
    message: `The environment lists no resource "${name}".`,
    found: async () => `the resources ${h.quoted(await h.listedNames(this))}`,
    hint: 'open its environment first: When I open the environment "production" of the project "Webship"',
  });
  const row = this.page.locator(h.sel(this, 'resource row')).filter({ has: this.page.getByRole('link', { name: `Open ${name}`, exact: true }) });
  const read = async () => h.clean((await row.evaluateAll((els) => els.map((e) => e.innerText || e.textContent || ''))).join(' '));
  await h.eventually(this, read, (said) => said.includes(text) !== !!not, {
    message: not ? `The resource "${name}" shows "${text}".` : `The resource "${name}" does not show "${text}".`,
    found: (said) => `its row says "${h.excerpt(said, 200)}"`,
    hint: 'the list shows the state the app last read; open the resource to see more: When I open the resource "…"',
  });
});

/**
 * Choose an action of a menu of the header of the resource open now ("Stop", "Restart" in "More actions"); a
 * confirmation the app asks for follows in a dialog.
 *
 * Example #1: When I choose "Stop" from the "More actions" menu
 * Example #2: When I choose "Restart" from the "More actions" menu
 * Example #3: And we choose "Stop" from the "More actions" menu
 * Example #4: When choose "Redeploy (without cache)" from the "More actions" menu
 * Example #5: When I choose "Stop" from the "More actions" menu
 */
When(/^(?:I |we )*choose "([^"]*)" from the "([^"]*)" menu$/, async function (item, menu) {
  const button = this.page.getByRole('button', { name: menu, exact: true });
  await h.shown(this, button, {
    message: `The page has no "${menu}" menu.`,
    hint: 'open a resource first: When I open the resource "webship-web"',
  }, 'page');
  await h.clickLocator(this.page, button, menu, { world: this });
  const entry = this.page.getByRole('menuitem', { name: item, exact: true });
  await h.shown(this, entry, {
    message: `The "${menu}" menu has no item "${item}".`,
    found: async () => `it offers ${h.quoted(await h.visibleTexts(this.page.getByRole('menuitem')))}`,
    hint: 'the items follow the state of the resource: a stopped resource offers no "Stop".',
  });
  await h.clickLocator(this.page, entry, item, { world: this });
});

/**
 * Delete the resource open now from its "Danger Zone" page, confirming the dialog as a person does (the server keeps
 * its images), and wait until its environment no longer lists it.
 *
 * Example #1: When I delete the resource
 * Example #2: And we delete the resource
 * Example #3: When delete the resource
 * Example #4: Then I delete the resource
 * Example #5: And I delete the resource
 */
When(/^(?:I |we )*delete the resource$/, async function () {
  await h.shown(this, h.header(this), {
    message: 'The page shows no resource to delete.',
    hint: 'open a resource first: When I open the resource "webship-test-app"',
  }, 'page');
  await deleteResource(this);
});

/**
 * Make sure a resource is not in an environment of a project before a scenario makes it: when the environment lists
 * it (left by a run that stopped half way), delete it the way a person does.
 *
 * Example #1: Given there is no resource "webship-test-app" in the environment "production" of the project "Webship"
 * Example #2: And there is no resource "webship-test-api" in the environment "staging" of the project "Webship"
 * Example #3: Given there is no resource "webship-test-app" in the environment "production" of the project "Webship"
 * Example #4: Given there is no resource "webship-test-db" in the environment "production" of the project "Webship"
 * Example #5: And there is no resource "webship-test-app" in the environment "production" of the project "Webship"
 */
Given(/^there is no resource "([^"]*)" in the environment "([^"]*)" of the project "([^"]*)"$/, async function (name, environment, project) {
  await h.openEnvironment(this, environment, project);
  await h.listDrawn(this);
  if ((await h.listedNames(this)).includes(name)) {
    await openResource(this, name);
    await deleteResource(this);
  }
});
