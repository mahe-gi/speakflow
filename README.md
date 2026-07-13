# SpeakFlow

SpeakFlow is an Android-first mobile application designed to help genuine English learners build a daily speaking habit by connecting them with real human speaking partners for private, one-to-one voice practice sessions in under 60 seconds.

---

## Current Status: Foundation Phase (Step 1)

This repository currently contains the **Phase 1 Project Foundation**. The foundational structure, routing, strict TypeScript compiler settings, linting, formatting check tools, and core system health screens have been established and verified. No backend services, database code, or product features are implemented in this phase.

---

## Current Platform

- **Initial Platform**: Android (Native-first using React Native + Expo, tested via physical Android devices and EAS development builds).
- **Future Platform**: iOS (Unified cross-platform codebase to be targeted post-MVP).

---

## Locked Core Technology Stack

- **Framework**: React Native `0.86.0` + Expo SDK `57.0.0`
- **Language**: TypeScript `^6.0.3` (Strict Mode)
- **Routing**: Expo Router `~57.0.4` (File-based routing)
- **Package Manager**: pnpm `v11+`
- **Build & Distribution**: Expo EAS (Cloud compilation workflow)
- **Code Quality**: ESLint `8.57.0` (`eslint-config-expo`), Prettier `3.9.5`, and `expo-doctor` `1.20.0`

---

## Prerequisites

- **Node.js**: LTS version (v20+ recommended)
- **pnpm**: Fast, disk space efficient package manager (`corepack enable` or `npm i -g pnpm`)
- **Git**: Version control system
- **Expo Account**: Required for triggering cloud development builds via EAS
- **Physical Android Device**: Recommended for testing native audio and push notifications
- _Note: Android Studio is optional when using Expo EAS cloud builds._

---

## Installation

1. Clone the repository and navigate into the project root:
   ```bash
   git clone <repository-url>
   cd project
   ```
2. Install exact dependencies using pnpm:
   ```bash
   pnpm install
   ```

---

## Environment Setup

> [!WARNING]
> **SECURITY WARNING**: Never commit `.env` files, API keys, service-role tokens, or private secrets to Git. Always treat environment variables as untrusted client data when exposed inside mobile app bundles (`EXPO_PUBLIC_*`).

1. Copy the example environment template to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Configure local development defaults (`EXPO_PUBLIC_APP_ENV=development`).

---

## Development Commands

Start the Metro bundler:

```bash
pnpm start
```

Start specifically targeting Android:

```bash
pnpm android
```

---

## Verification Commands

Before submitting any pull request or advancing between implementation steps, run the verification suite locally:

```bash
pnpm typecheck        # Validate strict TypeScript compilation across all files
pnpm lint             # Run ESLint validation using the supported Expo ruleset
pnpm format:check     # Verify code formatting consistency with Prettier
pnpm exec expo-doctor # Run the 20-point diagnostic check on dependencies and config
```

To auto-format modified source code and documentation:

```bash
pnpm format
```

---

## EAS Development-Build Commands

Because SpeakFlow will incorporate custom native modules (e.g., LiveKit WebRTC audio, Supabase native auth), physical device testing relies on custom EAS Development Builds (`.apk`) rather than standard Expo Go.

To compile and install a custom development build for Android:

1. Ensure the EAS CLI is authenticated (`npx eas login`).
2. Trigger the cloud compilation workflow:
   ```bash
   npx eas build --platform android --profile development
   ```
3. Download and install the generated `.apk` on your physical Android device.
4. Run `pnpm start` and scan the terminal QR code from your installed development build.

---

## Project Structure Summary

SpeakFlow follows a strict **feature-first** organization inside `src/`, while keeping the routing layer (`app/`) minimal and thin:

```text
.
├── app/                  # Thin Expo Router entry points (/index, /health)
├── assets/               # Local app icons, adaptive foregrounds, and splash images
├── docs/                 # Engineering standards, architecture, and scope documentation
├── src/
│   ├── config/           # Typed environment and runtime variables
│   ├── constants/        # Application-wide constants and design system theme tokens
│   ├── features/         # Feature domains (e.g., foundation, auth, matching, voice)
│   │   └── foundation/   # Base system check and landing screens
│   ├── hooks/            # Shared custom React hooks
│   ├── services/         # Shared API clients and network helpers
│   ├── types/            # Shared domain TypeScript interfaces
│   ├── ui/               # Reusable dumb UI primitives (Buttons, Cards, Badges)
│   └── utils/            # Helper functions and utilities
├── app.json              # Expo SDK, Android package, and plugin configurations
└── package.json          # Project scripts and dependency definitions
```

---

## Documentation Links

For detailed engineering standards, architectural decisions, and product scope guidelines, review the core project documentation:

- [Development Setup Guide](file:///Users/mahesh/project/docs/DEVELOPMENT_SETUP.md): Detailed local setup instructions and workflow tips.
- [Architecture Foundation](file:///Users/mahesh/project/docs/ARCHITECTURE_FOUNDATION.md): Rationale behind React Native, Expo Router, and feature-first structuring.
- [Project Rules & Engineering Contract](file:///Users/mahesh/project/docs/PROJECT_RULES.md): Binding engineering rules covering security, TypeScript strictness, and quality standards.
- [Locked MVP Scope](file:///Users/mahesh/project/docs/MVP_SCOPE.md): The official 10-phase implementation roadmap and strict boundaries for what is in and out of scope.

---

## Provisional Identifiers Note

> [!NOTE]
> The configured Android package identifier `com.speakflow.app` and app slug `speakflow` in `app.json` and `src/constants/app.ts` are provisional placeholders for development and may be updated prior to production release.

---

## What Is Not Implemented Yet

Because the project is currently in the **Phase 1 Foundation** stage, the following systems and features are explicitly **not implemented yet**:

- Supabase database connection, authentication (`auth.users`), and public profile tables.
- Row Level Security (RLS) policies and database migrations.
- Realtime online availability tracking and matching queries.
- LiveKit voice session integration (`@livekit/react-native`) and Edge Token minting.
- Push notifications registration (`expo-notifications`).
- Partner feedback submission, blocking, reporting, and moderation workflows.
