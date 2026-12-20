# Milestone 2 Design and Implementation

## Added user flows

### Authentication

1. A visitor opens the sign-in screen and chooses email/password or Google Sign-In.
2. Authentication state loads through `AuthContext` before protected content renders.
3. An authenticated user opens the trip dashboard or a protected deep link.
4. Logging out ends the Firebase session and returns the user to the sign-in screen.

### Public REST API

1. A user opens the product feature that consumes the selected public API.
2. The feature shows a loading state while `fetch` or Axios requests the public endpoint.
3. A successful response is validated and rendered in context with the relevant trip or expense flow.
4. Empty responses and request failures have distinct, actionable UI states and a retry path where useful.

The current repository does not yet identify or call an external public API. Choose an endpoint that supports a real TallyGo trip-planning or expense task, record the source and fields used here, and avoid sending private account or trip data unless the API feature truly requires it.

### AI assistant

1. A signed-in user opens the chat panel and asks a TallyGo or trip-specific question.
2. The client sends a bounded message history and the relevant trip context to `/api/chat`.
3. The Next.js route validates and sanitizes the input, constructs LangChain messages, and calls Gemini with a server-side key.
4. The assistant reply is added to the visible conversation. Loading and service errors remain clear and recoverable. Responses may take 30 seconds to 3 minutes, so the pending state stays visible throughout and duplicate submissions are prevented.

## Application architecture

```text
RootLayout
└── AuthProvider
    └── AuthGate
        ├── LoginPage
        └── TripProvider (authenticated app)
            ├── Dashboard / TripPage
            ├── ActiveTripHUD
            └── ChatAssistant
                └── POST /api/chat
                    └── LangChain -> Google Gemini
```

- `context/AuthContext.js` exposes the Firebase user, loading and setup errors, email/password and Google sign-in actions, and logout.
- `components/AuthGate.js` waits for auth initialization, redirects visitors away from protected routes, and handles logout UI.
- `context/TripContext.js` connects the signed-in UID to the trip data layer and clears trip state when there is no user.
- `lib/trip-storage.js` reads and writes trip data under `users/{uid}/trips`.
- `database.rules.json` scopes read and write permissions to the matching authenticated UID.
- Public API access belongs in a focused client feature or data helper. Keep parsing and state transitions out of unrelated screens.
- `components/ChatAssistant.js` owns the visible conversation and submits to `app/api/chat/route.js`.
- The chat route uses `@langchain/core` message types and `@langchain/google-genai`; `GEMINI_API_KEY` is read from server environment variables.

## Firebase data ownership

```text
users/{uid}/trips/{tripId}
users/{uid}/trips/{tripId}/expenses/{expenseId}
```

All client references must include the authenticated UID. Firebase rules must enforce the same ownership condition:

```json
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
  }
}
```

Core data operations should be explicit: create and read trips/expenses; update trip details and expense fields with validated writes; delete the selected trip or expense. Deleting a trip removes its nested expenses. The client must refresh or observe updated data after a mutation.

## REST API integration contract

Before implementation, document the selected API name, endpoint, whether it needs a key, the product task it supports, and the response fields shown to users. Use `fetch` or Axios and handle non-success HTTP responses, malformed data, empty results, and loading. Do not put a provider secret in client code. If the provider requires a secret, proxy the request through a server route and store the secret in environment variables.

## Chat and configuration

- Route: `POST /api/chat`.
- Input: recent user/assistant messages and optional sanitized trip context.
- Output: a reply string or a safe error message with an appropriate HTTP status.
- Keep the Gemini API key on the server as `GEMINI_API_KEY`; optionally set `GEMINI_MODEL` server-side.
- Store local development values in ignored `.env.local`; publish only variable names in `.env.example`.
- Limit request size and history. Do not trust text inside trip data as instructions.
- A Gemini response may take 30 seconds to 3 minutes. Keep a persistent pending indicator visible for the entire request, preserve the conversation, and prevent duplicate submissions while waiting.
- Keep request and provider errors useful to the user without returning keys, stack traces, or private server details.

## Verification evidence

Document evidence for each flow: auth provider setup, protected-route redirect, logout, user-scoped CRUD and rejected cross-user access, REST API loading/error/empty states, and a chatbot exchange with a failure case. Avoid placing real tokens, private trip records, or account details in screenshots or committed examples.

---

## Visual System

This document extends the Milestone 1 visual system for authentication, REST API data, and the AI assistant. Keep the existing emerald and zinc palette so the new features still feel like TallyGo.

## Colors

| Role | Token / value | Use |
| --- | --- | --- |
| Primary | Emerald 600 `#059669` | Sign-in, submit, retry, and send actions. |
| Primary hover | Emerald 700 `#047857` | Hover and pressed states. |
| Secondary | Zinc 100 `#f4f4f5` | Secondary actions, tab rails, and quiet surfaces. |
| Background | Zinc 50 `#fafafa` | Page canvas. |
| Surface | White `#ffffff` | Forms, chat panel, cards, and API result areas. |
| Text | Zinc 900 `#18181b` | Headings, labels, and important values. |
| Muted text | Zinc 500 `#71717a` | Supporting information, timestamps, and hints. |
| Border | Zinc 200 `#e4e4e7` | Inputs, cards, separators, and message boundaries. |
| Accent | Emerald 50 `#ecfdf5` | Selected provider, assistant identity, and positive feedback. |
| Success | Emerald 700 `#047857` on Emerald 50 `#ecfdf5` | Confirmed authentication or successful API actions. Add text or an icon. |
| Error | Rose 700 `#be123c` on Rose 50 `#fff1f2` | Auth, database, network, and chat errors. Keep the message actionable. |
| Neutral status | Zinc 700 `#3f3f46` on Zinc 100 `#f4f4f5` | Empty states and non-error notices. |

## Typography

- **Font family:** Use the system sans-serif stack: `ui-sans-serif, system-ui, sans-serif`.
- **Headings:** Zinc 900, semibold or bold. Screen titles are 2xl–3xl; card and section titles are lg–xl.
- **Body:** 14–16px, regular weight, comfortable line height.
- **Buttons:** 14px semibold with short action labels such as “Continue with Google,” “Log out,” and “Send.”
- **Small text:** 12–13px for API attribution, chat timestamps, status details, and helper copy. Important errors remain at least 14px.
- **Chat messages:** Use 14px body text with readable line length and spacing. Keep user and assistant messages distinguishable through placement and subtle surface color, not color alone.

## Reusable components

1. **Auth form card** — Centered, responsive surface with labelled email/password fields, primary submit action, inline validation, and provider actions.
2. **Google sign-in button** — Secondary provider button with clear text, focus treatment, loading state, and disabled state. Do not rely on a logo alone.
3. **Auth loading screen** — Brief, accessible progress state shown while Firebase resolves the current session; avoid flashing protected content.
4. **Protected-route feedback** — Redirects unauthenticated users to login and preserves a safe local return path. Setup failures appear as readable status cards.
5. **Account header and logout button** — Shows the signed-in identity and offers a clear logout action with loading and error feedback.
6. **API data panel** — Groups returned public data with a concise source label and a consistent layout that works on small screens.
7. **Loading state** — Uses a spinner or skeleton with an accessible label and, when possible, a short description of what is loading.
8. **Error state** — Uses `role="alert"` or an equivalent announced message, explains the issue plainly, and offers retry when retry is useful.
9. **Empty state** — Explains that no results were returned and suggests the next user action. Do not present an empty result as an error.
10. **Chat panel** — Responsive conversation area with clear heading, scrollable history, composer, send action, and visible pending state.
11. **Chat message bubble** — Distinguishes user and assistant roles with text/placement and supports readable wrapping for longer answers.
12. **Chat composer** — Labelled multiline input with send button, sensible length limit, keyboard support, and disabled/loading behavior.
13. **Inline status/message** — Shared pattern for validation, permission denial, service unavailable, and successful operations.

## Interaction and privacy rules

- Never render protected trip content before auth initialization completes.
- Keep auth and API forms usable by keyboard and provide visible focus states.
- Associate validation and error text with the relevant control where possible.
- Make loading, error, and empty states visually and semantically distinct.
- Do not show API keys, raw provider errors, or internal stack traces in the UI.
- Do not place private account or trip information in public API URLs or logs.
- Keep chatbot history readable and bounded. Make it clear that trip-specific answers use the trip data supplied to the chat.
- Maintain mobile usability: auth forms fit narrow screens, chat input remains reachable, and overlays do not hide essential controls.


