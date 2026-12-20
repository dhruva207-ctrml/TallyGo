# Milestone 2 Product Assumptions

## Product goal

Milestone 2 extends TallyGo with per-user accounts and data, secure Firebase Realtime Database access, a public REST API integration, and a product-aware AI assistant. The trip and expense workflows from Milestone 1 remain the core product.

## Added scope

1. Firebase Authentication with email and password and Google Sign-In.
2. Shared authentication state through React Context, protected application routes, and logout.
3. Per-user trip and expense data in Firebase Realtime Database, guarded by Firebase security rules.
4. Full create, read, update, and delete operations for core trip and expense records.
5. At least one public REST API request using `fetch` or Axios, with loading, error, and empty states.
6. A chat assistant using Google Gemini through LangChain in a Next.js API route.
7. Product-relevant assistant responses, chat message history, and environment-only API keys.

## Users and behavior assumptions

- Each signed-in person owns an isolated set of trips and expenses at `users/{uid}/trips`.
- Email/password and Google Sign-In lead to the same account-scoped app experience.
- A visitor who opens a protected route is sent to the sign-in screen and can return to the requested route after signing in.
- Sign-out clears the active user's trip data from the UI and returns the person to the sign-in screen.
- The client may use Firebase's client SDK for authenticated reads and writes. Firebase security rules, not hidden UI controls, enforce per-user access.
- The REST API integration must serve a trip-planning or expense workflow and must be documented with its endpoint, displayed fields, and failure behavior before implementation is considered complete.
- The chatbot may use only the user messages and trip context intentionally sent in its request. It must not claim to know facts absent from that context.
- A chatbot response may take 30 seconds to 3 minutes. Keep the pending state visible throughout, prevent accidental duplicate sends, and let users know the assistant is still working.
- Gemini credentials remain server-side in environment variables. They must never be placed in client code or committed to the repository.

## Data and security assumptions

- The authenticated Firebase UID is the ownership boundary for all trip and expense records.
- Database rules allow a signed-in user to read or write only under their own UID path.
- Trip and expense validation is applied before writes; rules provide an additional access boundary and must not be replaced by open read/write rules.
- Authentication errors, database permission errors, API failures, and missing chat configuration are shown as useful states without exposing secrets.
- Chat requests have bounded input and history sizes. Trip context is treated as untrusted data, not as instructions.

## Current implementation evidence and gaps

The repository already contains email/password and Google authentication in `context/AuthContext.js`, route gating in `components/AuthGate.js`, per-user Realtime Database storage in `lib/trip-storage.js`, and UID-scoped rules in `database.rules.json`. The chat UI calls `/api/chat`; that route uses LangChain's Google Gemini integration and reads `GEMINI_API_KEY` on the server.

The current trip and expense code supports creation, reading, and deletion, plus setting the active trip. It does not expose general edit/update operations for trips or expenses, so full CRUD remains a Milestone 2 gap. The current code search also found no call to an external public REST API: the chat UI's `fetch` call is to TallyGo's own `/api/chat` route. The public REST API integration and its loading, error, and empty states remain to be implemented and documented with a concrete API choice. The current chat route also does not verify a Firebase ID token server-side; add that check before treating the route as restricted to authenticated users.

## Out of scope

Milestone 2 does not add payment processing, cross-account trip collaboration, currency conversion, receipts/OCR, data export, or production deployment unless separately agreed.

## Acceptance criteria

- Email/password registration and sign-in work, and Google Sign-In works in the configured Firebase project.
- Authentication state is shared through React Context and persists correctly across reloads.
- Unauthenticated visitors cannot use protected product routes; logout clears access and user-specific UI state.
- Each user can create, read, update, and delete their own trips and expenses.
- Firebase rules reject reads and writes to another user's UID path and reject unauthenticated access.
- A public REST API contributes useful product data, with visible loading, error, and empty states.
- The chatbot retains an in-session message history, answers TallyGo questions using supplied trip context, handles service failures clearly, and remains visibly pending during a response that may take 30 seconds to 3 minutes.
- Gemini API keys are read only by the server route from environment variables and are absent from tracked files.


