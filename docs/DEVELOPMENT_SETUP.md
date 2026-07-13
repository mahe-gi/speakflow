# SpeakFlow - Development Setup

This document provides the foundational steps to set up and run the SpeakFlow mobile application locally using Expo.

## Prerequisites

- **Node.js**: LTS version (v20+ recommended)
- **pnpm**: Fast, disk space efficient package manager
- **Git**: Version control
- **Expo Account**: Required for cloud builds via EAS
- **Physical Android Device**: Recommended for testing real-time voice and push notifications (Expo Go has limitations with native modules).
- _Note: Android Studio is optional for this cloud-build workflow. We rely on EAS to compile the native binaries._

## Installation

1. Clone the repository and navigate to the project directory.
2. Install dependencies using pnpm:
   ```bash
   pnpm install
   ```

## Local Development

Start the Metro bundler:

```bash
pnpm start
```

### Environment Configuration

We use typed environment variables (see `src/config/env.ts`).

1. Copy `.env.example` to `.env`.
2. Do **not** commit `.env` or any real secrets to the repository.

### Verification Commands

Before committing, always ensure the foundation is solid:

```bash
pnpm typecheck   # Validates strict TypeScript compilation
pnpm lint        # Runs ESLint
pnpm format:check # Verifies Prettier formatting
```

## Why EAS Development Builds?

While Expo Go is excellent for quick prototyping, SpeakFlow relies on LiveKit (WebRTC) and native Google Sign-In in future phases. These require custom native code that Expo Go does not include.

To test on your device:

1. Log in to EAS: `npx eas login`
2. Initialize project (if not done): `npx eas init`
3. Trigger a development build for Android:
   ```bash
   npx eas build --platform android --profile development
   ```
4. Install the resulting APK on your physical device.
5. Run `pnpm start` and scan the QR code using the development build app.

## Project Documentation

- [README.md](file:///Users/mahesh/project/README.md)
- [Architecture Foundation](file:///Users/mahesh/project/docs/ARCHITECTURE_FOUNDATION.md)
- [Project Rules & Engineering Contract](file:///Users/mahesh/project/docs/PROJECT_RULES.md)
- [Locked MVP Scope](file:///Users/mahesh/project/docs/MVP_SCOPE.md)
