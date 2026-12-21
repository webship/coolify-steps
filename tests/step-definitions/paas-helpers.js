/**
 * @file The helpers of the self-hosted PaaS steps: no step is defined here.
 *
 * Every wait takes its length from webship-js's waitBudget (worldParameters.timeouts, or the WEBSHIP_WAIT_* variables),
 * or, for a deployment, from the length the scenario gives or worldParameters.paas.deployWait, bounded by
 * withinTimeLimit; every fill and press goes through webship-js's own helpers (fillLocator, clickLocator, setChecked);
 * every failure goes through failure(), so it says what was looked for, what is there, the page and the next step to
 * try.
 *
 * The app names what a person reads: cards and rows have links named "Open <name>", "Add resource to <name>" and
 * "Open settings for <name>"; its dialogs are named by their heading; its notices are status messages in the
 * "Notifications" region; the header of a resource shows its status and its Deploy button. The few hooks of
 * tests/selectors/paas.json (named selectors a project may set to its own) mark the parts that have no name: the
 * deployment rows and their status, and the deployment log.
 */
const path = require('path');
const fs = require('fs');
const {
  waitBudget, eventually, clickLocator, fillLocator, oneVisible, failure, isTimeout, excerpt, gotoUrl, resolveUrl,
  ifShown, resolveUser, setChecked, withinTimeLimit, onNewPage, typeLocator,
} = require('webship-js/tests/step-definitions/webship');

/** The selector preset of this pack: names a project may set to its own selectors in worldParameters.selectors.css. */
const PRESET_FILE = path.join(__dirname, '..', 'selectors', 'paas.json');
const PRESET = JSON.parse(fs.readFileSync(PRESET_FILE, 'utf8'));

/**
 * Adds the preset's names the project has not set itself (the project's own selectors win).
 *
 * @param {object} world - The cucumber World.
 */
function mergeSelectorPreset(world) {
  world.__selectorsCss = world.__selectorsCss || {};
  world.__selectorsXpath = world.__selectorsXpath || {};
  for (const [name, selector] of Object.entries(PRESET.css)) {
    if (!(name in world.__selectorsCss) && !(name in world.__selectorsXpath)) world.__selectorsCss[name] = selector;
  }
}

/**
 * A named selector of the registry, or the preset's.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - A name of tests/selectors/paas.json, such as "notice".
 * @returns {string}
 */
function sel(world, name) {
  const css = world && world.__selectorsCss && world.__selectorsCss[name];
  return (typeof css === 'string' && css.trim()) ? css : PRESET.css[name];
}

/** The hint of a failure that names none: what to check first. */
const DEFAULT_HINT = 'open the page in a browser as the same account: it may need another account (a member sees less) or a step before this one.';

/** The settings of this pack (worldParameters.paas). */
function settings(world) {
  return (world.parameters && world.parameters.paas) || {};
}

/**
 * How long a deployment may take, in ms: the length the scenario gives, or PAAS_DEPLOY_WAIT, or
 * worldParameters.paas.deployWait (seconds), or 180 s.
 *
 * @param {object} world - The cucumber World.
 * @param {string} [amount] - The number the scenario gives.
 * @param {string} [unit] - "second(s)" or "minute(s)".
 * @returns {number}
 */
function deployWait(world, amount, unit) {
  if (amount) return Number(amount) * (/^minute/.test(unit) ? 60000 : 1000);
  const fromEnv = Number(process.env.PAAS_DEPLOY_WAIT);
  const fromConfig = Number(settings(world).deployWait);
  const seconds = fromEnv > 0 ? fromEnv : (fromConfig > 0 ? fromConfig : 180);
  return seconds * 1000;
}

// The app shows two reminders at the foot of every page until a person closes them (a sponsorship request and a
// notifications reminder); the browser then remembers that for a month. With worldParameters.paas.closeReminders
// (the default), every page of a scenario starts as after a person closed them once: the browser storage holds the
// date they were closed, the app's own keys. Nothing of the page is changed.
onNewPage(async (world, page) => {
  const wanted = !world || settings(world).closeReminders !== false;
  if (!wanted) return;
  await page.addInitScript(() => {
    try {
      for (const key of ['popupSponsorship', 'popupNotification']) {
        if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, String(Date.now()));
      }
    } catch (e) {
      // A page without storage (about:blank, a data: URL) has nothing to remember.
    }
  });
});

/** Escapes a text for a regular expression. */
function escape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A regular expression that matches a whole text, white space collapsed. */
function wholeText(text) {
  return new RegExp(`^\\s*${escape(String(text).trim()).replace(/\s+/g, '\\s+')}\\s*$`);
}

/** Collapses white space. */
function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

/**
 * Quotes a list of texts for a message: "a", "b", "c", at most eight of them, then how many more. A failure whose
 * Found line holds many quoted names stops a run (cucumber-js reads the frameless stack of a webship-js failure with
 * a parser whose time grows with every quote: webship/webship-js#800), and eight names are what a person reads.
 *
 * @param {string[]} list - The texts.
 * @returns {string}
 */
function quoted(list) {
  if (!list.length) return 'none';
  const shown = list.slice(0, 8).map((t) => `"${excerpt(t, 60)}"`).join(', ');
  return list.length > 8 ? `${shown} and ${list.length - 8} more` : shown;
}

/** The texts of the visible matches of a locator, white space collapsed, each once. */
async function visibleTexts(locator) {
  const texts = await locator.evaluateAll((els) => els
    .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => (e.getAttribute('aria-label') || e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean));
  return [...new Set(texts)];
}

/** The headings of the page, for a message. */
async function headings(world) {
  return `the headings ${quoted(await visibleTexts(world.page.getByRole('heading')))}`;
}

/** The address of a page of the app. */
function appUrl(world, route) {
  return resolveUrl(world.parameters.launchUrl, `/${String(route).replace(/^\/+/, '')}`);
}

/**
 * Opens a page of the app and lets it settle.
 *
 * @param {object} world - The cucumber World.
 * @param {string} route - A path such as "projects".
 */
async function openPage(world, route) {
  await gotoUrl(world.page, appUrl(world, route));
  await world.smartSettle();
}

/**
 * Waits for a locator to show, or fails with a message of the step's own.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator} locator - What must show.
 * @param {object} miss - { message, found (a function returning the text), hint }.
 * @param {string|number} [kind] - The wait length: 'lookup' (default), 'step', 'page', or a length in ms.
 */
async function shown(world, locator, miss, kind = 'lookup') {
  const timeout = typeof kind === 'number' ? kind : waitBudget(world, kind);
  try {
    await locator.filter({ visible: true }).first().waitFor({ state: 'visible', timeout });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    throw failure(world.page, miss.message, {
      found: miss.found ? await miss.found() : undefined,
      hint: miss.hint || DEFAULT_HINT,
    });
  }
}

/**
 * Waits for a locator to be gone (detached or hidden), or fails with a message of the step's own.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator} locator - What must go.
 * @param {object} miss - { message, found, hint }.
 * @param {string} [kind] - The wait length: 'step' (default).
 */
async function gone(world, locator, miss, kind = 'step') {
  try {
    await locator.first().waitFor({ state: 'hidden', timeout: waitBudget(world, kind) });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    throw failure(world.page, miss.message, {
      found: miss.found ? await miss.found() : undefined,
      hint: miss.hint || DEFAULT_HINT,
    });
  }
}

/**
 * Waits until the page's address passes a test, or fails with a message of the step's own.
 *
 * @param {object} world - The cucumber World.
 * @param {RegExp|function} test - The address wanted.
 * @param {object} miss - { message, found, hint }.
 * @param {string} [kind] - The wait length: 'page' (default).
 */
async function reached(world, test, miss, kind = 'page') {
  try {
    await world.page.waitForURL(test, { timeout: waitBudget(world, kind), waitUntil: 'commit' });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    throw failure(world.page, miss.message, {
      found: miss.found ? await miss.found() : `the page ${world.page.url()}; ${await headings(world)}`,
      hint: miss.hint || DEFAULT_HINT,
    });
  }
  await world.smartSettle();
}

/** A button or link the page shows by its name, whole. */
function control(scope, name) {
  return scope.getByRole('button', { name, exact: true }).or(scope.getByRole('link', { name, exact: true }));
}

/**
 * Presses a button or link of a scope by its name, whole, or fails listing the buttons the scope offers.
 *
 * @param {object} world - The cucumber World.
 * @param {import('playwright').Locator|import('playwright').Page} scope - Where the control is.
 * @param {string} name - Its name.
 * @param {string} [hint] - The hint of a failure.
 */
async function press(world, scope, name, hint) {
  const target = control(scope, name);
  await shown(world, target, {
    message: `There is no button or link "${name}" here.`,
    found: async () => `the buttons ${quoted((await visibleTexts(scope.getByRole('button'))).filter((t) => t.length < 50))}`,
    hint: hint || 'name a button as the page shows it, letter case included.',
  });
  await clickLocator(world.page, target, name, { world, hint });
}

// ---------------------------------------------------------------------------
// The session
// ---------------------------------------------------------------------------

/** The account menu at the foot of the sidebar of every page of an open session ("Account menu for <name>"). */
function accountMenu(world) {
  return world.page.locator(sel(world, 'account menu'));
}

/** The display name of an account of the users registry: its "name", or its handle. */
function displayName(world, handle) {
  const user = resolveUser(world, handle);
  return String(user.name || handle);
}

/**
 * Who is signed in, from the account menu of the page: the account's display name, or null when the page shows the
 * sign-in form (or any page without the menu), once the page has drawn either.
 *
 * @param {object} world - The cucumber World.
 * @returns {Promise<string|null>}
 */
async function signedInAs(world) {
  const menu = accountMenu(world).filter({ visible: true });
  const form = world.page.getByRole('button', { name: 'Login', exact: true });
  try {
    await menu.or(form).first().waitFor({ state: 'visible', timeout: waitBudget(world, 'page') });
  } catch (e) {
    if (!isTimeout(e)) throw e;
    return null;
  }
  if (!(await menu.count())) return null;
  const label = await menu.first().getAttribute('aria-label');
  return clean(String(label || '').replace(/^Account menu for /, ''));
}

/** What the sign-in or registration form says in its alert, or "". */
async function formAlert(world) {
  return (await visibleTexts(world.page.locator(sel(world, 'form alert')))).join(' ');
}

// ---------------------------------------------------------------------------
// Cards, lists, dialogs and notices
// ---------------------------------------------------------------------------

/**
 * A card of the page, by its heading: a button that holds a heading of that name ("This machine", "Docker Image").
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The card's heading.
 */
function card(world, name) {
  return world.page.getByRole('button').filter({ has: world.page.getByRole('heading', { name, exact: true }) });
}

/** The headings of the cards of the page, for a message. */
async function cardNames(world) {
  return visibleTexts(world.page.getByRole('button').getByRole('heading'));
}

/** The link that opens an item of a list ("Open <name>"). */
function openLink(world, name) {
  return world.page.getByRole('main').getByRole('link', { name: `Open ${name}`, exact: true });
}

/** The names of the items a list of the page opens ("Open …" links), for a message. */
async function listedNames(world) {
  const names = await world.page.getByRole('main').getByRole('link', { name: /^Open / }).evaluateAll((els) => els
    .filter((e) => e.getClientRects().length > 0)
    .map((e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/^Open /, '').replace(/\s+/g, ' ').trim()));
  return [...new Set(names.filter((n) => n && !/^settings for /.test(n)))];
}

/**
 * Waits for the list of the page to be drawn: its search box, an item, or its empty state.
 *
 * @param {object} world - The cucumber World.
 */
async function listDrawn(world) {
  const main = world.page.getByRole('main');
  const items = main.getByRole('link', { name: /^Open / });
  await shown(world, main.getByRole('searchbox').or(main.getByRole('heading', { name: /^No .* yet$/ })).or(items), {
    message: 'The page shows no list.',
    found: async () => headings(world),
    hint: 'open a page with a list first: When I open "Projects" from the menu',
  }, 'page');
  await world.smartSettle();
}

/** The dialog open now, by its heading, or any open dialog. */
function dialog(world, name) {
  const all = world.page.getByRole('dialog');
  return name ? all.filter({ has: world.page.getByRole('heading', { name, exact: true }) }) : all;
}

/** The notices the page shows now: [{ title, text }]. */
async function notices(world) {
  return world.page.locator(sel(world, 'notice')).evaluateAll((els) => els
    .filter((e) => e.getClientRects().length > 0)
    .map((e) => {
      const title = e.querySelector('p');
      const text = (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
      return { title: title ? title.textContent.replace(/\s+/g, ' ').trim() : '', text };
    }));
}

/**
 * Confirms the open confirmation dialog (deleting, stopping) as a person does, stage by stage: each stage shows one of
 * a list of check boxes, a name to type, a password box or a last button, and the step waits for the stage the
 * dialog shows next:
 *   - "Run Docker Cleanup" is unchecked (the server keeps its images, so a later deployment needs no download), then
 *     "Continue";
 *   - the name the dialog shows (its read-only "Text to type" box) is typed into the box beside it, then "Continue"
 *     or "Permanently Delete";
 *   - the password of the account that signed in in this scenario goes into "Your Password", then "Confirm";
 *   - a last "Confirm" is pressed.
 * Then the dialog must close.
 *
 * @param {object} world - The cucumber World.
 */
async function confirmDialog(world) {
  const page = world.page;
  const box = dialog(world).filter({ visible: true });
  await shown(world, box, {
    message: 'There is no dialog to confirm.',
    hint: 'press the button that opens it first: When I press "Delete Project"',
  });
  const open = box.first();
  const button = (name) => open.getByRole('button', { name, exact: true }).filter({ visible: true });
  const cleanup = open.getByRole('checkbox', { name: /^Run Docker Cleanup/ }).filter({ visible: true });
  const typed = open.getByRole('textbox', { name: 'Text to type', exact: true }).filter({ visible: true });
  const password = open.getByRole('textbox', { name: 'Your Password', exact: true }).filter({ visible: true });
  const confirm = button('Confirm');
  // A dialog has at most four stages; each pass handles the one it shows, and the dialog closes after the last.
  for (let stage = 1; stage <= 4; stage += 1) {
    try {
      await cleanup.or(typed).or(password).or(confirm).first().waitFor({ state: 'visible', timeout: waitBudget(world, 'step') });
    } catch (e) {
      if (!isTimeout(e)) throw e;
      if (!(await box.count())) break;
      throw failure(page, 'The dialog shows nothing to confirm: no check box, name, password or "Confirm" button.', {
        found: `the buttons ${quoted(await visibleTexts(open.getByRole('button')))}`,
        hint: 'confirm it by hand once to see what it asks.',
      });
    }
    if (await cleanup.count()) {
      // The page may draw the dialog again with another stage while it is read (a status the app updates live):
      // a check box that went is no failure, the next pass reads the stage the dialog shows now.
      try {
        await setChecked(cleanup.first(), false, { timeout: waitBudget(world, 'lookup') });
      } catch (e) {
        if (!isTimeout(e)) throw failure(page, 'The "Run Docker Cleanup" box of the dialog could not be unchecked.', { found: excerpt(e.message, 160), hint: 'uncheck it by hand once to see what covers it.' });
        await world.smartSettle();
        continue;
      }
      await clickLocator(page, button('Continue'), 'Continue', { world });
    } else if (await typed.count()) {
      const name = await typed.first().inputValue();
      // The page's own script turns the button on as the box is typed into: type the name as a person does and wait
      // until the box holds it.
      await typeLocator(page, open.locator('input[type="text"]:not([readonly])').filter({ visible: true }).first(), name, { world, name: 'the name to confirm', leave: null });
      await clickLocator(page, button('Continue').or(button('Permanently Delete')), 'the button that goes on', {
        world, hint: 'the button stays off until the name is typed whole.',
      });
    } else if (await password.count()) {
      const handle = world.__paasHandle;
      if (!handle) {
        throw failure(page, 'The dialog asks for the password of the signed-in account, and no account of the users registry signed in in this scenario.', {
          hint: 'sign in with the pack\'s step first: Given I am logged in as "administrator"',
        });
      }
      await fillLocator(page, password.first(), resolveUser(world, handle).password, 'Your Password');
      await clickLocator(page, confirm, 'Confirm', { world });
    } else {
      await clickLocator(page, confirm, 'Confirm', { world });
    }
    await world.smartSettle();
    if (!(await box.count())) break;
  }
  await gone(world, box, {
    message: 'The dialog is still open after it was confirmed.',
    found: async () => `it says ${quoted(await visibleTexts(open.locator('p, [role="alert"]')))}`,
    hint: 'check the notice: Then I should see the notice "…"',
  }, 'page');
}

// ---------------------------------------------------------------------------
// Projects, environments and resources
// ---------------------------------------------------------------------------

/**
 * Opens a project from the projects page, by the link of its card.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The project's name.
 */
async function openProject(world, name) {
  await openPage(world, 'projects');
  await listDrawn(world);
  const link = openLink(world, name);
  await shown(world, link, {
    message: `The projects page lists no project "${name}".`,
    found: async () => `the projects ${quoted(await listedNames(world))}`,
    hint: `make it first: When I create the project "${name}"`,
  });
  await clickLocator(world.page, link, `Open ${name}`, { world });
  await reached(world, /\/project\/[^/]+/, { message: `The project "${name}" did not open.` });
  // A project with one environment opens on that environment: its page is the link of its name in the header.
  if (/\/environment\//.test(new URL(world.page.url()).pathname)) {
    const crumb = world.page.getByRole('banner').getByRole('link', { name, exact: true });
    await shown(world, crumb, { message: `The header does not link the project "${name}".`, found: async () => headings(world) }, 'page');
    await clickLocator(world.page, crumb, name, { world });
    await reached(world, /\/project\/[^/]+$/, { message: `The page of the project "${name}" did not open.` });
  }
}

/**
 * Opens an environment of the project open now (or of a project named here first), by the link of its card.
 *
 * @param {object} world - The cucumber World.
 * @param {string} name - The environment's name.
 * @param {string} [project] - The project's name.
 */
async function openEnvironment(world, name, project) {
  if (project) await openProject(world, project);
  const heading = world.page.getByRole('main').getByRole('heading', { level: 1, name, exact: true });
  await listDrawn(world);
  const link = openLink(world, name);
  await shown(world, link, {
    message: `The project lists no environment "${name}".`,
    found: async () => `the environments ${quoted(await listedNames(world))}`,
    hint: `make it first: When I create the environment "${name}"`,
  });
  await clickLocator(world.page, link, `Open ${name}`, { world });
  await reached(world, /\/environment\/[^/]+$/, { message: `The environment "${name}" did not open.` });
  await shown(world, heading, { message: `The environment "${name}" did not open.`, found: async () => headings(world) }, 'page');
}

/**
 * The header of a resource's page: its breadcrumb (with its "Switch resource" button), its status and its Deploy
 * button.
 *
 * @param {object} world - The cucumber World.
 */
function header(world) {
  return world.page.getByRole('banner').filter({ has: world.page.getByRole('button', { name: 'Switch resource', exact: true }) });
}

/** The status the header of a resource shows ("Running (no healthcheck)", "Exited"), or null. */
async function resourceStatus(world) {
  const bar = header(world).filter({ visible: true }).first();
  if (!(await bar.count())) return null;
  const texts = await visibleTexts(bar.getByRole('button'));
  return texts.find((t) => /^(Running|Exited|Degraded|Restarting|Starting|Stopped|Unhealthy|Healthy|Unknown|In progress|Deploying)/i.test(t)) || null;
}

/** The latest deployment's status, from the title of its row ("Success · 2026-12-21 …"): "Success", "Failed", … */
async function latestDeploymentStatus(world) {
  const titles = await world.page.locator(sel(world, 'deployment status')).evaluateAll((els) => els
    .map((e) => e.getAttribute('title') || ''));
  if (!titles.length) return null;
  return clean(titles[0].split('·')[0]);
}

module.exports = {
  // webship-js
  waitBudget, eventually, clickLocator, fillLocator, oneVisible, failure, isTimeout, excerpt, gotoUrl, resolveUrl,
  ifShown, resolveUser, setChecked, withinTimeLimit,
  // this pack
  PRESET, mergeSelectorPreset, sel, settings, deployWait, escape, wholeText, clean, quoted, visibleTexts, headings,
  appUrl, openPage, shown, gone, reached, control, press, accountMenu, displayName, signedInAs, formAlert, card,
  cardNames, openLink, listedNames, listDrawn, dialog, notices, confirmDialog, openProject, openEnvironment, header,
  resourceStatus, latestDeploymentStatus,
};
