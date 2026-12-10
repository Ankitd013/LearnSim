# Backend upgrade — version 3

The current operational guide is [DEMO_BACKEND.md](DEMO_BACKEND.md). It covers the isolated judge broker, private lesson storage, atomic provider budgets, Appwrite bootstrap, shared Function code, permissions and recovery.

The two launch modes have different purposes:

- `npm run start:demo`: local loopback development server, isolated public judge sessions, no production account login, AI disabled unless explicitly enabled.
- `npm start` or `npm run start:local`: ordinary server, with hosted authentication and HTTPS deployment settings configured by the administrator. Demo access defaults to disabled.

New classroom publication uses the private runtime service and an explicit student projection. Static clients read through the Function `read-share` action. They must not read the historical `classroom_activities` table directly.

Before a hosted release, rebuild the Function, deploy the matching client/server, review the legacy privacy plan, provision an isolated demo project if needed, then record actual permission, transaction, two-session, sharing and provider checks. The supplied configuration files and offline fixture tests do not prove that the live Appwrite environment has these settings.

The older [version 2 guide](reference-v2/BACKEND_UPGRADE.md) is retained as historical migration context only. Its broad catalogue and public-table instructions are superseded.
