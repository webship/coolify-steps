#!/usr/bin/env bash
# Builds the site the suite runs against, in a DDEV project of type php (nginx-fpm, no database container of DDEV's):
#
#   https://<project>.ddev.site   the self-hosted PaaS (its official image at a pinned release), through the web
#                                 container's nginx (site/ddev/nginx-site.conf)
#
# The app manages one server of its own: a Docker-in-Docker service of the project with an SSH server ("server",
# site/ddev/server/), which answers on the project's network to the name the app gives its first server, so the
# app's "localhost" is this sandbox. The host's Docker socket is never mounted and the app never gets SSH to the
# machine. The app's database (PostgreSQL) and queue (Redis) are services of the project too
# (site/ddev/docker-compose.coolify.yaml). Each container is capped at MEMORY_LIMIT.
#
# What the build puts in the app (the suite reads these and leaves them as they are):
#   the project "Webship" with its environments "production" and "staging"; in "production" the application
#   "webship-web" from the Docker image nginx:alpine (made, not deployed); the onboarding done. With PULL_IMAGES=1 the
#   server holds the app's helper image and that image from the start (a deployment pulls them otherwise, and a run
#   would change what the server holds).
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                          (default coolifysteps)
#   SITE_DIR          the project folder                             (default a new temporary folder)
#   APP_VERSION       the release of the app's image                 (default 4.7.13)
#   ENGINE_VERSION    the release of the Docker-in-Docker image      (default 29.10.2)
#   DB_IMAGE          the database image                             (default postgres:15-alpine, the app's own)
#   REDIS_IMAGE       the queue image                                (default redis:7-alpine, the app's own)
#   APP_IMAGE_SEED    the image of the application the build makes   (default nginx:alpine)
#   ACCOUNT_PASSWORD  the password of the accounts below             (default the workspace's shared test password)
#   MEMORY_LIMIT      the memory cap of each container               (default 1g)
#   SANDBOX_SUBNET    the /24 range of the network of the app and its server, the server at .10 (default
#                     10.213.N.0/24, N from the project name)
#   START_LOCK        a lock file: `ddev start` runs under `flock -x` on it (machines with several builds at once)
#   FIRST_RUN         1: make no account and no content: the app shows its first-run registration and onboarding
#                     (the @first-run feature walks them); then ACCOUNTS_ONLY=1 adds the rest
#   PULL_IMAGES       1: pull the app's helper image and APP_IMAGE_SEED into the server (CI and the suite's counts);
#                     with FIRST_RUN=1, at the ACCOUNTS_ONLY=1 call that follows the first run
#   ACCOUNTS_ONLY     1: build nothing; write the accounts below again, and the content above when it is missing
#   COUNTS_ONLY       1: build nothing; print what the site holds (accounts, teams, projects, environments,
#                     resources, servers, keys, and the server's containers, images, volumes and networks)
#
# The accounts are configuration: this script makes them and cucumber.js names them; the features never create or
# delete one. Each signs in with its email address.
#   administrator  administrator@example.com  the first account: the instance's administrator, owner of "Root Team"
#   member         member@example.com         a member of "Root Team" (no settings, no team management)
#
# Only the open-source self-hosted app is used: no cloud account, no sign-in to any vendor service; auto-update is
# off.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-coolifysteps}"
APP_VERSION="${APP_VERSION:-4.7.13}"
ENGINE_VERSION="${ENGINE_VERSION:-29.10.2}"
DB_IMAGE="${DB_IMAGE:-postgres:15-alpine}"
REDIS_IMAGE="${REDIS_IMAGE:-redis:7-alpine}"
APP_IMAGE_SEED="${APP_IMAGE_SEED:-nginx:alpine}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1g}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
DEFAULT_PASSWORD='dD.123123ddd'
SITE_URL="https://${PROJECT_NAME}.ddev.site"
APP_CONTAINER="ddev-${PROJECT_NAME}-coolify"
SANDBOX_SUBNET="${SANDBOX_SUBNET:-10.213.$(( $(printf '%s' "$PROJECT_NAME" | cksum | cut -d' ' -f1) % 200 + 20 )).0/24}"
SERVER_IP="${SANDBOX_SUBNET%.*}.10"

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"
cd "$SITE_DIR"

# A command in a container of the project, with stdin closed (an open stdin pipe keeps some tools waiting).
in_web() { ddev exec "$1" < /dev/null; }
in_server() { ddev exec -s server "$1" < /dev/null; }

# A PHP script run in the app with the app booted, read from stdin (a password in it never goes on a command line).
# The password and the seed image come from the settings of this script.
app_php() {
  local body="$1"
  {
    printf '%s\n' '<?php' 'require "vendor/autoload.php";' '$app = require "bootstrap/app.php";' \
      '$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();'
    printf '$password = %s;\n' "$(P="${ACCOUNT_PASSWORD:-$DEFAULT_PASSWORD}" python3 -c 'import json,os; print(json.dumps(os.environ["P"]))')"
    printf '$seedImage = %s;\n' "$(S="$APP_IMAGE_SEED" python3 -c 'import json,os; print(json.dumps(os.environ["S"]))')"
    printf '%s\n' "$body"
  } | docker exec -i -w /var/www/html "$APP_CONTAINER" php
}

wait_for_app() {
  local i
  for i in $(seq 1 150); do
    if in_web 'curl -fsS -o /dev/null --max-time 5 http://coolify:8080/api/health' > /dev/null 2>&1; then return 0; fi
    sleep 2
  done
  echo "The app did not answer at http://coolify:8080 in the project; the last lines of its log:" >&2
  ddev logs -s coolify --tail 60 < /dev/null >&2 || true
  return 1
}

# The app seeds itself at its start (its database, the "localhost" server, the first account); wait until it has.
wait_for_seed() {
  local i
  for i in $(seq 1 90); do
    if app_php 'echo App\Models\Server::find(0) ? "yes" : "no";' 2> /dev/null | grep -q yes; then return 0; fi
    sleep 2
  done
  echo "The app did not seed its first server; the last lines of its log:" >&2
  ddev logs -s coolify --tail 60 < /dev/null >&2 || true
  return 1
}

# The accounts (see the header): the first one is the instance's administrator (the app makes it from ROOT_USER_*
# at its first start, or the @first-run feature registers it); the member is added to "Root Team". An account that
# is there already gets its name, its role and its password back.
write_accounts() {
  app_php '
use App\Models\User; use App\Models\Team; use Illuminate\Support\Facades\Hash;
$team = Team::find(0);
$wanted = [["administrator", "administrator@example.com", "owner"], ["member", "member@example.com", "member"]];
foreach ($wanted as [$name, $email, $role]) {
  $user = User::where("email", $email)->first();
  if (! $user && $role === "owner") {
    $user = User::find(0) ?: (new User)->forceFill(["id" => 0]);
  }
  if (! $user) { $user = new User; }
  $user->forceFill(["name" => $name, "email" => $email, "password" => Hash::make($password), "email_verified_at" => now(), "force_password_reset" => false])->save();
  if ($user->teams()->where("team_id", 0)->exists()) {
    $user->teams()->updateExistingPivot(0, ["role" => $role]);
  } else {
    $user->teams()->attach($team, ["role" => $role]);
  }
  // A new account also gets a team of its own: "Root Team" is the one it opens at sign-in.
  $user->forceFill(["current_team_id" => 0])->save();
  echo "  {$name}: {$email}, {$role} of Root Team (id {$user->id})\n";
}
'
}

# The content the suite reads (see the header), made when it is missing, and the onboarding marked done.
write_content() {
  app_php '
use App\Models\Project; use App\Models\Environment; use App\Models\Application; use App\Models\StandaloneDocker; use App\Models\Team; use App\Models\InstanceSettings;
$team = Team::find(0);
$team->forceFill(["show_boarding" => false])->save();
// The app caches the team of each account for an hour: forget it, so the next page reads the team again.
foreach (App\Models\User::pluck("id") as $id) { Illuminate\Support\Facades\Cache::forget("user:{$id}:team:0"); }
InstanceSettings::get()->forceFill(["is_auto_update_enabled" => false])->save();
$project = Project::where("team_id", 0)->where("name", "Webship")->first();
if (! $project) {
  $project = Project::create(["name" => "Webship", "description" => "The test content of the step pack", "team_id" => 0]);
}
foreach (["production", "staging"] as $name) {
  if (! $project->environments()->where("name", $name)->exists()) {
    Environment::create(["name" => $name, "project_id" => $project->id]);
  }
}
$production = $project->environments()->where("name", "production")->first();
$destination = StandaloneDocker::find(0);
if (! Application::where("name", "webship-web")->where("environment_id", $production->id)->exists()) {
  $image = explode(":", $seedImage);
  $app = new Application;
  $app->forceFill([
    "name" => "webship-web",
    "description" => "made by the build of the test site",
    "build_pack" => "dockerimage",
    "docker_registry_image_name" => $image[0],
    "docker_registry_image_tag" => $image[1] ?? "latest",
    "ports_exposes" => "80",
    "git_repository" => "coollabsio/coolify",
    "git_branch" => "main",
    "environment_id" => $production->id,
    "destination_id" => $destination->id,
    "destination_type" => StandaloneDocker::class,
  ])->save();
}
echo "  the project Webship: production, staging; the application webship-web ({$production->name})\n";
'
}

# The app removes what a resource ran on its server in a job of its queue, after the page says it is deleted: wait
# (at most two minutes) until its queues are empty, so the counts see the server as the run left it.
wait_for_queue() {
  local i
  for i in $(seq 1 60); do
    if [ "$(app_php 'echo Illuminate\Support\Facades\Queue::size("high") + Illuminate\Support\Facades\Queue::size("default");' 2> /dev/null)" = "0" ]; then return 0; fi
    sleep 2
  done
  echo "  (the app's queue did not empty in two minutes)" >&2
}

# What the site holds, one sorted line each, to compare runs (a run must leave it as it found it).
counts() {
  wait_for_queue
  app_php '
use App\Models\User; use App\Models\Team; use App\Models\Project; use App\Models\Environment; use App\Models\Application; use App\Models\Server; use App\Models\PrivateKey; use App\Models\Service;
$line = fn ($label, $items) => print($label . ": " . (count($items) ? implode(" ", collect($items)->sort()->values()->all()) : "none") . "\n");
$line("accounts", User::all()->map(fn ($u) => $u->email . "(" . ($u->teams()->where("team_id", 0)->first()?->pivot->role ?? "-") . ")")->all());
$line("teams", Team::pluck("name")->all());
$line("projects", Project::pluck("name")->all());
$line("environments", Environment::with("project")->get()->map(fn ($e) => $e->project->name . "/" . $e->name)->all());
$line("applications", Application::pluck("name")->all());
$line("services", Service::pluck("name")->all());
$line("servers", Server::pluck("name")->all());
$line("keys", PrivateKey::pluck("name")->all());
'
  # The app's own helpers on the server (its proxy, its metrics agent and the images it pulls for them at its start)
  # are left out: they come and go on the app's own schedule.
  echo "containers: $(in_server 'docker ps -a --format "{{.Names}}:{{.State}}"' | grep -Ev '^coolify-(proxy|sentinel)' | sort | tr '\n' ' ')"
  echo "images: $(in_server 'docker image ls --format "{{.Repository}}"' | grep -Ev '^(coollabsio/sentinel|traefik|busybox)$' | sort -u | tr '\n' ' ')"
  echo "volumes: $(in_server 'docker volume ls --format "{{.Name}}"' | sort | tr '\n' ' ')"
  echo "networks: $(in_server 'docker network ls --format "{{.Name}}"' | sort | tr '\n' ' ')"
}

# The app's helper image and the seed image, pulled into the server (PULL_IMAGES=1).
pull_images() {
  local helper
  helper="$(app_php 'echo config("constants.coolify.helper_image") . ":" . getHelperVersion();')"
  in_server "docker pull -q ${helper}" > /dev/null
  in_server "docker pull -q ${APP_IMAGE_SEED}" > /dev/null
  echo "  the server holds the helper image ${helper} and ${APP_IMAGE_SEED}"
}

if [ "${ACCOUNTS_ONLY:-}${COUNTS_ONLY:-}" != "" ] && [ ! -f .ddev/config.yaml ]; then
  echo "SITE_DIR=${SITE_DIR} holds no site: give SITE_DIR the folder of the built site." >&2
  exit 1
fi
if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then write_accounts; write_content; [ "${PULL_IMAGES:-}" = "1" ] && pull_images; exit 0; fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then counts; exit 0; fi

# A project of this name somewhere else is somebody else's: never touch it.
if ddev describe "$PROJECT_NAME" -j < /dev/null > /dev/null 2>&1; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j < /dev/null 2> /dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

mkdir -p public
cat > public/index.html <<'HTML'
<!doctype html><title>Served by the self-hosted PaaS</title><p>Every request of this project goes to the self-hosted PaaS.</p>
HTML
ddev config --project-type=php --docroot=public --project-name="$PROJECT_NAME" --nodejs-version=24 \
  --webserver-type=nginx-fpm --omit-containers=db < /dev/null
mkdir -p .ddev/nginx_full .ddev/server
cp "$REPO_DIR/site/ddev/nginx-site.conf" .ddev/nginx_full/nginx-site.conf
cp "$REPO_DIR/site/ddev/server/Dockerfile" "$REPO_DIR/site/ddev/server/start-server.sh" .ddev/server/
sed -e "s#@APP_IMAGE@#docker.io/coollabsio/coolify:${APP_VERSION}#" -e "s#@ENGINE_IMAGE@#docker:${ENGINE_VERSION}-dind#" \
  -e "s#@DB_IMAGE@#${DB_IMAGE}#" -e "s#@REDIS_IMAGE@#${REDIS_IMAGE}#" \
  -e "s#@MEMORY_LIMIT@#${MEMORY_LIMIT}#g" -e "s#@SANDBOX_SUBNET@#${SANDBOX_SUBNET}#" -e "s#@SERVER_IP@#${SERVER_IP}#g" "$REPO_DIR/site/ddev/docker-compose.coolify.yaml" > .ddev/docker-compose.coolify.yaml
cat > .ddev/docker-compose.memory.yaml <<YAML
# The memory cap of the web container of this project (nginx in front of the app).
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
YAML

# The app's settings and secrets, made once, in a file only its owner reads (the services read it as an env_file).
if [ ! -s .ddev/.env.coolify ]; then
  (
    umask 077
    P="${ACCOUNT_PASSWORD:-$DEFAULT_PASSWORD}" FIRST="${FIRST_RUN:-}" python3 - > .ddev/.env.coolify <<'PY'
import base64, os, secrets
db = secrets.token_hex(16)
lines = [
    "APP_NAME=Coolify", "APP_ID=" + secrets.token_hex(16),
    "APP_KEY=base64:" + base64.b64encode(secrets.token_bytes(32)).decode(),
    "DB_CONNECTION=pgsql", "DB_USERNAME=coolify", "DB_DATABASE=coolify", "DB_PASSWORD=" + db,
    "POSTGRES_USER=coolify", "POSTGRES_DB=coolify", "POSTGRES_PASSWORD=" + db,
    "REDIS_PASSWORD=" + secrets.token_hex(16),
    "PUSHER_APP_ID=" + secrets.token_hex(16), "PUSHER_APP_KEY=" + secrets.token_hex(16),
    "PUSHER_APP_SECRET=" + secrets.token_hex(16),
    "AUTOUPDATE=false", "REGISTRY_URL=docker.io",
]
if not os.environ.get("FIRST"):
    lines += ["ROOT_USERNAME=administrator", "ROOT_USER_EMAIL=administrator@example.com",
              "ROOT_USER_PASSWORD=" + os.environ["P"]]
print("\n".join(lines))
PY
  )
fi

if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
wait_for_app
wait_for_seed

# The app's first server must be the project's own: the name the app gave it resolves to the server service, never
# the machine; then its address is set to the server's own, so nothing depends on that name again.
RESOLVED="$(docker exec "$APP_CONTAINER" getent hosts host.docker.internal | awk '{print $1}' | head -n 1)"
if [ "$RESOLVED" != "$SERVER_IP" ]; then
  echo "The app's first server resolves to ${RESOLVED:-nothing}, not to the project's server (${SERVER_IP}): stopping." >&2
  ddev stop < /dev/null || true
  exit 1
fi
app_php "\$server = App\Models\Server::find(0); \$server->forceFill(['ip' => '${SERVER_IP}'])->save(); echo '  the first server \"' . \$server->name . '\" is the project\'s own: root@${SERVER_IP}' . PHP_EOL;"

# The network the app puts its resources in, on the server (the installer makes it on a real machine).
in_server 'docker network inspect coolify > /dev/null 2>&1 || docker network create --attachable coolify > /dev/null'

# At the first run the root account must be registered within minutes of the app's start: the images are pulled
# with ACCOUNTS_ONLY=1 then.
if [ "${FIRST_RUN:-}" != "1" ]; then
  write_accounts
  write_content
  [ "${PULL_IMAGES:-}" = "1" ] && pull_images
fi

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
  echo "SITE_DIR=$SITE_DIR" >> "$GITHUB_ENV"
fi
VERSION="$(app_php 'echo config("constants.coolify.version");' 2> /dev/null || echo unknown)"
echo "Built the self-hosted PaaS ${VERSION} at ${SITE_URL}, managing the project's own server (Docker ${ENGINE_VERSION})${FIRST_RUN:+, at its first run (no account yet)}"
