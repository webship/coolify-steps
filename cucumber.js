// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/friends.feature`. cucumber-js 12 adds the paths of the command
// line to the `paths` of this file instead of using them alone, so `paths` is
// left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The default is the local DDEV site that .github/scripts/build-ddev-site.sh
// builds (project "coolifysteps"), never a site of somebody else: the suite
// signs in with the accounts below, makes projects, environments and resources
// named "webship-test-..." (and deploys one on the project's own sandboxed
// server, never the machine) and removes them at the end of their scenario, and
// reads the rest. LAUNCH_URL points it at another site.
const launchUrl = (process.env.LAUNCH_URL || 'https://coolifysteps.ddev.site').replace(/\/+$/, '');

/**
 * An account of the users registry, by its handle. WEBSHIP_USER_<HANDLE>_USERNAME and _PASSWORD replace its values
 * (webship-js's resolveUser reads them). The username is the email address the sign-in form asks for; the name is
 * the one the account menu shows (and the first-run registration gives).
 */
function account(name) {
  return { username: `${name}@example.com`, password: 'dD.123123ddd', name };
}

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // This pack (a project lists node_modules/@webship-js/coolify-steps/tests/step-definitions/**/*.js instead).
    ],
    // FEATURES=tests/features/session.feature,tests/features/cart.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@review runs a lane. The default leaves out work in progress, the assertions that must fail
    // (tests/check-must-fail.js runs them) and the first run of a new instance (CUCUMBER_TAGS=@first-run runs it once,
    // on a site built with FIRST_RUN=1).
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail and not @first-run',
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario.
      // Left out: the browser logs "Failed to load resource ... status of N" for a wrong password (422), a page a role
      // may not open (403) and a thing that is not there (404), and "net::ERR_NETWORK_CHANGED" when the server makes
      // the network of a deployment on the machine running the browser (the app is not at fault).
      javascript: { mode: process.env.WEBSHIP_JS_ERROR_MODE || 'warn', levels: ['error'], ignore: 'status of (401|403|404|422)|ERR_NETWORK_CHANGED', beforeScenario: false, afterScenario: true },
      // The accounts that "I log in as ..." uses, by handle. They are configuration, not test data: the build of the
      // site creates them (.github/scripts/build-ddev-site.sh, or the Webship Workspace's builder) and a feature never
      // creates or deletes one (the @first-run feature registers the first one on a new instance, once).
      // administrator is the first account, the owner of "Root Team" and the instance's administrator; member is a
      // member of "Root Team" (no settings, no team management).
      users: {
        administrator: account('administrator'),
        member: account('member'),
      },
      // The wait lengths of every step of this pack, in milliseconds (webship-js's waitBudget): lookup, an element a
      // step is about to act on; step, what a step waits to see after an action; page, a page to load. The
      // WEBSHIP_WAIT_LOOKUP, WEBSHIP_WAIT_STEP and WEBSHIP_WAIT_PAGE variables win.
      timeouts: { lookup: 5000, step: 15000, page: 30000 },
      // The settings of this pack:
      //   deployWait      how long a deployment may take, in seconds, when the step gives no length (PAAS_DEPLOY_WAIT
      //                   wins); a deployment pulls its image on the server
      //   closeReminders  start every page as after a person closed the app's two reminders once (its own browser
      //                   storage keys); false shows them
      //   serverReadyText the words of a server's overview that say it is ready
      //   reuseSessions   a scenario of an account this run signed in already starts from that session (the app
      //                   allows five sign-ins a minute for an address); false always sends the sign-in form
      paas: {
        deployWait: Number(process.env.PAAS_DEPLOY_WAIT) || 180,
        closeReminders: true,
        serverReadyText: 'ready to host resources',
        reuseSessions: true,
      },
      minWaitTime: {
        page: 3000,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
