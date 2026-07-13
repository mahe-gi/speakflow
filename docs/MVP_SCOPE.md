# SpeakFlow - Locked MVP Scope

This document defines the strict, locked scope for the initial MVP release of **SpeakFlow**. Any deviation, feature addition, or architectural expansion outside this document requires explicit review and approval.

---

## 1. Product Hypothesis

> **Can an English learner create a profile, find a genuine compatible partner in real-time, complete a private one-to-one English voice practice session, and return to practice again?**

---

## 2. Initial Target Audience

- **Scale**: 20–100 closed beta testers.
- **Platform**: Android-first (tested via physical Android devices and EAS development builds).
- **Demographic**: Serious English learners in India seeking daily spoken practice with real peers.

---

## 3. In-Scope MVP Features

1. **Authentication**: Secure registration and login via Supabase Auth (email/password or Google Sign-In where configured).
2. **Profile Onboarding**: Capturing learner proficiency level, practice goals, topics of interest, and native language.
3. **Availability Toggling**: Users can mark themselves online and available for real-time practice.
4. **One-to-One Matching**: Finding a compatible, available partner based on speaking goals and proficiency.
5. **Accept / Decline Invitations**: Bi-directional mutual consent before entering a live voice call.
6. **Private Voice Sessions**: Real-time, low-latency audio practice powered by LiveKit (`@livekit/react-native`).
7. **Session Feedback**: Post-call rating and feedback on connection quality and partner helpfulness.
8. **Practice Partners**: Ability to save and re-invite trusted partners for recurring practice.
9. **Block & Report**: User safety tools to immediately disconnect, block, and report abusive behavior.
10. **Push Notifications**: Expo Notifications (`@expo/vector-icons` / native push alerts) for incoming invitations and session alerts.
11. **Minimal Moderation**: Admin ability to review flags and suspend violating accounts.
12. **Basic Analytics & Monitoring**: Essential event tracking for core funnels and session reliability.

---

## 4. Implementation Phases

### Phase 1: Project Foundation (Completed / Frozen)

- React Native 0.86 + Expo SDK 57 + TypeScript strict configuration.
- Feature-first folder structure and base system check routes (`/index`, `/health`).
- Dependency cleanup and toolchain verification (`expo-doctor`, Prettier, ESLint).

### Phase 2: Database & Authentication Foundation

- Supabase project connection and environment setup.
- Initial PostgreSQL migrations and complete Row Level Security (RLS) policies.
- Client authentication state management and sign-up/sign-in flows.

### Phase 3: Profile Onboarding

- Multi-step onboarding flow to capture learner metadata.
- Database storage in `public.profiles` with RLS verification.

### Phase 4: Availability & Matching Engine

- Realtime presence tracking for online availability status.
- Matching queries and filtering logic for compatible speaking partners.

### Phase 5: Match Invitations

- Realtime invitation dispatch and bi-directional acceptance/rejection handshake.
- Timeout handling and cancellation states.

### Phase 6: LiveKit Voice Sessions

- Edge Function integration to mint secure, room-scoped LiveKit access tokens.
- Native audio call interface (`@livekit/react-native`) with mute/speaker controls and server-authoritative lifecycle tracking.

### Phase 7: Feedback & Practice Partners

- Post-call rating submission and partner bookmarking (`practice_partners` table).
- Re-invitation workflow for saved speaking partners.

### Phase 8: Trust, Safety & Moderation

- Instant user blocking and reporting (`blocked_users`, `reported_users` tables).
- Server-side filtering to prevent matched interactions between blocked peers.

### Phase 9: Notifications, Analytics & Monitoring

- Android push notification registration and token storage.
- Core telemetry tracking for onboarding completion and session duration.

### Phase 10: Testing, Hardening & Closed Android Release

- End-to-end user flow verification on physical Android hardware.
- Production EAS Android build (`.apk` / `.aab`) distribution to beta testers.

---

## 5. Explicitly Out of Scope (Non-Goals)

The following features are **strictly out of scope** for the MVP and must not be implemented:

- AI speaking tutors, bots, or automated conversational agents.
- Automated pronunciation scoring or speech recognition grading.
- Structured grammar lessons, quizzes, or flashcards.
- Video calling or screen sharing.
- Group voice rooms or multi-user conference calls.
- Public social feeds, forums, or global chat lobbies.
- Paid tutors, marketplace transactions, or instructor bookings.
- In-app payments, subscriptions, paywalls, or monetization tiers.
- Certificates of completion or formal language diplomas.
- Specialized test preparation courses (e.g., IELTS, TOEFL modules).
- Advanced algorithmic reputation scoring or Elo ranking systems.
- Redis caching layers or secondary background matchmaking workers.
- Complex multi-role web admin dashboards.
- Web browser client application for end users.
- iOS App Store release or iOS build optimization during initial beta.
- Production-scale Kubernetes or multi-region infrastructure deployment.

---

## 6. North Star Metric

> **Weekly Active Users (WAU) completing at least two meaningful voice practice sessions (defined as sessions lasting $\ge 3$ minutes).**

---

## 7. Scope Governance

Any addition, modification, or removal of features from this scope requires explicit review, documentation update, and written sign-off from the project owner prior to implementation.
