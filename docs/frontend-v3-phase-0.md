# Phase 0 · GCET × Exxat Hackathon 2027

Source baseline 6a4dfab on frontend-v3. No product edits. Awaiting approval.

## Scope and implementation boundaries

React 19, Vite 8, Tailwind 4, Framer Motion, Lucide, Supabase and an Express/Prisma API. App.jsx lazy-loads screens and uses History API navigation with AuthContext and routeAccess.js. Preserve those decisions, API contracts, all consent wording and validation. No new libraries.

Keep HeroDashboard, OrganizingTeamSection, OrganizingTeamPage, their data and the existing public navigation, logo lockup, background, footer, font loading and global rules intact. Keep separate screenshots of the hero, directory and homepage team preview. Compare at identical viewport, scroll position and motion setting each phase. Apply new styles only inside opt-in page or section wrappers, including their dialogs. Leave the shared page shell unchanged.

Assumption for approval — the standalone Overview, Eligibility, Prizes, Timeline, Journey, FAQ and About components below the hero can be redesigned independently. Retain anchors. If spacing moves the protected preview, compare the section in its own frame.

Assumption for approval — faculty work refers to the evaluator portal. There is no faculty route or faculty role. The public faculty coordinators belong to the protected organizing team. EVALUATOR_L1 and EVALUATOR_L2 correspond to virtual and final rounds.

## Journey review and proposed changes

| Area | Current friction | Proposed direction |
| --- | --- | --- |
| Event information | Dense decorative treatments compete with dates, eligibility and instructions | Give eligibility a checklist, present deadlines in order and keep expandable FAQs and journey details. |
| Login, recovery and reset | Small password controls, repeated registration links, rules hard to find | Use a compact mobile form, visible rules, field errors, one primary action and desktop artwork specific to each task. Keep existing autofill and reveal behavior. |
| Registration | /signup redirects to /register. Mobile steps lose descriptive labels. Account creation and verification are separated. | Keep all five steps, announce progress and validation, explain when the six-digit email code is sent, retain review edits and consent dialogs. |
| Participant dashboard | Account details compete with the next team task | Show registration outcome and relevant team action first. Keep profile details accessible. |
| Team | Different paths for create, join, leader submission and read-only membership share dense layouts | Separate the empty and enrolled states, surface the invite code, roster, submission window and permitted next action. No new permissions. |
| Evaluation | Pending work follows multiple counters. Scoring controls lack names | Lead with the filterable queue, group submission links with criteria, label sliders and separate draft saving from final confirmation. |
| Admin | Directory, expandable details, transfers, removal and assignments are dense on phones | Preserve search and filters, display key fields in compact rows, provide keyboard-accessible details and consequence-specific confirmations. |
| Super admin | Submission settings precede every tab, including staff controls and audit history | Give the PDF and submission window their own section, group team decisions, accounts and logs, maintain all role checks. |
| Loading, failed registration check and 404 | Duplicate loading screens and technical messages | Use contextual progress, plain recovery guidance and existing retry or return actions within scope. |

## Findings to keep separate from visual work

- The remember checkbox is local state. Login passes only email and password. The 30-day promise has no corresponding implementation in that handler. Do not alter authentication persistence.
- Reset initially assumes a valid session and does not set that flag false. No live recovery link was tested.
- The development StrictMode build reopened test drafts on step one. Production preview restored steps two through five. Investigate separately before changing draft logic.
- The README mentions participant ID uploads, but the current wizard uses email verification. Only the super admin PDF file input is present. Do not introduce upload fields.
- SignUpPage is not mounted by App.jsx. A signed-out unknown URL resolves to login. The fallback was captured with a synthetic registered user.
- Repeated header, form, password strength, fetch state and dialog markup, small uppercase labels, malformed utilities such as bgerror and hover:texterror, and mixed native and custom confirmations warrant shared scoped components.

## Proposed sequence

1. Scope solid tonal palettes to redesigned surfaces. Use primary #8B5CF6 and secondary #22D3EE from index.css, contrast-adjusted roles, Space Grotesk and Inter. Keep official logos intact. Add system, light and dark preferences, responsive type, 4px spacing, shape, elevation and motion tokens.
2. Add contextual loading states and reduced-motion behavior.
3. Build reusable form, feedback, confirmation and list controls.
4. Use simple account navigation and adaptive navigation for larger staff areas.
5. Redesign login, registration, recovery, verification, reset and legal dialog presentation.
6. Redesign team workflows.
7. Redesign evaluator workflows if confirmed.
8. Complete dashboard, administration, remaining public sections and fallback.
9. Verify six widths in both themes, keyboard and zoom, contrast, performance, state handling and protected-region visual comparisons. Publish local comparison gallery.

Commit locally and report at each phase boundary.

## Baseline checks

- PASS — frontend production build and all 122 Vitest tests across six suites. Vite warns about a 551 kB minified entry chunk.
- PASS — local gallery contains 30 views at 360, 390, 820, 1024, 1440 and 1920 px, captured in Chrome with reduced motion. Existing dark appearance only. Session and API fixtures are confined to browser tests. Public pages use repository assets.
- FAIL — automated axe checks at 390px found issues including 4.23 to 1 white on violet, a 16px login password target, unnamed dashboard buttons, missing scoring slider labels and keyboard access to scroll regions. Protected public findings are recorded only.
- NOT VERIFIED — live auth, email, database, uploads, writes, end-to-end permissions, full keyboard and zoom coverage, normal-motion comparisons, redesigned themes. No local frontend or backend .env supplied. No standalone frontend lint or type-check scripts. Screenshots are visual references only.
