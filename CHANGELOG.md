# Changelog

## 2.0.0 (2026-12-21)

- First release: step definitions for the self-hosted PaaS Coolify (4.7): the first run of a new instance (the root
  account through the registration form, the onboarding's steps, cards and summary), the sign-in and its refusal, the
  account menu and signing out; the menu, the lists of "Open …" items, the notices and the confirmation dialogs;
  projects and environments (open, create, delete, clean-up); servers (their cards, a server's page and whether it is
  ready); resources (add one from a container image, save its settings, deploy it and wait for the deployment, its
  log, its status, an action of its menu, delete it, clean-up, its row). Proven on Coolify 4.7.13 managing a
  sandboxed server of its own (Docker in Docker 29.10.2 with SSH), on Node.js 24 and 26, with webship-js 2.0.22.
