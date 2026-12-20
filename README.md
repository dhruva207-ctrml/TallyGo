# TallyGo

TallyGo tracks group trips, shared expenses, and suggested settlements. Trip and expense records are stored in Firebase Realtime Database at `users/{uid}/trips/{tripId}`.

1. Create a Firebase project, register a web app, and create a Realtime Database.
2. Enable Email/Password and Google under Firebase Authentication's sign-in providers.
3. Copy `.env.example` to `.env.local` and fill in the Firebase web app configuration, including the Realtime Database URL. Add `GEMINI_API_KEY` to enable the chat assistant.
4. Publish `database.rules.json` as the Realtime Database rules. They restrict each account to its own data under `users/{uid}`; do not use public read/write rules.
5. Add `localhost` and the deployed host to Firebase Authentication's authorized domains.


Firebase Authentication provides email/password accounts, Google sign-in, protected app routes, and logout. Trip and expense changes are written to Firebase Realtime Database and update live across the signed-in account's sessions. Existing browser-local trip data is imported into the account's database the first time it connects.

Features: trips, members, equal/exact/percentage expense splits, balances, minimum-transfer settlement engine, active-trip HUD, and browser notifications.



Milestone 1 planning and evidence:

- [Assumptions](./docs/milestone-1/ASSUMPTIONS.md)
- [Design and implementation](./docs/milestone-1/DESIGN.md)
- [GitHub issues](./docs/milestone-1/ISSUES.md)
- [Screenshots](./docs/milestone-1/screenshots/)
- [Wireframes](./docs/milestone-1/wireframes/)
