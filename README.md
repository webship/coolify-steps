<p align="center"><img src="https://raw.githubusercontent.com/webship/coolify-steps/2.0.x/assets/logo.svg" alt="Coolify logo" width="120"></p>

# coolify-steps

[![Test](https://github.com/webship/coolify-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/coolify-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/coolify-steps) · [GitHub](https://github.com/webship/coolify-steps) · [Issues](https://github.com/webship/coolify-steps/issues) · [Changelog](https://github.com/webship/coolify-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing Coolify (4.7), the self-hosted PaaS, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what a person does in the dashboard:

- **the first run**: registering the root account of a new instance, and the onboarding (the server type, the
  server's check, the suggested project, the summary);
- **the session**: the sign-in page and its refusal, who is signed in (the account menu), signing out;
- **projects and environments**: the menu, opening, creating and deleting them, and making sure one is not there
  before a scenario makes it;
- **servers**: the servers page, a server's own page and whether it is ready to host resources;
- **resources**: adding one (an application from a container image), its settings saved, a deployment and its log,
  its status, an action of its menu (Stop), deleting it, and the rows of an environment.

Each step waits for what a person waits for (a server checked over SSH, the deployment's end, the status the app
updates live, the notice after an action). No step waits on the clock.

No step phrase names the system: a scenario reads `When I choose the "This machine" card` and
`Then the deployment should succeed within 3 minutes`.

Coolify is under the Apache-2.0 licence. Only the self-hosted app is used: no cloud account, no sign-in to any vendor
service, auto-update off. The pack's test site runs the app **in a sandbox of its own**: its first server is a
Docker-in-Docker service of the site's DDEV project, reached over SSH on the project's own network. The machine's
Docker socket is never mounted and the app never gets SSH to the machine, so a deployment can never touch a container
of the machine.

CI builds that site with [DDEV](https://ddev.com) on the runner, walks the first run of the new instance, then runs
the whole suite against it twice on every push and pull request (Node.js 24 and 26), checks after each run that the
site holds what it held before, then runs the assertions that must fail. See [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by signing in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I log in as "member"` | Signs in as an account of the users registry, by its handle, through the sign-in page; the account menu proves it |
| `Given I am logged in as "administrator"` | The same, as the first step of a scenario; an account this run signed in already starts from its session (`paas.reuseSessions`) |
| `When I try to log in as "member" with a wrong password` / `… with the email "…" and the password "…"` | Sends the sign-in form and asserts nothing: for scenarios about the sign-in itself |
| `Then the login should be refused with "These credentials do not match our records."` | The refusal above the sign-in form (`the registration should be refused …` for the registration form) |
| `Then I should be logged in as "member"` / `Then I should be logged in` / `should not be logged in` | The account menu names the account |
| `When I log out` | The account menu, then "Log out" |
| `When I register the first account as "administrator"` | The registration form of a new instance (its root account), with the account's name, email and password |

```gherkin
Scenario: A member signs in and out
  Given I log in as "member"
  Then I should be logged in as "member"
  When I log out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, and Node.js 24 or later with npm. The site runs in one
DDEV project of five containers (nginx, the app, its PostgreSQL and Redis, and its server), each capped at 1 GB; about
750 MB in use with a deployed application.

**1. The site.** Either way makes the same site: Coolify 4.7.13 managing its own sandboxed server, the test content
of [The test site](#the-test-site), and the accounts `administrator` and `member`.

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password
`dD.123123ddd`:

```bash
git clone https://github.com/webship/coolify-steps.git
SITE_DIR="$PWD/paas-site" PULL_IMAGES=1 coolify-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://coolifysteps.ddev.site`. To walk the first run yourself, build with `FIRST_RUN=1` (no
account yet), run `CUCUMBER_TAGS=@first-run npx cucumber-js` within ten minutes of the start, then
`ACCOUNTS_ONLY=1 PULL_IMAGES=1` with the same `SITE_DIR` adds the rest.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for this
app builds the same site in a sites folder and wires this pack into the testing setup of the site. Its accounts are
the same two, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-coolify --with-needs
bash core/scripts/plugins.sh --activate coolify --with-needs
bash core/scripts/plugins.sh --install coolify
bash dev/cmd-coolify-project.sh coolifysite --install --add-users
bash dev/cmd-tools-testing.sh coolifysite --run
```

That site answers at `https://coolifysite.ddev.site`.

**2. A test project.**

```bash
mkdir paas-tests && cd paas-tests
npm init -y
npm install --save-dev webship-js @webship-js/coolify-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/coolify-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail and not @first-run',
worldParameters: {
  // The browser logs "Failed to load resource ... status of N" for a wrong password (422) and a page a role may not
  // open (403), and "net::ERR_NETWORK_CHANGED" when a deployment makes its network on the machine.
  javascript: { mode: 'warn', levels: ['error'], ignore: 'status of (401|403|404|422)|ERR_NETWORK_CHANGED' },
  launchUrl: process.env.LAUNCH_URL || 'https://coolifysteps.ddev.site',
  // By handle; the username is the email address the sign-in page asks for, the name the one the account menu shows
  // (WEBSHIP_USER_<HANDLE>_USERNAME and _PASSWORD replace them).
  users: {
    administrator: { username: 'administrator@example.com', password: 'dD.123123ddd', name: 'administrator' },
    member: { username: 'member@example.com', password: 'dD.123123ddd', name: 'member' },
  },
  // The waits of the pack's steps, in milliseconds: an element about to be used, what a step waits to see after an
  // action, a page to load. WEBSHIP_WAIT_LOOKUP, WEBSHIP_WAIT_STEP and WEBSHIP_WAIT_PAGE win.
  timeouts: { lookup: 5000, step: 15000, page: 30000 },
  // How long a deployment may take, in seconds, when the step gives no length (PAAS_DEPLOY_WAIT wins); whether every
  // page starts as after a person closed the app's two reminders once; the words that say a server is ready; whether a
  // scenario of an account this run signed in already starts from that session (the app allows five sign-ins a minute).
  paas: { deployWait: 180, closeReminders: true, serverReadyText: 'ready to host resources', reuseSessions: true },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/coolify-steps/tests/features/`) into your `tests/features/`, or write one:

```gherkin
@servers
Feature: The first server
  Scenario: The server is ready
    Given I am logged in as "administrator"
    When I open the server "localhost"
    Then the server should be ready
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://coolifysteps.ddev.site npx cucumber-js
LAUNCH_URL=https://coolifysite.ddev.site npx cucumber-js       # the Workspace's site
npx cucumber-js tests/features/servers.feature                # one feature
CUCUMBER_TAGS=@servers npx cucumber-js                        # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/coolify-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

The pack shares no phrase with webship-js, and loads beside the visual comparison pack (`@webship-js/diffy-steps`).
Packs for other systems use some of the same words (`I log out`, `I should be logged in as "…"`, `the login should
be refused with "…"`, `I should see the notice "…"`): a project that tests two systems loads each pack in a profile of
its own.

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-coolify`](https://github.com/webship/workspace-coolify) plugin builds the site and wires this
pack into its tests: see [its Install section](https://github.com/webship/workspace-coolify#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The frame and the onboarding

| Step | What it does |
| --- | --- |
| `When I open "Projects" from the menu` | A link of the sidebar's menu ("Servers", "Dashboard" …) |
| `When I choose the "This machine" card` | A card by its heading: a server type of the onboarding, a kind of resource ("Docker Image") |
| `Then the onboarding should show the "Project Setup" step` / `should not show` | A step by its heading, waited for while the server is checked |
| `When I create the suggested project` | The onboarding's "Create "…"" button |
| `Then the setup should list "Server: localhost" as done` / `should not list` | A line of the onboarding's summary with its "Done" mark |
| `Then the page should list "Webship"` / `should not list` | An item of the page's list (projects, environments, resources), by its "Open …" link, waited for |
| `Then I should see the notice "Application settings updated!"` / `should not see` | A notice at the corner of the page |
| `When I confirm the dialog` | A confirmation dialog, stage by stage: "Run Docker Cleanup" unchecked, the name typed, the password of the signed-in account, the last button |

### Projects and environments

| Step | What it does |
| --- | --- |
| `When I open the project "Webship"` | Its card on the projects page; a project with one environment is opened on its own page |
| `When I open the environment "production"` / `… of the project "Webship"` | Its card in the project |
| `When I create the project "webship-test-project"` / `… described as "…"` | The "New Project" dialog; the app opens its "production" environment |
| `When I create the environment "webship-test-env"` | The "New Environment" dialog of the project open now; the app opens it |
| `When I delete the project "…"` / `When I delete the environment "…"` | The settings page, its delete button and the dialog; waited until the list no longer has it |
| `Given there is no project "webship-test-project"` | Deletes it when it is there: a scenario's clean-up |

### Servers

| Step | What it does |
| --- | --- |
| `When I open the server "localhost"` | Its card on the servers page |
| `Then the server "localhost" should show "This is the server"` / `should not show` | The text of its card, read again until it holds |
| `Then the server should be ready` / `should not be ready` | The overview of the server open now says it is reachable and validated |

### Resources

| Step | What it does |
| --- | --- |
| `When I add a resource to the environment "production" of the project "Webship"` | The "Add resource to …" link: the kinds of resource, to choose with the card step |
| `When I open the resource "webship-web"` / `… in the environment "production" of the project "Webship"` | Its row in the environment |
| `When I save the changes` | The "Save changes" button, then the app's notice; a refusal fails the step |
| `When I deploy the resource` | The header's "Deploy" (or "Redeploy"); waits for the deployment's page |
| `Then the deployment should succeed` / `should fail` / `… within 3 minutes` | The status of the latest deployment ("Success", "Failed"), within the length given or `paas.deployWait` |
| `Then the deployment log should show "Rolling update completed."` / `should not show` | A line of the deployment's log, waited for |
| `Then the resource status should be "Running"` / `should not be` / `… within 60 seconds` | The status in the header, which the app updates live |
| `Then the resource "webship-web" should show "Exited"` / `should not show` | The text of its row in the environment |
| `When I choose "Stop" from the "More actions" menu` | An item of a menu of the header; confirm next with `When I confirm the dialog` |
| `When I delete the resource` | Its "Danger Zone" page, its delete button and the dialog; waited until the environment no longer lists it |
| `Given there is no resource "webship-test-app" in the environment "production" of the project "Webship"` | Deletes it when it is there: a scenario's clean-up |

webship-js's own `When I fill in "Image name" with "nginx"` and `When I press "Create application"` fill and send the
app's forms.

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The one exception is
  the `@first-run` feature, which registers the root account of a new instance once.
- **What a scenario makes, it removes.** Name things `webship-test-…`, and start a scenario that makes one with
  `Given there is no project "…"` or `Given there is no resource "…" in …`, so a run that stopped half way leaves
  nothing a second run trips on.
- **The test content of the build is read, never changed.**

## What the app does that a suite meets

- The registration form of a new instance shows only in the ten minutes after the app's start; after the first account
  it says "Registration is disabled".
- An account that belongs to two teams (every account also gets a team of its own) lands on "Select a team" at sign-in
  until a team is its current one; the build sets "Root Team".
- The onboarding checks the server over SSH when "This machine" is chosen; a server that lacks `git` or `jq` gets them
  installed first, and the onboarding then waits on a live event to go on (the test server has them).
- A project with one environment opens on that environment; its own page is the project's link in the header.
- Deleting a project or an environment asks for its name; deleting a resource also asks for the account's password,
  and offers "Run Docker Cleanup", which would remove the server's images (the step unchecks it). Stopping a resource
  asks twice.
- A new application from an image is named after its id: rename it with webship-js's `fill in "Name"` and
  `I save the changes`.
- The app shows a sponsorship request and a notifications reminder at the foot of every page until a person closes
  them; they cover the account menu. With `paas.closeReminders` (the default) every page starts as after a person
  closed them once (the app's own browser storage keys hold the date).
- The app allows five sign-ins a minute for an address, then answers "429". The session steps take up the session
  this run opened for the account instead of sending the form again (`paas.reuseSessions`, on by default).
- A deployment pulls its image on the server: the build pulls `nginx:alpine` and the app's helper image first
  (`PULL_IMAGES=1`), so a deployment takes about half a minute and the server's images stay the same.

## Users and roles

| User | Email | Role | What they can do |
| --- | --- | --- | --- |
| `administrator` | `administrator@example.com` | The root account: owner of "Root Team", the instance's administrator | Everything |
| `member` | `member@example.com` | Member of "Root Team" | See the team's projects, servers and resources; no settings, no deletion |

## The test site

The build script [`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes the site in a DDEV
project of type `php` (nginx, no database container of DDEV's), Node.js 24, with four more services
([`site/ddev/docker-compose.coolify.yaml`](site/ddev/docker-compose.coolify.yaml)), each container capped at 1 GB:

1. `server`: the app's one server, built from [`site/ddev/server/`](site/ddev/server/) (`docker:29.10.2-dind` with an
   SSH server, `curl`, `git` and `jq`; root signs in with a key only). It has a fixed address on the project's own
   `sandbox` network; its first start makes the app's SSH key pair in a volume they share and lets the public key in;
2. `postgres` (`postgres:15-alpine`) and `redis` (`redis:7-alpine`), the app's database and queue;
3. `coolify`: the app from its official image (`coollabsio/coolify:4.7.13`), its realtime and terminal servers in
   the same container; nginx ([`site/ddev/nginx-site.conf`](site/ddev/nginx-site.conf)) sends the project's address to
   it, `/app` and `/terminal/ws` to the realtime and terminal servers (WebSockets). Its passwords and keys are made
   once into `.ddev/.env.coolify`, a file only its owner reads;
4. the name the app gives its first server (`host.docker.internal`) is mapped to the server's address in the app's
   container, ahead of the machine's own entry, and the build checks it and then sets the server's address to it;
5. with `FIRST_RUN=1` nothing more: the app shows its registration form. Otherwise the accounts (the first from the
   app's own `ROOT_USER_*` settings), the project `Webship` with the environments `production` and `staging`, the
   application `webship-web` (image `nginx:alpine`, made, not deployed), the onboarding done and auto-update off;
6. with `PULL_IMAGES=1`, the app's helper image and `nginx:alpine` pulled into the server.

Settings: `PROJECT_NAME`, `SITE_DIR`, `APP_VERSION`, `ENGINE_VERSION`, `DB_IMAGE`, `REDIS_IMAGE`, `APP_IMAGE_SEED`,
`ACCOUNT_PASSWORD`, `MEMORY_LIMIT`, `SANDBOX_SUBNET`, `START_LOCK`, `FIRST_RUN`, `PULL_IMAGES`; `ACCOUNTS_ONLY=1`
makes the accounts and the content again, `COUNTS_ONLY=1` prints what the site holds.

The app's own tests are unit and feature tests of its code (no browser suite); the steps come from the app as it
is, explored in a browser.

## Not covered

- Other kinds of resource (Git repositories, Dockerfile, Compose, databases, the one-click services), domains and the
  proxy, environment variables, storage, backups, scheduled tasks, previews, the terminal, monitoring, the deploy
  canvas; remote servers and cloud providers; teams, invitations, API tokens, notifications and instance settings;
  sign-in through an outside identity provider and two-factor sign-in; other languages than English.

## Licence

MIT, see [LICENSE](LICENSE).

---

Logo: Coolify, from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), filled with the brand colour the set
lists (#6B16ED).
