# Aurionyx Core — v0 Foundation Plan

Status: proposal for implementation; no SDK artifact has been published.
Target: Android-first, local-first, zero mandatory cloud services.

## Goal

Provide a small shared Android library that makes the existing AURIONYX app integrations consistent without coupling their repositories or moving private data between app sandboxes.

Core is a reusable contract and helper library. It is not a background service, shared database, account system, cloud sync engine, or launcher.

## Apps in scope

| App | Application ID | Initial Core role |
|---|---|---|
| LAPlayer | `com.aurionyx.laplayer` | Receive explicit media handoff; expose playback capability |
| LDock | `com.aurionyx.ldock` | Discover LAPlayer and issue user-requested media commands |
| LAFiles | `com.aurionyx.lafiles` | Share selected files through temporary content URI grants |
| Meditation ∞ | `com.aurionyx.meditation` | Discover and launch installed Android apps |

## v0.1 scope

Only three small capabilities are in scope:

1. **Versioned contract constants** — canonical package IDs, action strings, extra keys, and contract version.
2. **Safe intent helpers** — builders/parsers for documented media handoff and transport actions. Helpers must validate action, URI scheme, MIME type, numeric bounds, and optional fields. They must never silently grant broader URI access.
3. **Capability discovery** — query whether an expected package/component can handle a documented action, with a safe unavailable result when the app is missing or incompatible.

No app should need to depend on another app's Kotlin namespace. Package IDs and component names are contract data, not inferred from source namespaces.

## Explicitly out of scope

- Shared account, login, or profile
- Shared database or cross-app DataStore
- Firebase or any mandatory backend
- Silent preference migration or synchronization
- Background polling or hidden broadcasts
- Cross-device sync
- UI framework, Compose components, or shared visual theme in v0.1
- Guest OS emulation

Each app continues to own its private settings and data. A library included in multiple APKs still runs inside separate Android sandboxes and does not create shared storage.

## Proposed module layout

```
aurionyx-core/
  core-contract/
    src/main/java/com/aurionyx/core/contract/
      AurionyxApps.kt
      AurionyxActions.kt
      AurionyxContractVersion.kt
      MediaHandoff.kt
      MediaTransportCommand.kt
      CapabilityResult.kt
    src/test/
  README.md
  LICENSE
  CHANGELOG.md
  .github/workflows/android-ci.yml
```

Keep v0.1 as a single Android/Kotlin library module to minimize dependency and publishing complexity. Do not bring Compose, Firebase, OkHttp, or a database into the core contract module.

## API shape (illustrative, not yet published)

- `AurionyxContractVersion.MAJOR` and `MINOR`
- `AurionyxApps.LA_PLAYER_PACKAGE`, `LDOCK_PACKAGE`, `LA_FILES_PACKAGE`, `MEDITATION_PACKAGE`
- `AurionyxActions.ACTION_PLAY_AT`
- `MediaHandoff.createIntent(context, contentUri, mimeType, title?, positionMs?)`
- `MediaHandoff.parse(intent, contentResolver): Result<ValidatedMediaHandoff>`
- `MediaTransportCommand.toExplicitServiceIntent(context, command)`
- `AurionyxCapabilities.canHandle(context, packageName, action, mimeType?)`

The implementation must use explicit package/component targeting for commands, validate incoming content URIs, and avoid treating a broadcast's `source` extra as sender authentication. Any exported receiver/service must be reviewed separately for permissions and sender validation.

## Distribution strategy

1. **Completed:** created the dedicated public repository `Aurionyx-Corp/Aurionyx-Core` on 2026-12-09. The initial v0.1 scaffold is being implemented there; publishing remains blocked on CI and consumer validation.
2. Add unit tests and a minimal Android CI build before publishing.
3. Publish a tagged, pinned version through a free Maven/JitPack-compatible route only after a clean consumer app can resolve and build it.
4. Keep a vendored/manual fallback until all four repositories consume the same pinned artifact successfully.
5. Do not change application IDs or merge unrelated feature branches as part of SDK adoption.

No paid service, credential, signing certificate, or Firebase configuration is required for this phase.

## Adoption order

1. Build and test the library independently.
2. Integrate into LDock and LAPlayer first, since they share the most concrete media contract.
3. Integrate URI-sharing helpers into LAFiles after FileProvider behavior is verified.
4. Keep Meditation ∞ on Android's standard launcher discovery until it has a concrete need for additional Core APIs.
5. Remove duplicate constants only after the consuming app builds and tests pass.

## Required tests

- Known and unknown contract versions
- Missing target app / missing component
- Invalid action and unknown transport command
- Non-content URI, unreadable URI, and unsupported MIME type
- Negative and excessively large seek positions
- Optional/missing metadata
- URI grant flags remain least-privilege
- Compatibility with the currently documented LAPlayer service and activity entry points

## Acceptance gates

The Core is not considered ready until:
- a clean Android library build succeeds;
- unit tests pass;
- at least one independent app consumes a pinned version from a clean CI environment;
- a second app consumes the same version without copying source files;
- the existing integration contract remains backward-compatible;
- runtime handoff tests pass on actual Android devices.

## Current limitations

The existing inter-app work is source-level and has not been fully validated on physical devices. The LAPlayer Windows/Android preview builds do not prove cross-app runtime interoperability. The LAPlayer feature branch `design/windows-hmos7-redesign` remains separate from `main`; its PR must not be merged without explicit project-owner approval.

## Source audit — 2026-12-09

A read-only source review was performed against the current LAPlayer feature branch and the `main` branches of LDock and LAFiles. This is a source audit, not a device/runtime test.

### Confirmed contract alignment

- LDock uses package ID `com.aurionyx.laplayer`, targets `com.aurionyx.laplayer.ACTION_PLAY_AT` explicitly, and includes a `content://` URI plus `FLAG_GRANT_READ_URI_PERMISSION` for first-track handoff.
- LAPlayer's feature-branch `MainActivity` rejects the ecosystem handoff unless the URI uses the `content` scheme and can be opened for reading.
- LAFiles creates URIs through its non-exported `FileProvider` and grants temporary read access for open/share actions. Its multi-share helper uses `audio/*` when every selected file is audio.
- LAPlayer declares the media playback service for Media3 and legacy MediaBrowser discovery. LDock includes the corresponding package visibility queries.

### Security and compatibility cautions

- LDock's `AurionyxBridgeSignalReceiver` is exported without a permission. Its `source` extra is caller-controlled and is not authentication. Treat received state broadcasts as untrusted display hints only; never authorize playback, file access, account changes, or other privileged actions from them.
- LAPlayer's playback service is exported to support media-session clients. Before treating it as a general command endpoint, audit its inherited `LiquidMediaService` implementation and verify which custom actions it accepts. Prefer documented MediaSession transport controls and explicit, validated activity handoff.
- LDock's fallback service commands use legacy `com.example.ACTION_*` action strings. Their actual handling must be verified in the LAPlayer service implementation before the fallback is relied on.
- Android package visibility and `MediaBrowserCompat` behavior can differ by OS version and target SDK; validate discovery and control on physical Android devices.
- LAFiles' `FileProvider` authority is `${applicationId}.fileprovider`; LAPlayer's authority is `${applicationId}.provider`. Core must not assume a shared provider authority or grant persistence.

### Next implementation gate

1. Inspect the complete `LiquidMediaService` command handling and reconcile the documented transport action names.
2. Decide whether LDock's exported state receiver can be made signature-permission protected, or replace the broadcast state channel with a less spoofable session-based signal. If broad compatibility is required, keep broadcasts explicitly non-authoritative.
3. Implement the v0.1 contract library and tests only after these names and trust boundaries are frozen.
4. Run cross-app tests on a real Android device before declaring the bridge stable.

### Playback service command audit — 2026-12-09

The inherited LAPlayer service implementation was inspected at `app/src/main/java/com/example/data/engine/LiquidMediaService.kt` on `design/windows-hmos7-redesign`.

- `PlaybackService` directly subclasses `LiquidMediaService`; the latter overrides `onStartCommand` and handles `com.example.ACTION_PLAY_PAUSE`, `ACTION_PLAY`, `ACTION_PAUSE`, `ACTION_SEEK`, `ACTION_PREVIOUS`, `ACTION_NEXT`, and `ACTION_STOP`.
- LDock's fallback command strings match those exact action values. Its seek extra key, `com.aurionyx.laplayer.extra.POSITION_MS`, also matches LAPlayer's `EXTRA_POSITION_MS` constant. The service clamps seek positions to non-negative values.
- The playback service is declared `android:exported="true"` and has no service-level permission in the inspected manifest. This is needed for external media-session discovery/control in the current architecture, but it also means explicit service start intents are not authenticated by caller identity. Treat custom start-command actions as an interoperability surface, not a privileged API. Do not route sensitive operations through it.
- The service's documented MediaSession controls remain the preferred LDock path. The direct service commands are a fallback only; runtime behavior and Android-version restrictions still require physical-device testing.

This closes the source-level action-name audit. It does not establish sender authentication or runtime compatibility. The next security decision is whether to retain the exported service for MediaBrowser compatibility while limiting custom commands, or move fallback control to validated MediaSession transport controls only.

### Inter-app trust-boundary decision — recommended, pending implementation

The manifest review confirms that LAPlayer's `PlaybackService` is exported and has no service-level permission, while its intent filters advertise Media3 and legacy MediaBrowser service discovery. This is a broad external entry point. The current LDock fallback starts that service directly with custom `com.example.ACTION_*` actions; any installed app able to address the component may attempt the same actions.

A signature-level permission is not a practical immediate fix for the current two-app setup unless both apps are signed with the same signing identity. No shared release signing identity is currently established, and the project must not assume one.

**Recommended v0.1 policy:**

1. Keep the exported media service only as required for Android MediaBrowser/MediaSession interoperability; do not treat exported status as authentication.
2. Make MediaSession transport controls the sole cross-app playback-control path (play, pause, next, previous, seek). Remove LDock's direct service-start fallback to custom action strings once MediaSession behavior is verified on devices.
3. If LDock cannot connect to the session, fail safely: retry/reconnect or offer to open LAPlayer. Do not silently claim that playback was paused/resumed, and do not use an unauthenticated service command as a fallback.
4. Keep the `ACTION_PLAY_AT` activity handoff explicit and package-targeted, with a readable `content://` URI and temporary read grant. Validate the URI and metadata in LAPlayer before use.
5. Treat exported bridge broadcasts as non-authoritative UI hints only. The `source` extra is not proof of sender identity; do not let it authorize actions or mutate trusted playback state.

This is an architecture recommendation, not a code change. It should be implemented only after MediaSession connection and control have been exercised on supported Android versions and the failure UX is defined. The source audit still does not substitute for physical-device testing.


### LAPlayer activity handoff audit — 2026-12-09

The feature-branch MainActivity.kt and AndroidManifest.xml were reviewed.

- MainActivity handles the initial launch intent in onCreate and subsequent intents in onNewIntent. The manifest declares launchMode=singleTop, so a repeated handoff to the existing top activity is routed through onNewIntent and passed to the same handler.
- For com.aurionyx.laplayer.ACTION_PLAY_AT, the handler accepts a URI from extra_track_uri (preferred) or Intent.data, requires the content scheme, and verifies readability by opening an asset file descriptor before constructing a track.
- The handler clamps negative duration and position values to zero and delays an optional seek until after starting playback.
- GAP FOUND: unlike the ACTION_SEND_MULTIPLE path, the dedicated ACTION_PLAY_AT path does not query the content resolver MIME type or require it to start with audio/. A readable non-audio content:// URI can therefore pass the current validation and be handed to the audio playback path. Core's planned MediaHandoff.parse MIME validation must be mirrored by LAPlayer's receiving boundary; the receiver must independently validate untrusted incoming intents.
- The handler currently trusts optional title/artist strings as display metadata. They do not grant access, but should be treated as untrusted text and bounded/normalized before display or persistence.
- The manifest's singleTop setting and onNewIntent override are present. This is source-level confirmation only; repeated handoff behavior still needs device testing, including the case where another activity is above LAPlayer in the task stack.

Recommended fix before freezing v0.1: resolve MIME type from ContentResolver.getType(incomingUri) and reject unless it is an audio MIME type; consider a safe extension/MIME fallback only if the provider returns no type, and test providers that report generic or missing MIME values. Keep the existing content:// and readable-URI checks. Add tests for non-audio, null MIME, unreadable URI, malformed URI, and valid audio handoff. No source code was changed in this audit.


### LDock MediaSession and fallback audit — 2026-12-09

The LDock main-branch implementation was reviewed in LAPlayerBridgeImpl.kt, AurionyxBridgeSignalReceiver.kt, MainActivity.kt, and AndroidManifest.xml.

#### Confirmed MediaBrowser flow

- LDock declares package visibility for LAPlayer and the legacy android.media.browse.MediaBrowserService action.
- LAPlayerBridgeImpl resolves the MediaBrowser service and connects with MediaBrowserCompat. On connection it creates MediaControllerCompat from the session token, registers a callback, and synchronizes current metadata and playback state.
- Playback-state callbacks update isConnected/isPlaying/position; metadata callbacks update title, artist, URI, and duration. A position ticker estimates progress while playback is active.
- onConnectionSuspended clears the controller and marks the session disconnected. onConnectionFailed marks it disconnected. The inspected implementation does not schedule an automatic reconnect from either callback; startListening/refreshConnection can initiate a new attempt.

#### Unsafe fallback and optimistic UI state

- togglePlayPause, skipNext, skipPrevious, seekTo, onReaderOpened, and onReaderClosed send explicit startService/startForegroundService commands to LAPlayer when MediaControllerCompat is absent. These use custom com.example.ACTION_* strings against the exported PlaybackService.
- togglePlayPause immediately flips local isPlaying after attempting the fallback, regardless of whether the service command was accepted or playback actually changed. onReaderOpened/onReaderClosed also optimistically set paused/resumed state after dispatching a command. seekTo optimistically updates the displayed position.
- This conflicts with the recommended Core trust-boundary policy: do not use unauthenticated service-start commands as a fallback, and do not claim a transport state change without observing it from the MediaSession.
- Recommended behavior: issue transport controls only through a connected MediaSession; keep the last confirmed state while the command is pending; if no session is available, report unavailable/reconnect or offer to open LAPlayer. For automatic reader silence, only mark pausedByLDock after a confirmed paused state attributable to the LDock request, and only resume when that ownership is still valid.

#### Broadcast trust boundary

- LDock registers a dynamic receiver with RECEIVER_EXPORTED and also declares AurionyxBridgeSignalReceiver as exported without a permission. Both receive ecosystem bridge actions from other apps.
- handleBridgeSignalIntent ignores broadcasts whose source extra equals LDock's own package to prevent echo loops. The source field is caller-controlled and is not sender authentication.
- Incoming broadcast extras can directly overwrite LDock's displayed playback metadata/state, set isLaPlayerInstalled=true, and influence pausedByLDock. Therefore, even if broadcasts are intended as display hints, they are currently more than passive hints: they can influence app behavior, including the auto-resume decision after closing a document.
- Recommended fix: never use exported broadcasts to set authoritative installed/connected/playing state or to grant auto-resume ownership. Derive connection and playback state only from the package check and MediaSession callbacks. If broadcasts remain for lightweight UI hints, isolate their fields and ensure they cannot change pausedByLDock or trigger transport actions.

#### Handoff and manifest observations

- LDock's ACTION_PLAY_AT intent is package-targeted to com.aurionyx.laplayer, sets the content URI as data and in extra_track_uri, and includes FLAG_GRANT_READ_URI_PERMISSION. It does not explicitly include artist or duration metadata in the inspected implementation.
- LAPlayer package visibility and the ACTION_PLAY_AT query are declared. The receiver activity's own MIME validation gap is documented in the preceding audit section.
- MainActivity's app entry point itself does not initialize the bridge directly; the bridge is managed through the application container and feature lifecycle.

This remains a read-only source audit. No LDock or LAPlayer application source was changed, and no physical-device MediaSession/reconnect behavior has been tested. These findings should be addressed before the Core contract and transport semantics are frozen.


### Android update/install compatibility gate — 2026-12-09

This section records release requirements for the planned Aurionyx Updates mechanism. It is a release policy, not an implemented updater. No app update client or release manifest is published yet.

#### Source-verified Android identity baseline

| App | Application ID | minSdk | Current source versionCode | Source |
|---|---|---:|---:|---|
| LAPlayer | `com.aurionyx.laplayer` | 24 | 5 | `Aurionyx-LAPlayer`, branch `design/windows-hmos7-redesign` |
| LDock | `com.aurionyx.ldock` | 24 | 1 | `Aurionyx-LDock`, branch `main` |
| LAFiles | `com.aurionyx.lafiles` | 24 | 1 | `Aurionyx-LAFiles`, branch `main` |

These application IDs are release identity and must remain unchanged for in-place updates. The versionCode values above are a snapshot of inspected source, not a promise that those builds were published. Every subsequent release must use a strictly greater versionCode for that same application ID. Do not compare versionCodes across different apps.

#### Mandatory pre-publication checks

1. **Application ID continuity:** inspect the final merged release manifest and APK metadata; reject a release if its application ID differs from the installed app's ID.
2. **Signing continuity:** each app must retain its own stable release signing key across all releases. A new/different signing certificate must fail the update gate; Android will reject it as an incompatible update. Never use per-run ephemeral debug keys for public upgradeable releases.
3. **Version monotonicity:** require new versionCode > latest published versionCode for that app. A lower or equal value blocks publication.
4. **SDK/device compatibility:** require minSdk not to increase without an explicit migration decision; test the release against supported Android API levels and ABI/device configurations. Do not publish a split or ABI-specific artifact that excludes supported devices.
5. **Artifact integrity:** verify APK signature, package metadata, SHA-256, artifact size, and manifest fields before making the release visible to the updater.
6. **Upgrade-path test:** install the previous signed release, retain representative app data, then install the candidate over it. Confirm Android accepts the update, app data remains available, and the app launches and performs a smoke test. A clean install alone is insufficient.
7. **Rollback discipline:** never silently downgrade an installed app. If rollback is needed, publish a higher versionCode containing the rollback code, signed with the same app key.
8. **Per-app signing separation:** do not assume LAPlayer, LDock, and LAFiles share a certificate. Verify each app's signing certificate fingerprint independently and store signing materials only in protected CI secrets/secure project storage.

#### Current release-signing status and limitations

- The inspected Gradle files for LAPlayer, LDock, and LAFiles define release signing from a keystore path and environment-provided passwords. This confirms a signing configuration exists in source; it does **not** prove that a stable keystore is present, that CI has the correct secrets, or that published artifacts share the same certificate.
- The current LAPlayer Android preview workflow has previously used a temporary debug keystore. Such previews are not suitable as a guaranteed in-place upgrade path between workflow runs.
- Before enabling Android in-app updates, capture and record the SHA-256 certificate fingerprint of each first stable release key, confirm the key is backed up securely, and verify that every future release uses the same key.
- Keep preview/debug channels separate from stable releases. Never offer a debug-signed APK as an update to a release-signed installation.
- Android package installer confirmation may still be required. The updater must not claim installation succeeded until the installer/app relaunch confirms it.

#### Release decision

A candidate is **not update-ready** until all mandatory checks above pass for that app. If identity, signature, versionCode, SDK/ABI compatibility, or upgrade-path validation cannot be proven, block the release and show a clear update-unavailable message rather than asking the user to uninstall the existing app.

No application source code or signing configuration was changed as part of this documentation update. Physical-device upgrade tests remain pending.


### Provisional v0.1 inter-app contract matrix — 2026-12-09

This matrix records source-observed values for implementation planning. It is **provisional**: it does not make the current bridge safe or device-validated. Freeze the API only after the receiver validation gap and LDock fallback/broadcast issues above are fixed.

#### Stable app identities and discovery

| Item | Source-observed value | Contract rule |
|---|---|---|
| LAPlayer application ID | `com.aurionyx.laplayer` | Stable app identity; do not change for updates |
| LDock application ID | `com.aurionyx.ldock` | Stable app identity; do not change for updates |
| LAFiles application ID | `com.aurionyx.lafiles` | Stable app identity; do not change for updates |
| LAPlayer MediaBrowser discovery action | `android.media.browse.MediaBrowserService` | Discover the service by action/package query; do not make the implementation class a public API constant |
| LAPlayer current service implementation class | `com.example.service.PlaybackService` | Implementation detail only; avoid requiring consumers to hardcode it |
| LAPlayer explicit handoff action | `com.aurionyx.laplayer.ACTION_PLAY_AT` | Versioned activity handoff action, package-targeted to LAPlayer |

#### ACTION_PLAY_AT handoff payload

| Field | Exact source-observed value | Required behavior |
|---|---|---|
| Intent action | `com.aurionyx.laplayer.ACTION_PLAY_AT` | Exact match |
| Target package | `com.aurionyx.laplayer` | Set explicit package target |
| Intent data | Track `content://` URI | Keep URI as opaque provider-issued value |
| URI extra | `extra_track_uri` | Same URI as data; receiver may use it as preferred source |
| Title extra | `extra_track_title` | Optional untrusted display text; bound length and normalize |
| Position extra | `extra_position_ms` | Optional; clamp to non-negative and valid track duration when known |
| Grant flag | `Intent.FLAG_GRANT_READ_URI_PERMISSION` | Temporary read access only; never grant write or persist access by default |

The source currently confirms LDock sends the above action, package, data URI, extras, and read-grant flag. LAPlayer's receiver accepts the URI from `extra_track_uri` (preferred) or Intent data and verifies that it can be opened. **Current receiver gap:** the dedicated ACTION_PLAY_AT branch does not check `ContentResolver.getType(uri)` for `audio/*`, although the multi-share path does. Do not mark the handoff contract implementation-ready until the receiver independently rejects unsupported/non-audio MIME types (with an explicit policy for providers returning null MIME).

#### Media control contract

- Use the connected MediaBrowser/MediaSession and standard transport controls for play, pause, next, previous, and seek.
- Do not publish the current `com.example.ACTION_*` service-start strings as the Core API. They are legacy implementation details accepted by an exported service without a service-level permission; LDock's current fallback path should be removed only after MediaSession behavior and failure UX are verified on devices.
- Two position keys currently exist in different legacy paths and must remain distinct until the legacy service fallback is removed:
  - Activity handoff position: `extra_position_ms`.
  - Legacy service seek position: `com.aurionyx.laplayer.extra.POSITION_MS`.
- Core should expose a typed position field internally and serialize it only at the appropriate boundary. Do not reuse one extra key for both protocols.

#### File URI sharing contract

- LAFiles currently declares a non-exported AndroidX FileProvider with authority `${applicationId}.fileprovider`; LAPlayer declares its own non-exported provider with authority `${applicationId}.provider`.
- Provider authorities are app-specific implementation details. Core must not hardcode either authority, construct another app's content URI, or assume the two apps share a provider.
- The sending app obtains a URI from its own FileProvider and grants temporary read access to the receiving app for that specific URI. The receiving app validates scheme, readability, and expected MIME type.
- Do not persist URI permission unless a separately designed workflow explicitly requires it and the provider supports it.

#### Trust and compatibility status

| Contract element | Source status | Before stable adoption |
|---|---|---|
| App package IDs | Confirmed in Gradle source | Keep stable; verify merged release APK metadata |
| ACTION_PLAY_AT action and extras | Confirmed in LDock sender and LAPlayer receiver | Add receiver MIME validation and unit/instrumentation tests |
| Temporary read URI grant | Confirmed in LDock sender and LAFiles provider pattern | Test real provider-to-player handoff and revocation/lifetime behavior |
| MediaBrowser discovery | Confirmed in manifests and LDock bridge | Test connection, reconnection, controls, and OS-version behavior on devices |
| Legacy service commands | Matching strings observed, but exported unauthenticated endpoint | Deprecate; do not include as the stable Core transport API |
| Broadcast state hints | Exported and caller-spoofable | Keep non-authoritative; never mutate trusted playback or auto-resume state |
| Provider authorities | App-specific manifest placeholders | Never share or hardcode as ecosystem-wide constants |

No source code was changed in this step. This is a contract-planning addition based on read-only source inspection; implementation, CI consumer tests, and physical-device validation remain outstanding.


### Android signing and version audit — 2026-12-09

Read-only inspection of the three Android Gradle configurations and the LAPlayer Android CI workflow found:

| App | applicationId | minSdk | Current versionCode / versionName |
|---|---|---:|---|
| LAPlayer (feature branch) | `com.aurionyx.laplayer` | 24 | `5 / 5 NEXT` |
| LDock (main) | `com.aurionyx.ldock` | 24 | `1 / 1.0` |
| LAFiles (main) | `com.aurionyx.lafiles` | 24 | `1 / 1.0` |

All three Gradle files define a release signing configuration that expects a keystore path and credentials from environment variables, plus a debug signing configuration pointing to a project-local `debug.keystore`. This source configuration alone does not prove that a stable release key exists, is backed up, or is consistently used for published builds.

**Confirmed release blocker for LAPlayer previews:** its current Android workflow generates a fresh temporary debug keystore on every CI run, then builds and uploads a debug APK. Consequently, APKs from separate workflow runs are not guaranteed to share the same signing certificate and cannot be treated as update-compatible. They are previews only, not an update channel.

**Required release policy:**
1. Keep each app's applicationId stable.
2. Use one persistent, app-specific release signing identity for every release of that app. Never reuse one app's key for a different app.
3. Store signing material only in protected GitHub Actions secrets / secure release infrastructure; never commit keystores or send passwords through chat.
4. Increase each app's `versionCode` monotonically for every published Android update; `versionName` is display text and does not control Android update ordering.
5. CI must inspect the built APK's application ID, versionCode, minSdk, supported ABIs, and signing certificate fingerprint.
6. For each release candidate, install the prior signed build, then install the candidate over it; verify Android accepts the update and that app data remains intact. A clean install alone is insufficient.
7. Keep preview/debug APKs clearly separate from production releases. Never advertise a debug APK as an in-place update.

**Status:** source configuration inspected; no keystore was read or exposed, no signing secrets were configured, and no upgrade installation was executed in this audit. LDock/LAFiles release-key continuity remains unverified until actual release artifacts and their certificate fingerprints are inspected. Physical-device upgrade tests remain pending.


### CI and automated-test coverage audit — 2026-12-09

A repository-tree inspection found the following automation baseline:

| App | Android CI workflow on inspected branch | Existing test source |
|---|---|---|
| LAPlayer (design/windows-hmos7-redesign) | Android build workflow and Windows desktop build workflow | Multiple JVM/Robolectric test files; only a minimal instrumented-test scaffold was found |
| LDock (main) | No `.github/workflows/` directory found | Minimal example JVM/Robolectric and instrumented-test scaffolds |
| LAFiles (main) | No `.github/workflows/` directory found | Minimal example JVM/Robolectric and instrumented-test scaffolds |

This means there is not yet a consistent automated Android release gate across the ecosystem. The existence of test files is not proof that the relevant tests run in CI, and the current LAPlayer workflow only builds a debug APK with a newly generated temporary debug keystore.

#### Required CI rollout (proposed; not implemented)

1. Add Android build/test workflows for LDock and LAFiles; keep their main branches unchanged until workflow PRs are reviewed.
2. For all three apps, run Gradle unit tests and assemble the intended build variant; run instrumentation tests on an Android emulator where supported.
3. Add an artifact-inspection job that records application ID, versionCode, versionName, minSdk, targetSdk, ABI set, and signing-certificate SHA-256 fingerprint.
4. Reject a release candidate if application ID changes unexpectedly, versionCode does not increase, signing fingerprint differs from the app's approved release fingerprint, or the artifact is unsigned / signed with a debug key.
5. Add an upgrade-test lane using two sequential builds signed by the same persistent test/release key: install previous build, install candidate over it, launch app, and verify app data remains.
6. Keep release signing credentials unavailable to pull-request builds from untrusted branches. Use protected GitHub Environments / secrets only for approved release jobs.
7. Publish preview and release artifacts under distinct names and channels. A successful compile is not an installation-compatibility result.

**Current result:** no application source or workflow files were changed in this audit. LDock and LAFiles have no detected GitHub Actions workflows on their inspected `main` branches; their CI coverage is therefore not established. Device/emulator upgrade testing and stable signing remain release blockers.


### Dedicated repository created and v0.1 scaffold started — 2026-12-09

The public repository `Aurionyx-Corp/Aurionyx-Core` now exists on `main`. Initial contents include a single Android library module (`core-contract`), versioned app/action constants, a package capability helper, a least-privilege media handoff builder/parser, initial JVM tests, security notes, and an Android CI workflow. The first CI run is pending at the time of this note. This is a source scaffold only: no Maven/JitPack artifact has been published, no consuming app has been modified, and no physical-device interoperability test has passed. The `MediaHandoff.parse` implementation is intentionally conservative and rejects missing/non-audio MIME types; LAPlayer's receiving Activity must still independently implement and test equivalent validation before the contract is considered safe.


**CI follow-up:** the first Android CI attempt failed during Android SDK setup, before Gradle tests/build ran. The workflow was adjusted to use the runner's SDK directly; the subsequent run also failed before any Gradle task was executed. Therefore compilation and unit-test status remain **unverified**. Resolve runner SDK setup and obtain a green CI run before adding consumers or publishing an artifact.
