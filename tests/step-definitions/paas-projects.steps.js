/**
 * @file Projects and their environments: open, create and delete them, and make sure one a scenario makes is not
 * there before it starts.
 */
const { Given, When } = require('@cucumber/cucumber');
const h = require('./paas-helpers');

/**
 * Deletes a project from its settings page ("Delete Project", then the dialog), and waits until the projects page no
 * longer lists it. The app refuses to delete a project that still holds resources.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The project's name.
 */
async function deleteProject(world, name) {
  const settingsLink = world.page.getByRole('main').getByRole('link', { name: `Open settings for ${name}`, exact: true });
  await h.clickLocator(world.page, settingsLink, `Open settings for ${name}`, { world });
  await h.reached(world, /\/project\/[^/]+\/edit$/, { message: `The settings of the project "${name}" did not open.` });
  await h.press(world, world.page.getByRole('main'), 'Delete Project', 'a project with resources cannot be deleted: delete its resources first.');
  await h.confirmDialog(world);
  await h.openPage(world, 'projects');
  await h.listDrawn(world);
  await h.eventually(world, () => h.listedNames(world), (names) => !names.includes(name), {
    message: `The project "${name}" is still listed after it was deleted.`,
    found: (names) => `the projects ${h.quoted(names)}`,
    hint: 'a project with resources cannot be deleted: delete its resources first.',
  });
}

/**
 * Open a project from the projects page, by its card.
 *
 * Example #1: When I open the project "Webship"
 * Example #2: When I open the project "webship-test-project"
 * Example #3: And we open the project "Webship"
 * Example #4: When open the project "My first project"
 * Example #5: Given I open the project "Webship"
 */
When(/^(?:I |we )*open the project "([^"]*)"$/, async function (name) {
  await h.openProject(this, name);
});

/**
 * Open an environment by its card: of the project open now, or of a project the step names (opened first).
 *
 * Example #1: When I open the environment "production"
 * Example #2: When I open the environment "staging" of the project "Webship"
 * Example #3: And we open the environment "production" of the project "Webship"
 * Example #4: When open the environment "webship-test-env"
 * Example #5: Given I open the environment "production" of the project "webship-test-project"
 */
When(/^(?:I |we )*open the environment "([^"]*)"(?: of the project "([^"]*)")?$/, async function (name, project) {
  await h.openEnvironment(this, name, project);
});

/**
 * Create a project through the "New project" dialog of the projects page, with a description or none; the app opens
 * its first environment ("production"), which the step waits for.
 *
 * Example #1: When I create the project "webship-test-project"
 * Example #2: When I create the project "webship-test-project" described as "Made by a scenario"
 * Example #3: And we create the project "webship-test-shop"
 * Example #4: When create the project "webship-test-project"
 * Example #5: Given I create the project "webship-test-blog" described as "A blog"
 */
When(/^(?:I |we )*create the project "([^"]*)"(?: described as "([^"]*)")?$/, async function (name, description) {
  const page = this.page;
  await h.openPage(this, 'projects');
  await h.press(this, page.getByRole('main'), 'New project');
  const box = h.dialog(this, 'New Project');
  await h.shown(this, box, { message: 'The "New Project" dialog did not open.', hint: 'sign in as an account that may make projects: Given I am logged in as "administrator"' });
  await h.fillLocator(page, box.getByLabel('Name', { exact: true }), name, 'Name');
  if (description) await h.fillLocator(page, box.getByLabel('Description', { exact: true }), description, 'Description');
  await h.clickLocator(page, box.getByRole('button', { name: 'Create project', exact: true }), 'Create project', { world: this });
  await h.reached(this, /\/project\/[^/]+\/environment\/[^/]+$/, {
    message: `The project "${name}" did not open after it was created.`,
    found: async () => `the dialog says ${h.quoted(await h.visibleTexts(box.locator('p, [role="alert"]')))}`,
    hint: 'a project name is required; check the notice: Then I should see the notice "…"',
  });
});

/**
 * Create an environment in the project open now, through its "New environment" dialog; the app opens the new
 * environment, which the step waits for.
 *
 * Example #1: When I create the environment "webship-test-env"
 * Example #2: And we create the environment "webship-test-preview"
 * Example #3: When create the environment "webship-test-env"
 * Example #4: Given I create the environment "webship-test-qa"
 * Example #5: When I create the environment "webship-test-env"
 */
When(/^(?:I |we )*create the environment "([^"]*)"$/, async function (name) {
  const page = this.page;
  await h.press(this, page.getByRole('main'), 'New environment', 'open a project first: When I open the project "Webship"');
  const box = h.dialog(this, 'New Environment');
  await h.shown(this, box, { message: 'The "New Environment" dialog did not open.' });
  await h.fillLocator(page, box.getByLabel('Name', { exact: true }), name, 'Name');
  await h.clickLocator(page, box.getByRole('button', { name: 'Create environment', exact: true }), 'Create environment', { world: this });
  await h.shown(this, page.getByRole('main').getByRole('heading', { level: 1, name, exact: true }), {
    message: `The environment "${name}" did not open after it was created.`,
    found: async () => `the dialog says ${h.quoted(await h.visibleTexts(box.locator('p, [role="alert"]')))}; ${await h.headings(this)}`,
    hint: 'an environment name must be new in its project.',
  }, 'page');
});

/**
 * Delete a project from its settings page, confirming the dialog as a person does, and wait until the projects page
 * no longer lists it. Its environments go with it; it must hold no resources.
 *
 * Example #1: When I delete the project "webship-test-project"
 * Example #2: And we delete the project "webship-test-shop"
 * Example #3: When delete the project "webship-test-project"
 * Example #4: Then I delete the project "webship-test-blog"
 * Example #5: When I delete the project "webship-test-project"
 */
When(/^(?:I |we )*delete the project "([^"]*)"$/, async function (name) {
  await h.openPage(this, 'projects');
  await h.listDrawn(this);
  await h.shown(this, h.openLink(this, name), {
    message: `There is no project "${name}" to delete.`,
    found: async () => `the projects ${h.quoted(await h.listedNames(this))}`,
    hint: 'name a project as the projects page shows it.',
  });
  await deleteProject(this, name);
});

/**
 * Delete an environment of the project open now from its settings page, confirming the dialog, and wait until the
 * project no longer lists it. It must hold no resources.
 *
 * Example #1: When I delete the environment "webship-test-env"
 * Example #2: And we delete the environment "webship-test-preview"
 * Example #3: When delete the environment "webship-test-env"
 * Example #4: Then I delete the environment "webship-test-qa"
 * Example #5: When I delete the environment "webship-test-env"
 */
When(/^(?:I |we )*delete the environment "([^"]*)"$/, async function (name) {
  const page = this.page;
  await h.listDrawn(this);
  const settingsLink = page.getByRole('main').getByRole('link', { name: `Open settings for ${name}`, exact: true });
  await h.shown(this, settingsLink, {
    message: `The project lists no environment "${name}" to delete.`,
    found: async () => `the environments ${h.quoted(await h.listedNames(this))}`,
    hint: 'open its project first: When I open the project "Webship"',
  });
  const projectPath = new URL(page.url()).pathname.replace(/\/environment\/.*$/, '');
  await h.clickLocator(page, settingsLink, `Open settings for ${name}`, { world: this });
  await h.reached(this, /\/environment\/[^/]+\/edit$/, { message: `The settings of the environment "${name}" did not open.` });
  await h.press(this, page.getByRole('main'), 'Delete', 'an environment with resources cannot be deleted: delete its resources first.');
  await h.confirmDialog(this);
  await h.openPage(this, projectPath);
  await h.listDrawn(this);
  await h.eventually(this, () => h.listedNames(this), (names) => !names.includes(name), {
    message: `The environment "${name}" is still listed after it was deleted.`,
    found: (names) => `the environments ${h.quoted(names)}`,
    hint: 'an environment with resources cannot be deleted: delete its resources first.',
  });
});

/**
 * Make sure a project is not there before a scenario makes it: when the projects page lists it (left by a run that
 * stopped half way), delete it the way a person does. A project that holds resources is refused.
 *
 * Example #1: Given there is no project "webship-test-project"
 * Example #2: And there is no project "webship-test-shop"
 * Example #3: Given there is no project "webship-test-blog"
 * Example #4: Given there is no project "webship-test-project"
 * Example #5: And there is no project "webship-test-project"
 */
Given(/^there is no project "([^"]*)"$/, async function (name) {
  await h.openPage(this, 'projects');
  await h.listDrawn(this);
  if ((await h.listedNames(this)).includes(name)) await deleteProject(this, name);
});
