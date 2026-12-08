# AURIONYX Inter-App Contract
Version: 1.0-draft
Status: Architecture baseline; not yet an end-to-end tested integration.

This document defines the shared Android integration rules for the AURIONYX apps. Each app remains independently installable. Integration is opt-in and must not silently move private user data between apps.

## 1. App identities

| App | Android application ID | Responsibility |
|---|---|---|
| LAPlayer | `com.aurionyx.laplayer` | Music and media playback |
| LDock | `com.aurionyx.ldock` | Dashboard and cross-app controls |
| LAFiles | `com.aurionyx.lafiles` | Files and documents |
| Meditation ∞ | `com.aurionyx.meditation` | Launcher / environment |

The application ID is the installed package identity. Kotlin/Java source namespaces may differ and must not be guessed from the application ID. For example, the currently declared LAPlayer media service class is `com.example.service.PlaybackService`.

## 2. Integration principles

1. **Standalone first.** Every app must remain useful if the other apps are absent.
2. **Explicit actions.** Launch or control another app only in response to a user action or a clearly enabled setting.
3. **Least privilege.** Request only the package visibility, URI grants, and permissions needed for a feature.
4. **No raw file paths.** Share files using Android content URIs with temporary read/write grants.
5. **Versioned contracts.** Keep action names, extra keys, and payload meanings stable; add optional fields rather than changing existing meanings.
6. **Graceful fallback.** Check whether a target app/service is installed and handle unavailable or incompatible integrations without crashing.
7. **No hidden synchronization.** Profile, settings, and cloud sync must be separately designed with clear user controls and consent.

## 3. Existing media bridge (LDock ↔ LAPlayer)

The current LDock bridge already defines these identifiers:

- LAPlayer package: `com.aurionyx.laplayer`
- LAPlayer service component: `com.example.service.PlaybackService`
- LDock source ID: `com.aurionyx.ldock`
- Bridge broadcast action: `com.aurionyx.ecosystem.BRIDGE_SIGNAL`
- LAPlayer actions: `com.aurionyx.laplayer.ACTION_PLAY_AT`, `com.aurionyx.laplayer.ACTION_TRANSPORT_COMMAND`, `com.aurionyx.laplayer.ACTION_STATE_CHANGED`

Existing extra keys include `source`, `signal`, `document_title`, `extra_track_uri`, `extra_track_title`, `extra_position_ms`, `extra_duration_ms`, `extra_artist`, `extra_is_playing`, and `extra_command`.

Existing signal values include `PAUSE`, `RESUME`, and `STATE_SYNC`. Existing transport command values include `play_pause`, `pause`, `play`, `next`, `previous`, and `seek`.

These names are recorded for compatibility; they are not a guarantee that the bridge has passed runtime or device testing. In particular, the MediaBrowserCompat-to-Media3 session connection needs end-to-end validation.

### Required validation before calling the bridge stable

- Confirm the service can be discovered and connected on supported Android versions.
- Verify playback state and metadata updates in both directions.
- Verify all transport commands and seek behavior.
- Verify reconnect behavior after either app is stopped or restarted.
- Verify that duplicate or self-originated broadcasts cannot cause loops.
- Verify behavior when LAPlayer is not installed or is an older version.

## 4. Security hardening requirements

The current LDock manifest declares an exported bridge receiver, and the LAPlayer media service is exported. Before expanding the bridge to other apps or treating broadcasts as trusted:

- Protect app-to-app broadcast receivers with an appropriate signature-level permission where feasible, and declare/use that permission consistently.
- Validate the sender/source and every extra; never treat a plain `source` string as authentication.
- Prefer explicit intents and explicit component names for commands.
- Keep exported components limited to the minimum required surface.
- Do not expose private file paths, credentials, tokens, or personal profile data in intents or logs.
- Test behavior with unrelated apps attempting to send malformed or unexpected intents.

Do not rely on package name, action string, or a self-reported source ID alone as proof of sender identity.

## 5. File sharing (LAFiles ↔ other apps)

The intended sharing model is Android's Storage Access Framework and/or a non-exported FileProvider that issues temporary URI grants:

- Share a `content://` URI, not an absolute filesystem path.
- Use `Intent.FLAG_GRANT_READ_URI_PERMISSION`; grant write access only when the user explicitly requests editing.
- Set an accurate MIME type.
- Keep URI access scoped to the receiving activity/task and revoke grants when appropriate.
- Receiving apps must handle missing, expired, or unreadable URIs safely.

The exact LAFiles provider authority and supported share actions must be confirmed from its manifest before implementation.

## 6. App launching and navigation

For app-to-app navigation, prefer explicit package/component targeting when the destination is known. For user-facing file or media handoff, use standard Android intents and content URIs. A future `aurionyx://` deep-link scheme may be introduced only after each app has a documented route table, input validation, and collision checks. It is not part of the active contract yet.

## 7. Shared profile and settings (future phase)

A common Aurionyx Core may later define shared, non-sensitive preferences and account/sync interfaces. Do not create a shared database or silently copy app-private preferences as part of this first integration phase.

Any cloud-backed profile must define:
- what data is stored and why;
- whether sign-in is optional;
- export and deletion behavior;
- conflict resolution and offline behavior;
- explicit user consent and per-feature controls.

## 8. Compatibility and versioning

- Contract version uses `MAJOR.MINOR`.
- A breaking change increments MAJOR.
- Additive optional fields or actions increment MINOR.
- Unknown optional fields must be ignored.
- Unknown actions must be rejected safely.
- Apps should expose or log their contract version during development diagnostics.

## 9. Rollout order

1. Stabilize and test the existing LDock ↔ LAPlayer media bridge.
2. Inspect LAFiles provider/share implementation, then add explicit file handoff.
3. Add Meditation ∞ app discovery/launch integration without requiring other apps.
4. Design Aurionyx Core profile/settings only after the app-to-app contracts are stable.

## 10. Current status

This is an architecture baseline, not a declaration of completed integration. The existing LDock ↔ LAPlayer bridge is a prototype requiring security review and device testing. LAFiles sharing, Meditation ∞ integration, and shared profile/sync are planned phases.

## 11. Verified entry points in the current manifests

These are observations from the current `main` manifests, not promises of a complete integration:

- **LAFiles** declares a FileProvider with authority pattern `${applicationId}.fileprovider`, with URI grants enabled and provider export disabled. Its main activity also declares a `lafiles://` VIEW route. A standard Android SEND/ SEND_MULTIPLE receiving flow is not declared in the inspected manifest yet; implement and test it before advertising share-to-LAFiles support.
- **Meditation ∞** declares launcher-app visibility through a launcher intent query and exposes a HOME activity (`LauncherActivity`) for Android's default-home selection. This gives it a natural future role as an ecosystem launcher, but does not itself provide app-to-app control APIs.
- **LDock** currently declares package visibility for LAPlayer and an exported broadcast receiver for the bridge action. That receiver currently checks action names and forwards the intent; it does not authenticate the sender. Treat it as prototype-only until the security hardening in section 4 is implemented.

## 12. Static audit finding: LAPlayer fallback handoff is incomplete

A source inspection found a concrete gap that must be fixed before the LDock ↔ LAPlayer bridge can be considered functional:

- LDock's `playTrackAt` fallback sends `com.aurionyx.laplayer.ACTION_PLAY_AT` to LAPlayer and may attempt to start an activity with that action.
- The inspected LAPlayer manifest does not declare an intent filter for `ACTION_PLAY_AT`.
- LAPlayer's current `MainActivity.handleIncomingIntent` handles `ACTION_VIEW` and `ACTION_SEND` with a non-null data URI, but does not handle `ACTION_PLAY_AT`.
- The inspected LAPlayer manifest also does not declare a broadcast receiver for LDock's custom transport-command fallback actions.

Therefore, when a MediaController session connection is unavailable, these fallback paths are not currently established. The next implementation should use a deliberate, explicit activity handoff based on a supported `content://` URI (or add a narrowly scoped, validated receiver), pass position metadata safely, and test both the session and fallback paths. Do not report cross-app playback as working until that test passes.

## 13. First fallback handoff implementation (committed, awaiting CI/device validation)

The first targeted fix is now committed:

- LAPlayer's `MainActivity` handles `com.aurionyx.laplayer.ACTION_PLAY_AT`.
- The LAPlayer manifest registers that action on its exported main activity.
- The receiver accepts only a readable `content://` URI, checks that it can open the URI, creates a transient track, and opens the player.
- LDock now sends the URI as intent data and includes `FLAG_GRANT_READ_URI_PERMISSION`.
- LDock no longer sends an unsupported `ACTION_PLAY_AT` broadcast and reports an error if the activity handoff cannot be launched.

Commits:
- LAPlayer feature branch `design/windows-hmos7-redesign`: `8e80a11992f937cae9234ecb3235bc2602c39e89` (activity handler)
- LAPlayer feature branch `design/windows-hmos7-redesign`: `20478cff4350a31e9f89173a770180ffd701deab` (manifest route)
- LDock `main`: `3da203a46c749dca02ed6ddb615b84874d029bbf` (URI grant and honest fallback result)

At the time of this update, LAPlayer Android and Windows CI runs are queued/in progress. No device-level test has been performed. This change only closes the track handoff fallback; transport-command broadcast fallback (play/pause/next/previous/seek) remains a separate task and must not be described as complete.

## 14. Transport-command fallback implementation (committed, awaiting validation)

The next fallback layer is now implemented:

- LAPlayer's playback service accepts explicit service actions for play, pause, next, previous, and seek.
- Seek position is passed as a non-negative millisecond value and safely read from the incoming service intent.
- LDock uses its connected media session when available; if that connection is unavailable, it targets LAPlayer's exported playback service directly with the matching action.
- Reader auto-silence uses the same pause/play fallback instead of relying only on a broadcast that LAPlayer does not consume.
- The fallback no longer depends on the unimplemented `ACTION_TRANSPORT_COMMAND` broadcast receiver.

Commits:
- LAPlayer feature branch `design/windows-hmos7-redesign`: `f2569a6468ed824ae04f1728d967501ed437726f` (service transport actions)
- LAPlayer feature branch `design/windows-hmos7-redesign`: `d6054a151c2c5bd16ea34d7768a58f4504128504` (nullable-safe seek extra handling)
- LDock `main`: `82379bb77da7d4e92901e49e260b8c230a85ef99` (service-action fallback)

This is source-level implementation only. CI and device-level behavior still need confirmation. The service is already exported as a MediaSessionService so external media controllers can connect; custom action fallback is intentionally explicit and package-targeted. Do not treat this as proof of end-to-end interoperability until both apps are installed together and tested on Android.

## 15. LAFiles → LAPlayer audio sharing entry point

A first inbound share path has been added to LAPlayer:

- LAPlayer now declares an Android `ACTION_SEND` target for `audio/*`.
- When LAFiles shares one audio file through its existing FileProvider-based chooser, LAPlayer can appear as a compatible destination.
- LAPlayer reads the URI from `Intent.EXTRA_STREAM` (rather than assuming it is in `Intent.data`) and opens the shared audio as a transient track.
- The handler does not request persistable URI access for `ACTION_SEND`; it relies on the temporary read grant provided by the sharing app.
- Existing generic sharing remains available to other apps. No LAFiles files are copied or moved by this handoff.

Commits in LAPlayer feature branch `design/windows-hmos7-redesign`:
- `5dd59a71d666c52e51e8577116277c2b8c457dc9` — read audio from Android share intent
- `46025ed9775577fa601811163734d988c4b300ba` — register `audio/*` share target

Scope: single audio-file sharing is implemented at source level. Multi-file audio sharing, reverse handoff, and on-device chooser/playback verification remain future work. This branch is not merged into LAPlayer `main`.

## LAFiles → LAPlayer: multi-audio share

- LAFiles uses Android Sharesheet with `ACTION_SEND_MULTIPLE` for selected files and advertises `audio/*` when every selected file is audio.
- LAPlayer declares an `ACTION_SEND_MULTIPLE` / `audio/*` activity filter and reads the granted `EXTRA_STREAM` content URIs.
- LAPlayer validates each URI as a readable `content://` resource and accepts only audio MIME types before creating a temporary playback queue. It starts with the first accepted track; it does not copy or move source files.
- This is source-level integration. Runtime validation across Android versions and installed app builds remains required.

## Meditation ∞ launcher integration audit

- Meditation ∞ uses application ID `com.aurionyx.meditation` and exposes a standard Android HOME activity.
- The launcher drawer discovers installed Android launcher activities through `ACTION_MAIN` + `CATEGORY_LAUNCHER`, and launches them through explicit component intents with package-launch fallback.
- The current catalog already separates host-installed apps, built-in Meditation features, and guest-runtime entries. Guest entries must only be surfaced when a real guest runtime reports them; the current Android-only roadmap does not imply a working guest OS.
- First-party LAPlayer, LDock, and LAFiles can therefore appear in the normal installed-app drawer when installed. This is app discovery and launch integration, not yet shared profiles/settings or a common background service.
- No additional manifest or launcher change was necessary in this audit; the existing generic Android launcher discovery is the safer integration point than hardcoding first-party package names.

## 17. Shared Core feasibility audit (source-level)

A repository-level Gradle audit was performed across the four Android projects. It establishes the following starting point:

- **LAPlayer already has a module named `:shared`.** It is a Kotlin Multiplatform + Compose library with Android and desktop targets. Its current dependency graph includes Compose UI, resources, and coroutines; it is consumed by LAPlayer's Android app. It is an LAPlayer-internal module, not yet a neutral Aurionyx SDK.
- **LDock, LAFiles, and Meditation ∞ are currently single-app Gradle builds** with only `:app` included in their settings. They do not currently consume a common local Gradle module.
- **The Android application IDs are already distinct**, while all four inspected app Gradle files declare the Kotlin namespace `com.example`. This is not a blocker for app identity, but it means a future shared library must use its own stable namespace and must not infer app identity from source package names.
- **The dependency baselines differ.** LAPlayer's app uses its own version catalog and has a different module graph from the three single-app projects. Adding a shared library by a local `includeBuild` or relative project path would couple separate repositories and is not a practical distribution strategy.

### Recommended low-cost design

Do not move LAPlayer's existing `:shared` module into the other projects. Keep it app-local.

Create a separate, neutral **Aurionyx Core Android library** in its own public repository when the contract is ready. Start with a very small, dependency-light API surface:

1. Contract constants and typed intent builders/parsers for documented app-to-app actions.
2. Shared design tokens and a small set of platform-neutral preference models only where all apps genuinely need them.
3. Capability/version checks and safe no-op fallbacks when another Aurionyx app is absent.
4. Unit tests for contract parsing, invalid payloads, and version compatibility.

For distribution, evaluate a free public Git tag/JitPack-based dependency first, with a pinned version and reproducible CI. Keep a manual vendored fallback until each app can build reliably from the published artifact. Avoid introducing a paid service or mandatory cloud account.

### Important boundary: library code is not shared app data

An Android library packaged into multiple apps runs inside each app's separate sandbox. It does **not** automatically create a shared database, shared DataStore, global login, or cross-app live settings. Do not promise those behaviors from the Core SDK alone.

For the first phase, each app should own its local settings and use the Core only for common models, defaults, and explicit handoff contracts. If users later need a truly shared local profile, evaluate a separately secured ContentProvider/broker with narrow read/write APIs and explicit consent. If they need cross-device sync, design an optional backend only after data scope, export, deletion, offline behavior, and cost are clear.

### Audit limits and next gate

This was a Gradle configuration/source audit, not a full build or runtime test of all four apps. Before creating the SDK, define the first two or three exact APIs that at least two apps need, then prototype the library in a dedicated repository and prove that a clean app can consume a pinned version. Do not add Firebase or a login requirement as part of this foundation.
