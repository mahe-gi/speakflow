# SpeakFlow - Architecture Foundation

## Why React Native + Expo?

SpeakFlow targets Android first but must scale to iOS with a unified codebase. React Native provides the best cross-platform velocity. We chose Expo (SDK 57) because it abstracts away complex native build pipelines, enabling a lean startup team to ship faster. EAS (Expo Application Services) allows us to build native binaries in the cloud without requiring a heavy local Android Studio setup.

## Why Expo Router?

File-based routing (Expo Router) is the modern standard for Expo applications. It automatically handles deep linking—which is critical for push notifications (e.g., match requests) and external sharing.

## Folder Responsibilities

The `app/` directory exclusively handles routing. **Route files must remain thin.** They should only import and render screens from `src/`.

The `src/` directory uses a **feature-first** architecture:

- `src/features/`: Contains isolated, domain-specific modules (e.g., `auth`, `matching`, `voice`). Each feature has its own `components`, `screens`, `hooks`, and `services`.
- `src/ui/`: Dumb, reusable design system components (Buttons, Inputs, Cards).
- `src/config/`: Environment and runtime configuration.
- `src/constants/`: App-wide constants and theme tokens.

## What is Intentionally Omitted (Step 1)

This foundation intentionally excludes:

- Supabase, LiveKit, or any backend integration.
- UI frameworks like NativeWind or Tamagui (we use standard StyleSheet for simplicity).
- Global state managers like Zustand (React Context and TanStack Query will handle state later).
- A heavy design system.

## Provisional Identifiers

**Note:** The Android package identifier `com.speakflow.app` and slug `speakflow` are provisional and may be updated before production release.

## Related Documentation

- [README.md](file:///Users/mahesh/project/README.md)
- [Development Setup Guide](file:///Users/mahesh/project/docs/DEVELOPMENT_SETUP.md)
- [Project Rules & Engineering Contract](file:///Users/mahesh/project/docs/PROJECT_RULES.md)
- [Locked MVP Scope](file:///Users/mahesh/project/docs/MVP_SCOPE.md)
