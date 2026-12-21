/**
 * @file The servers the app deploys to: the servers page, a server's own page and whether it is ready.
 */
const { When, Then } = require('@cucumber/cucumber');
const h = require('./paas-helpers');

/** The card of a server on the servers page or the dashboard: the link that holds a paragraph of its name. */
function serverLink(world, name) {
  return world.page.getByRole('main').getByRole('link')
    .filter({ has: world.page.getByRole('paragraph').filter({ hasText: h.wholeText(name) }) });
}

/** The names of the servers the page shows (the first paragraph of each server's link). */
async function serverNames(world) {
  return world.page.getByRole('main').getByRole('link').filter({ has: world.page.locator('p') }).evaluateAll((links) => links
    .filter((l) => /\/server\//.test(l.getAttribute('href') || '') && l.getClientRects().length)
    .map((l) => (l.querySelector('p').textContent || '').replace(/\s+/g, ' ').trim()));
}

/**
 * Open a server's own page from the servers page, by its card.
 *
 * Example #1: When I open the server "localhost"
 * Example #2: And we open the server "localhost"
 * Example #3: When open the server "localhost"
 * Example #4: Given I open the server "build-server"
 * Example #5: When I open the server "localhost"
 */
When(/^(?:I |we )*open the server "([^"]*)"$/, async function (name) {
  await h.openPage(this, 'servers');
  const link = serverLink(this, name);
  await h.shown(this, link, {
    message: `The servers page lists no server "${name}".`,
    found: async () => `the servers ${h.quoted(await serverNames(this))}`,
    hint: 'name a server as the servers page shows it; a member sees the servers of the team.',
  }, 'page');
  await h.clickLocator(this.page, link, name, { world: this });
  await h.reached(this, /\/server\/[^/]+$/, { message: `The server "${name}" did not open.` });
});

/**
 * The servers page (or the dashboard) shows a server with a text on its card ("Attention required", its
 * description, its resources), or without it; the card is read again until it holds.
 *
 * Example #1: Then the server "localhost" should show "Don't delete this!"
 * Example #2: Then the server "localhost" should not show "Unreachable"
 * Example #3: And the server "localhost" should show "This is the server"
 * Example #4: Then server "localhost" should show "localhost"
 * Example #5: Then the server "localhost" should not show "Not usable"
 */
Then(/^(?:the )*server "([^"]*)" should( not)* show "([^"]*)"$/, async function (name, not, text) {
  const link = serverLink(this, name);
  await h.shown(this, link, {
    message: `The page shows no server "${name}".`,
    found: async () => `the servers ${h.quoted(await serverNames(this))}`,
    hint: 'open the servers page first: When I open "Servers" from the menu',
  }, 'page');
  const read = async () => h.clean((await link.evaluateAll((els) => els.map((e) => e.innerText || e.textContent || ''))).join(' '));
  await h.eventually(this, read, (said) => said.includes(text) !== !!not, {
    message: not ? `The server "${name}" shows "${text}".` : `The server "${name}" does not show "${text}".`,
    found: (said) => `its card says "${h.excerpt(said, 200)}"`,
    hint: 'a server\'s state follows its checks; open it to see why: When I open the server "…"',
  });
});

/**
 * The server open now is ready to host resources (its overview says it is reachable and validated), or is not; the
 * overview is read again until it holds, so a check the app runs over SSH is waited for.
 *
 * Example #1: Then the server should be ready
 * Example #2: Then the server should not be ready
 * Example #3: And the server should be ready
 * Example #4: Then server should be ready
 * Example #5: Then the server should be ready
 */
Then(/^(?:the )*server should( not)* be ready$/, async function (not) {
  const main = this.page.getByRole('main');
  const ready = h.settings(this).serverReadyText || 'ready to host resources';
  const overview = main.getByRole('button', { name: 'Revalidate connection', exact: true });
  await h.shown(this, overview, {
    message: 'The page is not a server\'s own page.',
    found: async () => h.headings(this),
    hint: 'open a server first: When I open the server "localhost"',
  }, 'page');
  const read = async () => (await h.visibleTexts(main.getByRole('paragraph'))).filter((t) => t.length < 200);
  await h.eventually(this, read, (texts) => texts.some((t) => t.includes(ready)) !== !!not, {
    message: not ? 'The server is ready to host resources.' : 'The server is not ready to host resources.',
    found: (texts) => `its overview says ${h.quoted(texts.slice(0, 4))}`,
    hint: 'press "Revalidate connection" to check it again; the app reaches a server over SSH as its user (root).',
  });
});
