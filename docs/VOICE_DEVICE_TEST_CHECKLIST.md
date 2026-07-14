# Real Two-Device Voice Session Test Checklist

**Date:** [YYYY-MM-DD]  
**Tester:** [Name/Role]

### Environment

- **Development APK Build ID:** [e.g., EAS Build #123]
- **Supabase Environment:** [Local / Remote Staging]
- **LiveKit Environment:** [Local / LiveKit Cloud]
- **Device A (Make/Model/OS):** [e.g., Google Pixel 7 - Android 14]
- **Device B (Make/Model/OS):** [e.g., Samsung Galaxy S21 - Android 13]

---

### Test Sequence

| #   | Test Step                                        | Expected Result                                              | Status              | Notes |
| --- | ------------------------------------------------ | ------------------------------------------------------------ | ------------------- | ----- |
| 1   | Install the same development APK on both devices | Installation succeeds without errors.                        | [ ] PASS / [ ] FAIL |       |
| 2   | Launch both apps                                 | Splash screen dismisses, no immediate crashes.               | [ ] PASS / [ ] FAIL |       |
| 3   | Sign in as separate users (User A & User B)      | Both authenticate and land on respective dashboards.         | [ ] PASS / [ ] FAIL |       |
| 4   | Complete onboarding (if not done)                | Both users finalize their English level / Goals.             | [ ] PASS / [ ] FAIL |       |
| 5   | Set both available                               | Toggle switches to "Available" on both devices.              | [ ] PASS / [ ] FAIL |       |
| 6   | User A finds User B                              | User A taps "Find a Partner".                                | [ ] PASS / [ ] FAIL |       |
| 7   | User B receives request without refresh          | Incoming match request modal appears for User B.             | [ ] PASS / [ ] FAIL |       |
| 8   | User B accepts                                   | User B taps "Accept".                                        | [ ] PASS / [ ] FAIL |       |
| 9   | Both see waiting state                           | Both screens transition to "Voice Room Ready" waiting state. | [ ] PASS / [ ] FAIL |       |
| 10  | Both tap Join Voice Session                      | Users explicitly press "Join Voice Session".                 | [ ] PASS / [ ] FAIL |       |
| 11  | Microphone permission appears only now           | System OS microphone prompt appears on both.                 | [ ] PASS / [ ] FAIL |       |
| 12  | Both grant permission                            | Permission granted without crashing.                         | [ ] PASS / [ ] FAIL |       |
| 13  | Both connect to the same room                    | "LIVE AUDIO ACTIVE" indicates connection success.            | [ ] PASS / [ ] FAIL |       |
| 14  | Device A hears Device B                          | Audio from B plays clearly on A's device.                    | [ ] PASS / [ ] FAIL |       |
| 15  | Device B hears Device A                          | Audio from A plays clearly on B's device.                    | [ ] PASS / [ ] FAIL |       |
| 16  | Mute A and verify B cannot hear A                | Tapping mute on A correctly halts audio transmission to B.   | [ ] PASS / [ ] FAIL |       |
| 17  | Unmute A and verify B hears A                    | Tapping unmute on A restores audio transmission to B.        | [ ] PASS / [ ] FAIL |       |
| 18  | Mute B and verify A cannot hear B                | Tapping mute on B correctly halts audio transmission to A.   | [ ] PASS / [ ] FAIL |       |
| 19  | Background Device A for 10 seconds               | Press home screen button on Device A.                        | [ ] PASS / [ ] FAIL |       |
| 20  | Foreground Device A                              | Return to app on Device A.                                   | [ ] PASS / [ ] FAIL |       |
| 21  | Verify connection/reconnection status            | Audio resumes; UI accurately displays connected state.       | [ ] PASS / [ ] FAIL |       |
| 22  | Leave from Device A                              | Device A taps "End Call / Leave Room".                       | [ ] PASS / [ ] FAIL |       |
| 23  | Verify Device B sees partner disconnected        | Device B UI updates to reflect partner disconnection.        | [ ] PASS / [ ] FAIL |       |
| 24  | End/finalize room                                | Device B also leaves the room.                               | [ ] PASS / [ ] FAIL |       |
| 25  | Verify session database status                   | Database `sessions` table status transitions to `completed`. | [ ] PASS / [ ] FAIL |       |
| 26  | Verify actual_duration_seconds                   | Duration populated correctly via Webhook intervals.          | [ ] PASS / [ ] FAIL |       |
| 27  | Verify duration excludes waiting-alone time      | Only mutual overlap time is included in duration.            | [ ] PASS / [ ] FAIL |       |
| 28  | Verify both profiles become unavailable          | `availability_status` resets to `unavailable`.               | [ ] PASS / [ ] FAIL |       |
| 29  | Verify no duplicate session or interval records  | Only one unique session and respective intervals created.    | [ ] PASS / [ ] FAIL |       |
| 30  | Verify no app crash or frozen controls           | App remains stable and allows starting a new session.        | [ ] PASS / [ ] FAIL |       |

---

### Sign-off

By signing below, I certify that all test items marked PASS have been successfully validated using physical hardware traversing live WebRTC audio streams.

**Signature:** __________________________  
**Date:** ______________________________
