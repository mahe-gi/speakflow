# SpeakFlow - Project Rules & Engineering Contract

This document serves as a binding engineering contract for all current and future implementation work on **SpeakFlow**. Every developer and AI agent must strictly abide by these rules without exception.

---

## 1. Architecture

- **Feature-First Architecture**: Source code must be organized by domain features under `src/features/` (e.g., `auth`, `onboarding`, `matching`, `voice`).
- **Thin Route Files**: Route files inside `app/` must remain strictly responsible for routing and navigation transitions. All UI rendering and screen components must live inside `src/features/`.
- **Separation of Concerns**: Business logic, state transitions, and network requests belong in feature-specific services (`src/services/` or `src/features/<feature>/services/`) and custom hooks (`src/hooks/`).
- **Single Source of Truth**: Do not duplicate application state across multiple stores or components.
- **No Premature Infrastructure**: Do not introduce microservices, Redis, background workers, or complex secondary backends.
- **Adhere to Frozen Architecture**: Follow the frozen Lean MVP architecture unless an explicit revision is approved by the user.

---

## 2. TypeScript

- **Strict Mode**: The project enforces `"strict": true` in `tsconfig.json`. All code must compile cleanly without warnings or errors.
- **No `any`**: Never use the `any` type under any circumstances. Use `unknown` with narrowing or explicit domain interfaces.
- **No Unsafe Suppressions**: Never suppress type errors with `@ts-ignore`, `@ts-expect-error`, or unsafe type assertions (`as unknown as ...`) unless accompanied by an explicit, documented technical justification.
- **Explicit Domain Types**: Define clear, explicit TypeScript interfaces and types for every data model and API payload.
- **Data Validation**: Validate all external or untrusted data boundaries (e.g., network payloads, deep link parameters) using formal schemas (e.g., Zod) before consumption.

---

## 3. Security

- **Never Trust the Client**: The mobile client is considered untrusted. Never perform security-critical checks or pricing/privilege verification solely on the device.
- **Protect Secrets**: Never expose `service_role` keys, LiveKit API/secret keys, or internal webhook secrets in client bundles or `.env` defaults.
- **Row Level Security (RLS)**: PostgreSQL Row Level Security is mandatory for every table exposed via Supabase. Policies must strictly scope data read and write permissions.
- **Edge Functions for Privileged Tasks**: Privileged operations (e.g., LiveKit room token minting, match authorization, user blocking/reporting side effects) must run inside secure server-side environments (Supabase Edge Functions).
- **Server-Side Authorization**: Every API call and Edge Function must cryptographically verify the caller's JWT and verify ownership before modifying resources.
- **Idempotent Webhooks**: All external webhooks must verify cryptographic signatures and enforce idempotency to prevent double-processing.
- **Git Security**: Never commit `.env` files, production credentials, or API secrets to version control.

---

## 4. Product Quality

- **Complete Screen States**: Every screen and component must explicitly implement UI states for **Loading**, **Error**, **Empty**, and **Disabled/Interactive** interactions where applicable.
- **Accessibility & Touch Targets**: Interactive elements must include descriptive `accessibilityLabel` attributes and meet standard minimum touch target dimensions (at least 44x44 pt).
- **No Fake Functionality**: Never build mock production flows or simulated UI buttons that lead to dead ends.
- **No Placeholder Flows**: Every user-facing feature must execute its real business logic end-to-end.
- **No Hidden TODOs**: Do not leave unhandled corner cases or hidden `// TODO` comments in production feature code.
- **Preserve Requested Features**: Do not remove, disable, or simplify requested product features without explicit user approval.

---

## 5. Database

- **Migrations Only**: All database schema modifications must be executed exclusively through committed SQL migration files. Never modify production or shared schemas manually.
- **Structural Integrity**: Always include appropriate foreign key constraints, `CHECK` constraints, `UNIQUE` constraints, and performance indexes on queried columns.
- **Server Ownership**: Client input must never directly control ownership identifiers, verification flags, or role assignments in database rows.

---

## 6. Development Workflow

- **Inspect Before Changing**: Always inspect existing files, dependencies, and configurations before proposing or writing modifications.
- **One Approved Step at a Time**: Implement exactly one approved implementation step at a time. Do not jump ahead into subsequent phases.
- **Verification Suite**: Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm exec expo-doctor` after every step to ensure zero regressions.
- **Transparent Reporting**: Clearly report all files created, modified, or deleted along with exact, unedited verification output.
- **Honest Testing Claims**: Never claim that physical device testing or native binary execution occurred unless you or the user actually performed it.
- **Git Discipline**: Never run `git commit` or `git push` unless explicitly instructed by the user.

---

## 7. Scope Discipline

- **Strict MVP Boundaries**: Do not add, suggest, or scaffold features outside those defined in [docs/MVP_SCOPE.md](file:///Users/mahesh/project/docs/MVP_SCOPE.md).
- **Phase Gating**: Do not advance to the next implementation phase until the current step is reviewed, audited, and approved by the user.
