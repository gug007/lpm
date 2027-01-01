# Porting lpm Link to Android

The iOS app (`mobile/ios`, SwiftUI, 213 files / ~45k lines) is the reference. The
Android app must look and behave the same: same screens, strings, fields,
defaults, placement and colors, speaking the same protocol (`mobile/PROTOCOL.md`).
Parity is proven with `mobile/parity` — the same Maestro flows run on both apps
side by side (see `mobile/parity/README.md`).

## Ground rules

- **Strings are copied verbatim from Swift**, including `…`, `—`, `·` and curly
  quotes. Parity flows select by visible text, so a reworded label is a failing test.
- **Every icon-only control gets the same accessible name as on iOS**
  (`contentDescription` / `semantics { contentDescription }`). SwiftUI gives SF
  Symbols default names — `ellipsis` → "More", `plus` → "Add", `chevron.right` →
  "Forward" — so match what `maestro hierarchy` shows on iOS, not the Swift source.
- **No ids in tests.** The iOS app has no `accessibilityIdentifier`s and reports SF
  Symbol names as ids; flows use text only.
- **Same colors, no Material You dynamic color.** Build the theme from the iOS
  palette (terminal themes, action tints, agent-state colors, usage meters).
- **Allowed platform differences** (keep the list short and write each one here):
  system back instead of the nav-bar back button; Android permission dialogs;
  "phone" where iOS copy says "iPhone"/"iPad"; FCM instead of APNs; the platform
  font and Material Symbols instead of SF Pro and SF Symbols (Apple licenses both for
  Apple platforms only); the terminal's soft keyboard sends key events
  (`TYPE_NULL`) because xterm.js loses fast-typed characters from Android's composed
  text input, so the keyboard shows no suggestions there and CJK composition in the
  terminal itself is limited (the composer is unaffected); "Open in Browser" where iOS
  says "Open in Safari" (a created pull request); the file preview shows images, PDFs,
  video and audio in its own viewers, so a file only Quick Look reads (office documents,
  Keynote/Pages/Numbers, SVG, 3D) shows "No preview" with Share, and its code view has
  no Find bar; a mini app's Find on Page is lpm's own bar over the WebView's search
  (Android has no system find bar); read aloud's voices are the phone's text-to-speech voices, named by
  language and voice code, and the basic-voices note points to Android's "Text-to-speech
  output" settings (Android's engine can't pause, so resuming starts again at the word
  it stopped on), and following along scrolls the sentence read just into view with
  room around it, where iOS lands a sentence it moves to a quarter of the way down; a terminal opened from a notification or an agent row stays on
  screen after its tab leaves the list, where iOS shows "Terminal unavailable" (tab
  restore needs the screen to stay, as iOS's tab-list path does); Android 17 keeps an app
  targeting it off the local network until it holds `ACCESS_LOCAL_NETWORK`, so the app asks
  for it ("nearby devices") when the pairing screen opens, or at launch with a Mac saved,
  where iOS shows Local Network on first use by itself — a refusal shows iOS's "Allow Local
  Network access" row; a notification's Deny button isn't red (Android has no
  destructive notification action); a notification shows three buttons at most, so a
  waiting one offers "Remind me in 1 hour" after Allow and Deny (no "Remind me tonight"),
  a permission prompt that can stop asking offers its "Don't ask again" there instead,
  only when no "Tell Claude…" comes first (Allow, Deny, Don't ask again), and a finished
  turn's (Reply, Review Changes, Open Tab) offers neither reminder, where iOS lists them
  all after the answers; a reminder comes back on an inexact alarm, which can run a few
  minutes late and doesn't outlive a restart of the phone, and one set from a question
  card reads "<tab> — <question>" where iOS shows the tab as a subtitle over the question;
  a finished turn's notification pulled open shows
  its answer and changed files as the notification's own expanded text (bold, monospace
  and bullets; no code block background or green and red counts) where iOS draws them in
  a notification content extension, and the agents-at-work card is an ongoing
  notification where iOS shows a Live Activity, so its Settings → Notifications
  section is "Live updates" with "While agents work, an ongoing notification shows
  them." under it; that notification's text can't wear the widget's state colors and
  marks, so its accent color carries the state and a tab with a problem reads
  "problem" before its time, and its three buttons answer the lead's permission prompt
  with Allow, Deny and "Don't Ask Again" in place of Open when the prompt has it (a tap
  on the card still opens the tab), where iOS shows Deny, Don't Ask Again and Allow; once
  the Mac hasn't been heard from for ten minutes the system draws the text at full
  strength all the same, so its accent turns gray, "Last heard at 9:12" stands beside the
  app's name and its buttons go, where iOS dims the card, and a phone asleep then does it
  as it wakes; a prompt kept for a Mac that was away goes out within minutes of the phone
  finding a network (`WorkManager`, tried every 15 minutes), where iOS picks the moment of
  a background refresh; a
  finished agent under a project archives on a full swipe
  (`SwipeToDismissBox`), where iOS can also stop halfway on an Archive button; a reply in
  Messages swipes open onto its Mark as Read or Mark as Unread button (`SwipeActionsBox`),
  where a full swipe on iOS also marks it, and a note chat opens the same way onto Pin to
  top or Unpin, where a full swipe on iOS also pins it; Android has
  no Focus filters, so the Quiet hours footer ends after its first sentence, and quiet
  notifications go to a "Quiet hours" channel without sound or heads-up where iOS delivers
  them passively; Android gives an app no number to set on its icon (launchers draw
  their own dot or count, from the notifications still in the shade), so there is no "Count
  on the app icon" under Agents, its footer doesn't name it, and the phone registers
  without `count`; the app lock checks with the phone's screen lock (fingerprint, face or
  PIN), so Settings › Security reads "Require screen lock" and the cover's button
  "Unlock" where iOS names Face ID, and the lock also blanks the recent-apps preview; a
  sign-in request's saved login that asks for Face ID on iOS asks for a strong biometric
  or the screen lock (any biometric on Android 9 and 10, which can't pair a strong one
  with the screen lock), so its button reads "Approve with screen lock" and a refusal
  "The screen lock didn't confirm it." where iOS says "Approve with Face ID" and "Face ID
  didn't confirm it.";
a commit's line under its subject (hash ·
  author · date · Merge) is one text that shrinks before it cuts off, the date the
  platform's medium date and short time joined by "at", and Copy Hash confirms with
  Android's Confirm haptic; Keep awake's Custom Time sets hours and minutes with
  steppers, and Until's time with a clock dialog, where iOS shows wheel pickers (Compose
  has no wheel); a to-do's "Pick a day…" opens Material's calendar dialog
  (Cancel and OK, with nothing picked until a tap) where iOS opens a sheet (Cancel and
  Done, with today picked); on a computer without
  VoiceToText dictation uses each phone's own recognizer, so Android asks only for the
  microphone, and its "not allowed" notice names just that, and because Android's
  recognizer ends at every pause a take restarts it until Stop, which can make the
  system's listening sound each time; "Send to lpm" is an activity in the app
  (`ACTION_SEND` / `ACTION_SEND_MULTIPLE`) where iOS runs a share extension, and each share
  opens a short link of its own with the app's client, saved credential, pin and built-in
  Tailscale; Android's share sheet can't cap a share at five images, so the
  sheet takes the first five, and a share kept for later is told about on a "Shared from
  other apps" notification channel; the app icon's shortcuts show one line each, the long
  label ("<tab> · <project> · <state>", "New Tab in <project>") where the launcher has room
  for it and the tab's title or "New Tab" where not, where iOS shows a title over a
  subtitle, and their icons are adaptive icons in the app tint where iOS draws the symbols
  in the menu's color; the rating prompt is Google Play's in-app review where iOS asks
  StoreKit, and Settings › Help's "Rate lpm Link" opens the app's Play listing where iOS
  opens the App Store's review page; Send Feedback is a page pushed inside Settings where
  iOS shows a sheet; undoing a turn or a file asks in a dialog that lists the files, where
  iOS asks in a small sheet; rows that stack at the largest text sizes do so from a font scale of
  1.5, Android's nearest to iOS's accessibility sizes; an open usage row carries its
  accessible name ("Work, pool") on its header alone, where iOS gives it to the whole open
  card; a failed test's file opened from a run's sheet is light or dark with the app, where
  on iOS it is dark like the sheet under it; a chat title that lists the Mac's agents
  moves to the next or previous one with
  TalkBack's "Next agent" and "Previous agent" actions, where VoiceOver swipes up or down
  on it; Siri, Shortcuts and the Action button's actions (What Needs Me, Talk to lpm, Open
  Project, Keep Mac Awake, Let Mac Sleep) have no Android counterpart, and Quick Settings
  tiles (Talk, Keep awake, Agents) stand in for iOS's Control Center controls, opening the
  app the way its controls do once the phone is unlocked, the Agents tile's count line
  showing from Android 10; lpm Link on the watch is a Wear OS app (`:wear`) where iOS
  has a watchOS app, fed by the phone over the Wearable Data Layer where iOS uses
  WatchConnectivity: its watch-face widget is a tile plus a short- and long-text
  complication, whose colors are the watch face's own, an old list says the time it came
  ("Updated 3:42 PM") where iOS counts up ("Updated 20 min ago"), and the phone also
  leaves the list with the watch whenever an alert is posted, so the tile and
  complication stay current between launches; away from the app, the watch's waiting and
  working agents are also read from the Mac's last push to the live notification, kept
  in its extras, where iOS reads its Live Activity; a press that acts on the Mac needs the
  watch to have a screen lock and be unlocked, where iOS checks wrist detection (the demo
  Mac's needs neither); the
  watch's input screen (voice, handwriting or keyboard) takes written answers and Talk
  sentences where iOS dictates into a text field; its screen is round, so a list's rows
  shrink toward the top and bottom to stay inside the circle (`RoundList`, `edgeScaled`: a
  row cut by the curve fails Google Play's review), its text is centered, and each
  suggested answer is a row of its own where iOS wraps them; Wear OS has no Double Tap, so a
  prompt's Allow isn't the watch's primary action; and a bridged notification carries
  every button with its suggestions through a `WearableExtender` where iOS draws its own
  long look; Android has no Handoff, so an open tab isn't offered to another device the
  way iOS offers it to an iPad or iPhone on the same Apple Account (Show on <computer>
  and the computer's Open on <phone> work the same); the Agents widget opens its first
  question from 240 dp of height, where iOS has a large size of its own, and a question's
  lines are measured to choose what fits (`AgentAskFit`) where iOS tries layouts, and with
  the app lock on an answer pressed there asks for the screen lock where iOS asks for
  Face ID; Catch up listens to a reply asked for with the phone locked by holding the
  microphone type in its foreground service from the moment it starts, since Android
  grants it only to an app on screen, and Read aloud and Catch up play a moment of silence
  of their own as they start, because headset buttons go to the app that last played audio
  and the voice plays as the text-to-speech app; reading paused for 10 minutes leaves the
  foreground (except Catch up holding the microphone), so Android may put the app to sleep
  and its paused controls then go, where iOS suspends a paused app and keeps them; the animations that run while an agent
  works (the Working line's wave, its mark, the sweep, the pulse), the connecting dot and
  the loading placeholders' shimmer hold still in Battery Saver, where iOS holds them in Low Power Mode or with Reduce Motion;
  the bottom bar is the same floating glass capsule on every Android version, where iOS
  before 26 keeps the system's, the rows under it fade out before its icons, where iOS
  lets them show through the glass, and its bubble slides on a tap alone, where iOS's own
  bar also lets a finger drag it; and system back at the first screen of
  Automations or To-dos leads to Projects, where iOS only changes tabs from the bar.
- **Same persisted keys and semantics** as iOS (table below), so behavior and
  defaults match.
- Desktop changes that touch the phone now update both apps (AGENTS.md).

## Toolchain (installed and verified on this Mac)

| Piece | Version / location |
|---|---|
| JDK | Gradle daemon on **21** (`gradle/gradle-daemon-jvm.properties`, downloaded by Gradle if missing); bytecode target 17. Robolectric needs 21 for SDK 37 |
| Gradle wrapper | 9.8.0 (`gradle/wrapper`, distribution SHA-256 pinned) |
| Android Gradle Plugin | 9.4.1 (built-in Kotlin) |
| Kotlin / Compose compiler | 2.4.21 |
| Compose BOM | 2026.09.00 (needs compileSdk 37) |
| Hilt / KSP | 2.60.1 / 2.3.12 |
| SDK | compile/target 37, `minSdk 26` |
| Android CLI | `$ANDROID_HOME/cmdline-tools/latest/bin/android` (sdk, emulator, layout, screen, docs) |
| Emulator | 37.2.12, AVD `lpm_parity` (Pixel 9 Pro, API 36 Google Play image, arm64) |
| NDK | r30 (`ndk/30.0.16248370`), pinned in build-logic so native libraries are stripped |
| gomobile / gobind | pinned as `tool`s in `tailnet/android/go.mod`; `:core:tailnet`'s `bindTailnet` task runs them (arm64 + x86_64, ~50 s cold, cached after; needs Go: `brew install go`) |
| Maestro | 2.11.0 — drives both the iOS simulator and the emulator |
| Agent skills | `.claude/skills/{android-cli,navigation-3,edge-to-edge}` (official, via `android skills add`) |

`node mobile/parity/parity.js doctor` re-checks all of it.

```sh
cd mobile/android
./gradlew spotlessApply                               # format (ktlint + Compose rules)
./gradlew check assembleRelease -PwarningsAsErrors=true  # what CI runs
./run.sh                                              # install + launch on a device/emulator
node ../parity/parity.js all --open                   # both apps, all flows, side-by-side report
```

## Architecture

Google's [recommendations for Android architecture](https://developer.android.com/topic/architecture/recommendations)
(`android docs fetch kb://android/topic/architecture/recommendations`), applied to a
port. **Port behavior, not structure**: the screens, strings and protocol match iOS;
the code is idiomatic Android.

- **Data layer.** Repositories are the single source of truth and expose `Flow` /
  `StateFlow`. One session per active Mac owns the connection (real client or
  `DemoServer`) and routes inbound frames into the repositories. iOS's `AppModel` is
  one observable object: its state goes to repositories, its screen logic to ViewModels.
- **UI layer.** One `@HiltViewModel` per screen exposing `uiState: StateFlow<…UiState>`
  (`stateIn(viewModelScope, WhileSubscribed(5_000), …)`), collected with
  `collectAsStateWithLifecycle()`. User actions are ViewModel calls; results come back
  as state, never as one-off events. Reusable composables take state and lambdas, no
  ViewModels. No domain layer up front; add a use case only when two ViewModels need
  the same logic.
- **DI.** Hilt. Interfaces with `Default…` implementations bound with `@Binds`; fakes
  for tests (prefer fakes to mocks). Demo Mode is a transport chosen at runtime, not a
  test double.
- **Navigation.** Single activity, Navigation 3: `@Serializable` `NavKey`s in
  `:core:navigation`, entries contributed by each feature, ViewModels scoped to entries
  (`lifecycle-viewmodel-navigation3`). Predictive back is on (targetSdk 36+). iOS ships
  on iPad, so tablets and foldables get a list-detail scene (Material 3 adaptive), not a
  stretched phone layout.
- **First level.** Projects, Automations and To-dos (`HomeTab`), each with a back stack of
  its own in the `Navigator`: `navigate` and `back` act on the one that's up, `select` is
  a tap in the bar (again: back to its root), `reset(…, tab = …)` a deep link. A phone
  shows them in the bottom bar (`HomeStack`, `HomeTabBar`); an entry whose composer or own
  bar has the bottom edge (a terminal, a run, Review Changes) says so with
  `metadata = OwnsBottomEdge.metadata` and the bar makes way. The bar (`LpmTabBar`, iOS's
  `HomeTabBar`) is its icons alone, with no names or counts. Screens end above it; a list runs on under it with
  `Modifier.underTabBar()` and adds `LocalTabBarRoom.current` after its last row, and a
  screen on the plain background is `PlainGround`, so its end fades into the right color. In two panes there's no bar:
  Automations and To-dos lead the projects list and open beside it (`HomeSidebarRows`).
  To-dos isn't offered once a Mac answers without the `todos` feature. Everything else on
  the first level stays in the projects list's "…" menu, whose dot is for unread Messages.
- **UI.** Compose + Material 3 themed from the iOS palette, edge-to-edge. Strings live
  in each module's `res/values/strings.xml`, copied verbatim. Every icon-only control
  has a `contentDescription`; touch targets are at least 48 dp.
- **Concurrency.** Coroutines and Flow; dispatchers injected; long-lived work in an
  injected application scope, never `GlobalScope`.
- **Storage and security.** Preferences DataStore with the iOS key names; credentials
  encrypted with an Android Keystore AES-GCM key (not the deprecated
  EncryptedSharedPreferences). Cleartext is off (`network_security_config.xml`) because
  every connection is `wss://` with a pinned certificate. App data is excluded from cloud
  backup and device transfer: Keystore keys never leave the device, so copied credentials
  could not be decrypted on a new phone.

### Porting patterns

How each iOS construct lands, so every feature is ported the same way:

| iOS | Android |
|---|---|
| `AppModel` core: connection, saved Macs, pairing, Demo Mode, identity, push | `MacSession` (`:core:data`); owns the `LpmClient`, exposes `state: StateFlow<SessionState>`, `link: LinkStore`, `alerts`, `whenConnected(verb, project) { client -> }` |
| An `AppModel` area (its properties, its `wireX(_:)`, its methods) or an iOS `*Store` class | one store per area, exposing one `StateFlow<XState>` (an immutable data class whose defaults are the iOS initial values) plus methods; it mutates with `_state.update { it.copy(…) }` |
| `wire(c)` assigning `c.onX = { … }` | the store implements `SessionStore` (`wire(client)`, `reset()`, optional `onReady(client)` / `onConnectionReset()`) and takes its `MacSession` in the constructor; contribute `SessionStore.Factory(::XStore)` with Hilt `@IntoSet`. Every session (the live one and each machine visit, iOS's second `AppModel`) builds its own store set; `session.store<XStore>()` |
| A view reading `model` inside a visit | `NavKey`s carry `session: SessionKey = SessionKey.Live`; ViewModels use the Navigation 3 assisted pattern (`hiltViewModel<VM, VM.Factory>(creationCallback = { it.create(key) })`) and resolve `MacSessions[key.session]?.store<XStore>()` |
| Main queue | everything runs on the main thread: the client delivers callbacks on `Dispatchers.Main.immediate`, stores need no locking |
| `DispatchQueue.main.asyncAfter`, `DispatchWorkItem`, `GenerationTimeout` | `Job`s in the injected `@ApplicationScope` `CoroutineScope` (Main.immediate), cancelled where Swift cancels |
| UserDefaults | `AppPreferences` over Preferences DataStore with the same keys, loaded before the first frame (splash `setKeepOnScreenCondition`), then read synchronously from memory and written asynchronously |
| Keychain | `CredentialStore`: Keystore AES-GCM, ciphertext in DataStore |
| SwiftUI `View` reading `model` | `XScreen` (stateless: state + lambdas) + `XRoute` (`hiltViewModel()`), the ViewModel combining store flows into `XUiState` and forwarding actions to stores |
| `@State` / `@Binding` inside a view | `remember { mutableStateOf(…) }` / state + lambda parameters |
| `NavigationStack` push; a tab's own stack (`HomePlace`) | Navigation 3 back stack, one for each `HomeTab`; `@Serializable` `NavKey`s in `:core:navigation` (`<Feature>Keys.kt` when a feature has several, `<Key>.kt` for a single one, as ktlint names files); each feature exposes `fun EntryProviderScope<NavKey>.xEntries(navigator: Navigator)`, registered in `:app` `LpmApp` |
| `.sheet`, `Menu`, `.alert`, `.confirmationDialog` | the `:core:designsystem` sheet, menu and dialog components |
| SF Symbol | Material Symbols Rounded (`tools/add-icon.sh`, table in `core/designsystem/ICONS.md`) |

### Modules

Modularized by layer and feature; create a module when its milestone starts.

| Module | Kind | Holds |
|---|---|---|
| `:app` | application | `LpmApplication`, `MainActivity`, the `NavDisplay` |
| `:wear` | application | lpm Link on Wear OS: the Needs you list, answers, Talk, the tile and complication (`cx.lpm.mobile`, as the phone, so the Data Layer pairs them) |
| `:core:model` | JVM | data types shared by every layer (`MacRecord`, projects, services, jobs…) |
| `:core:protocol` | JVM | wire frames (kotlinx.serialization), client interface, OkHttp WebSocket + pin |
| `:core:demo` | JVM | `DemoServer` and the seed |
| `:core:watch` | JVM | what the watch and phone send each other (`WatchRequest`, `WatchReply`, `WatchItem`, `WatchWorking`, `WatchPlan`, `WatchGlance`), suggestions and recents |
| `:core:data` | Android | repositories, Mac session, DataStore, Keystore, NSD discovery, connectivity |
| `:core:navigation` | JVM | `NavKey`s |
| `:core:designsystem` | Android | theme, iOS palette, shared components (exists) |
| `:core:ui` | Android | shared UI that needs domain types (agent tones, elapsed time, notification access, the pictures and videos answers name: `media/`, shown by the chat) |
| `:core:web` | Android | WebView host, `WebViewAssetLoader`, the `window.webkit` shim |
| `:core:testing` | Android | fakes, test rules, Hilt test runner |
| `:core:push`, `:core:tailnet` | Android | FCM and the watch's side on the phone (`watch/`), built-in Tailscale |
| `:feature:<name>` | Android | screens + ViewModels, one per row of the feature map |

### Build setup

- `build-logic/` convention plugins: `lpm.android.application`, `lpm.android.library`
  (namespace from the module path), `lpm.android.compose`, `lpm.android.feature`
  (library + Compose + Hilt + lifecycle + Navigation 3 + `:core:designsystem`),
  `lpm.hilt` (KSP; Android or JVM), `lpm.jvm.library` (Kotlin JVM + lint),
  `lpm.spotless`. A new feature module's build file is
  `plugins { alias(libs.plugins.lpm.android.feature) }`.
- Versions only in `gradle/libs.versions.toml`; projects referenced as
  `projects.core.data`.
- Strict by default: lint warnings are errors (only version-bump nags are off), Kotlin
  warnings are errors with `-PwarningsAsErrors=true` (CI), ktlint (`android_studio`
  style + Compose rules) on every module.
- Release: R8 with resource shrinking; App Bundle for Play.
- CI: `.github/workflows/android.yml` runs `check assembleRelease` on changes to
  `mobile/android` or `mobile/shared`.

## Testing

| Layer | Where | Tools |
|---|---|---|
| Unit | `src/test`, JVM | JUnit 4, kotlinx-coroutines-test, Turbine; ViewModels asserted through `uiState.value`; protocol tests fed with PROTOCOL.md frames |
| UI behavior | `src/test`, Robolectric | Compose test APIs with `androidx.compose.ui.test.junit4.v2.createComposeRule` (v1 is deprecated); semantic matchers before test tags; state restoration |
| Screenshot | — | Compose Preview Screenshot Testing as an AGP test suite once AGP 9.5 is stable (9.4.1 has only the deprecated standalone plugin) |
| End to end | `mobile/parity` | Maestro flows on both apps — the acceptance test for every milestone |

Coverage: `createDebugUnitTestCoverageReport` (Android modules), `jacocoTestReport`
(JVM modules). Workarounds kept in build-logic, each with the reason: Robolectric 4.17
needs `--add-exports java.base/jdk.internal.access` on SDK 37 (robolectric#11434), and
Compose's test library still pulls Espresso 3.5, which breaks on API 34+, so androidx.test
is pinned to current.

Robolectric's Android runtimes are the `robolectric-runtime-*` libraries in
`libs.versions.toml`, resolved by Gradle so the tests need no network. A test on another
SDK (`@Config(sdk = …)`), or a Robolectric upgrade, fails with `no artifacts found for
DependencyJar{org.robolectric:android-all-instrumented:<version>}`: add that version to
the catalog as another `robolectric-runtime-*` library.

### iOS → Android

| iOS | Android |
|---|---|
| `LpmMobileApp` + `ContentView` (Views.swift), `HomeTabs`, `HomePlace` | `MainActivity` + `LpmApp`, `HomeStack`: one `NavDisplay` over a Navigation 3 back stack for each tab |
| `AppModel` (@Observable, 3.1k lines, `AppModel+*.swift`) | repositories in `:core:data` + one ViewModel per screen |
| `LpmProtocol.swift` (`Wire.*` builders, `Inbound.parse`) | `:core:protocol`: kotlinx.serialization, same message names and fields |
| `LpmClient` (URLSessionWebSocketTask, TLS pin/TOFU, ping, backoff, 16 MB frames, send queue) | `:core:protocol`: OkHttp WebSocket, `X509TrustManager` checking only the SHA-256 pin |
| `DemoServer` + `Demo*.swift` (in-process fake Mac answering 127 `t` values) | `:core:demo`: same fake, same seed — **ported first**, it backs every parity flow |
| SwiftUI sheets / menus / alerts | `ModalBottomSheet` / `DropdownMenu` / `AlertDialog`, same titles and button order |
| WKWebView + `web/terminal.html` (xterm.js), `window.webkit.messageHandlers` | `:core:web`: WebView + `WebViewAssetLoader` on `assets/web/` (from `mobile/shared/web`) and a JS shim exposing `window.webkit.messageHandlers.*` so `terminal.html`/`markdown.js` run unchanged |
| Keychain (`cx.lpm.mobile`, `cx.lpm.mobile.push`) | Keystore AES-GCM key encrypting a DataStore entry |
| UserDefaults | Preferences DataStore with the same key names |

## Feature map

Port order is top to bottom within each milestone below. Lines are iOS sizes.

| Feature → Android module | iOS files | Lines |
|---|---|---|
| Core shell, model, wire, client → `:app`, `:core:model`, `:core:protocol`, `:core:data` | LpmMobileApp, AppModel(+…), LpmProtocol, LpmClient, Views, HomeTab(s), HomePlace, HomeSheets, HomeSidebarRows, SessionAlerts, GenerationTimeout, ThisDevice | 7,983 |
| Demo Mode → `:core:demo` | DemoServer, DemoWorld, DemoProjects, DemoTerminals, DemoGit, DemoGitAuto, DemoJobs, DemoConfig, DemoMemory, DemoMemoryStage, DemoMemorySearch, DemoNotes(+Fixtures), DemoStats, DemoLimits, DemoClaudeAccounts, DemoCodexAccounts, DemoSshServers, DemoAutoPull, DemoServiceLogs, DemoUploads, DemoBranchPulls | 5,883 |
| Pairing → `:feature:pairing` | PairingView, EnterCodeView, QRScannerView, ApprovalPairingSheet, NearbyMacsView, AwayFromHomeCard, PairedSummarySheet, IdentityCheckSheet, Keychain | 1,461 |
| Connection / discovery → `:core:data`, `:feature:connection` | MacDiscovery, HostProbe, NetworkWatcher, LinkStore, AppModel+Link, ConnectionIssue, ConnectionSheet(s), ConnectionStatusBar, EditEndpointView, AddressKind, ProjectSnapshots | 2,312 |
| Machines, lpm updates → `:feature:mac`, `:feature:projects` (machine sections, visits), `:core:data` (MachineImporter) | MacRecord, MacStore, MacSwitcherMenu, MacTitle, ManageMacsView, MacUnpair, MacUpdate*, MachineHeader/Importer/Section, MachineVisitScreen, AppModel+Visit, RemoteMachine, PairDirectlyMenuItems | 1,947 |
| Projects, services, Auto Pull → `:feature:projects` | ProjectDetailView, ProjectMenu, ProjectAgents, ProjectTerminalDeck/Row, DuplicateOptionsView, ProjectConfigErrorView, WorkStatus*, ServiceEditorSheet, ServiceLogsSheet, AutoPullMenu, AutoPullModel, AppModel+AutoPull | 2,287 |
| Project config → `:feature:config`, `:core:data` (`SshCheckStore`) | ProjectConfigView, YamlConfigEditorSheet, ProfileEditorSheet, AddProjectSheet, AddProjectDraft, SshProjectSection, SshTarget, SshHostLine, SshCheckTypes, SshCheckStore, SshCheckAlerts, DirBrowserView, FolderProblem, CodeEditorTextView | 1,773 |
| Terminal + composer → `:feature:terminal`, `:core:web` | WebTerminalView, WKWebView+NoAccessoryBar, TerminalScreens, TerminalTitle, TerminalTheme, TerminalSettingsSheet, TerminalEndedBanner, TabRow, TabPeek, KeyboardSteadyFrame, WindowTouchObserver, TerminalComposer, ComposerStore(+Files), ComposerAttachments, ComposerTabStrip, ComposerActionsSheet, ComposerVariantsSheet, VideoRequest, HistoryScreen, ChunkedUpload, UploadScratch, PlainPunctuation, HardwareReturn | 3,844 |
| Agent conversation → `:feature:terminal` (`conversation/`), `:core:data` (`ConversationStore`), `:core:demo` | AgentConversation, AgentConversationView, ConversationRowView, ConversationToolRow, ConversationPartView, ConversationStore, ControlHandoffBar, TerminalBottomBar, TerminalViewMode, AppModel+Conversation, ConversationMode, ConversationModeMenu, DemoConversation, DemoAgentMode | 1,090 |
| Actions → `:feature:actions` | ActionColorPicker, ActionEditorSheet, ActionInputsSheet, ActionPlacement, ActionTint, ActionZoneView, ActionZones, DesktopActionButton, ProjectActionsSheet(+Host), BackgroundRunSheet, TestReport, TestReportTabs, TestFailuresList, TestFailureRow, TestPassesList | 1,840 |
| Automations → `:feature:automations` | AutomationConversationView, AutomationDetailRows, AutomationDetailView, AutomationEditorSheet, AutomationFormat, AutomationViews, AutomationPause(Menu/Banner), AutomationProjectSwitch, AutomationRowMenu, AutomationRunAgain, AutomationRunActions, AutomationCreated; ProjectAutomationRow is `:feature:projects`, `list/` | 2,283 |
| Git → `:feature:git` | GitReviewView, GitFileSection, GitReviewParts, GitCommitSheet, GitCommitFilesPage, CommitDraftRow, CommitButtons, GitCommitSheetHost, GitPrSheet, PrUncommittedNote, GitReviewStore, GitBranchSheet, GitAutoSheet, GitAutoStore, GitNotice, GitOpError, DiffHighlighter, DiffRendering, DiffGap, DiffExpansion, DiffGapsStore, GitReviewStore+Gaps, HunkSeparator, ReviewComment, ReviewCommentsStore, ReviewCommentSheet, ReviewCommentCard, ReviewCommentsBar, CommentableDiffBlock, DiffBlock+Split, DiffLineRow, LineNoteForm, LineNoteCard, AgentAskSheet, GitConflictTypes, GitConflictSides, GitReviewStore+Conflicts, GitOpErrorButtons, MergeConflictsSection, DiffWhitespace(`:core:ui`), HideWhitespaceToggle, CommitHistoryScreen, GitHistorySearch, CommitSearchResults, GitBranchPull, BusySwitch, NewBranchSheet, BranchIssuePicker, RepoIssuesPlaceholder, PrDrafts | 3,787 |
| Notes → `:feature:notes` | NotesScreen, NoteHitRow, NotesChatView, NotesComposer, NotesMessageRow, NotesAttachmentView, NotesSearchStore, NotesStore, NotesTypes, NoteAttachmentStore, NoteDraft, NoteUndo | 1,736 |
| Memory → `:feature:memory` | MemoryScreen, MemorySessionView, MemoryCreateSheet, MemoryEditorSheet, MemoryStore, MemoryTypes, ComposerMemorySheet, MemorySearch, MemorySearchStore, MemorySearchField; MemoryContinue(Bar) is `:feature:projects`, `ci/MemoryContinue*`, put in through `MemorySlots` | 1,167 |
| lpm commands → `:feature:commands`, `:core:data` (`LpmCommandsStore`), `:core:ui` (`/` menu), `:feature:terminal` (runs), `:core:demo` | CommandsScreen, CommandFolderScreen, CommandFolderRow, CommandRow, CommandEditorSheet, CommandVariablesHint, ComposerLpmCommands, SlashMenu, LpmCommandTypes, LpmCommandsStore, AppModel+LpmCommands, DemoCommands, SkillsUnread, McpToastView, McpWords | 1,378 |
| Talk → `:feature:projects` (`talk/`), `:core:data` (`TalkStore`, `TalkState`), `:core:model` (`TalkPlan`, `TalkPlanEdits`, `TalkPlanChange`, `TalkAnswer`), `:core:demo` (`DemoTalk`, `DemoTalkReply`) | TalkPlan, TalkStore(+Plan), TalkChange, TalkButton, TalkSheet, TalkAskView, TalkPlanView, TalkPlanRow, TalkHeard, TalkAnswerView, TalkPartRows, TalkCandidates, TalkModelMenus, DemoTalk, DemoTalkReply | 1,740 |
| To-dos → `:feature:todos`, `:core:data` (`TodosStore`), `:core:model` (`Todo`), `:core:demo` | TodoTypes, TodosStore, TodosScreen, TodoRowView, TodoSheet, TodoRunEnd, TodoRunChoice, ProjectTodosSheet, DemoTodos | 843 |
| Files / preview → `:feature:files`, `:core:web` | FileFetch, FilePreviewContent, FilePreviewKind, FilePreviewPlatformViews, FilePreviewSheet, MarkdownWebView, MarkdownImageLoader, MarkdownLink | 854 |
| Usage / stats, Usage and Token activity widgets → `:feature:usage` | Usage*, EarlierUsage, StatsEmptyCard, StatsEmptyText, StatsFormat, StatsModelRows, StatsModelsCard, StatsScreen, TokenActivityFeed, Shared/TokenActivityStore, Shared/UsageNumbers, Shared/UsageWindows, Shared/UsageWidgetStore, Widgets/TokenActivityWidget, Widgets/TokenActivityView, Widgets/UsageWidget, Widgets/UsageWidgetView | 3,090 |
| Claude and Codex accounts → `:feature:claudeaccount`, `:core:data` (`ClaudeAccountsStore`, `CodexAccountsStore`) | ClaudeAccountConsent, ClaudeAccountMenu, ClaudeAccountModel, ClaudeInUse, AppModel+ClaudeAccount, CodexAccountMenu, CodexAccountModel, AppModel+CodexAccount | 664 |
| Agent tabs while the Mac is away → `:core:data` (`AgentTabSnapshots`, `LastAnswers`, `AgentTabsStore`), `:core:web`, `:feature:terminal`, `:feature:projects`, `:core:push` | AgentTabSnapshots, AppModel+AgentTabs, TerminalScreenKeeper, SavedAgentTabsSection, SavedAnswerView, Shared/AgentAnswerStore | 360 |
| Speech (read aloud) → `:feature:speech` | SpeechBar, SpeechClip, SpeechPrefs, SpeechSettingsView, SpeechStore, SpeechText | 1,171 |
| Catch up → `:feature:speech` (`catchup/`), `:feature:projects` (`replies/CatchUpButton`) | CatchUpStore, CatchUpItem, CatchUpTake, SpeechRun, CatchUpButton, CatchUpSheet, CatchUpHeading, CatchUpText, CatchUpControls, CatchUpReply, CatchUpNext, BackgroundHold | 935 |
| Tell me when it finishes → `:core:data` (`TellWhenStore`), `:core:model` (`TellWhen.kt`), `:core:push` (`TellWhenNotifier`), `:core:demo`, `:feature:projects` (`menu/TellWhenMenuItem`, `menu/TerminalAlerts`), `:feature:actions` (`run/TellWhenRunRow`), `:feature:terminal` (`TerminalTellLine`) | TellWhenTypes, TellWhenStore, TellWhenMenuItem, TellWhenRunRow, TerminalTellLine, TopAlert, DemoTellWhen | 494 |
| Settings → `:feature:settings` | SettingsSheet, AppearanceMode | 112 |
| Push → `:core:push` | AppDelegate, PushRegistrar, NotificationSettingsSheet, Shared/PushKey, Shared/PushPayload, NotificationService | 661 |
| lpm Link on the watch → `:wear`, `:core:watch`, `:core:push` (`watch/`: `WatchFeed`, `WatchLink`, `WatchItems`, `WatchAgents`, `WaitingItems`, `WatchButtons`, `WatchTalk`), `:core:data` (`TalkRequests`, `DemoAlerts`), `:core:demo` (`DemoWatch`) | Watch/* (LpmWatchApp, NeedsYouView, AnswerView, AnswerButtons, AnswerOutcomeView, WorkingRow, WorkingView, WorkerRow, ItemRow, ItemLabel, ItemDetails, WrittenAnswerView, ChipFlow, TalkView, TalkPlanCard, TalkAnswerCard, TalkPickView, PhoneLink, WristCheck, WatchRecents, WatchKind+Look, ReplyNotificationController/View, WatchAppDelegate, DoubleTap), WatchWire, WatchWorking, WatchGlance, WatchWidgets/*, LpmMobile/WatchItems, WatchItems+Agents, WatchAgents, WatchLink, WatchTalk, WatchDemoItems, DemoWatch | 1,766 |
| Built-in Tailscale → `:core:tailnet` | BuiltInTailscale, TailnetSettingsView (+ Go `tailnet/`) | 452 |
| Widgets, app icon shortcuts → `:feature:widgets`, `:core:data` (`AgentWidgetStore`, `ProjectOpens`), `:core:model` (`AgentWidget`, `AgentWidgetAsk`), `:app` (`WidgetAnswerOpener`) | Widgets/AgentListWidget, Widgets/AgentListView, Widgets/AgentListLarge, Widgets/AgentWidgetAskCard, Shared/AgentWidgetStore, Shared/AgentWidgetAsk, Shared/AgentWidgetAnswer, Shared/AgentWidgetLock, Shared/WidgetAnswerIntent, AppModel+Widget, AppModel+WidgetAsk, AppDelegate+WidgetAnswer, AppShortcuts | 1,168 |
| Send to lpm → `:feature:share`, `:core:data` (`share/`: directory, inbox, choices, delivery), `:core:model` (`Share.kt`) | ShareKit/ShareDirectory, ShareKit/PendingShare, ShareKit/ShareMacLink, ShareKit/ShareDelivery, ShareExtension/SharedItems, ShareExtension/ShareModel, ShareExtension/ShareView, ShareExtension/ShareViewController, AppModel+ShareInbox | 879 |
| Shared UI → `:core:designsystem`, `:core:ui` | AgentStateStyle, DarkKeyboard, ElapsedText, FollowingScrollView, Haptics, KeyboardObserver, MarkdownText, SkeletonViews, SwipeDownDismissesKeyboard, SafariView, UnsavedEdit, RefusedSwipe (`SaveGuard`, `ModalSheet`) | 820 |

## Platform services

| iOS | Android |
|---|---|
| APNs + Notification Service Extension (decrypts AES-GCM payload, rewrites text) | FCM **data** messages decrypted in `FirebaseMessagingService`, notification posted by the app; `POST_NOTIFICATIONS` on 13+ |
| Notification categories (Allow / Deny / Reply, `authenticationRequired`) | notification actions to `AnswerReceiver` (`goAsync`, `RemoteInput` for Reply, `setAuthenticationRequired`); the answer goes over the live link or a short-lived connection (`AgentAnswers`, `JobAnswers`, `MacErrand`) |
| Notification content extension (`NotificationContent`: a finished turn's answer as Markdown and its changed files) | `BigTextStyle` text drawn from the same fields (`AnswerText`) |
| ActivityKit Live Activity (Lock Screen, Dynamic Island), updated by `liveactivity` pushes, and started by the Mac's push-to-start when the app wasn't open | one ongoing notification per Mac on the "Agents at work" channel (`LiveNotifier`), requesting promotion to a Live Update (Android 16, `POST_PROMOTED_NOTIFICATIONS`); fed by the live link (`LivePublisher`) and FCM `liveactivity` data messages alike, so the Mac's first push posts it with no start token |
| `NWBrowser` Bonjour `_lpm._tcp` (TXT `id`, `name`, `v`, `rp`, `dev`) | `NsdManager` + `MulticastLock` |
| `NWPathMonitor` | `ConnectivityManager.NetworkCallback` |
| AVFoundation QR scanner | CameraX + ML Kit barcode scanning |
| `lpm` URL scheme (`CFBundleURLTypes`) + `onOpenURL`: the pairing QR read by the Camera | `lpm://pair` `VIEW`/`BROWSABLE` intent filter on `PairLinkActivity`, which forwards it to `MainActivity` as a notification tap is (`CLEAR_TOP` + `SINGLE_TOP`, so a running app gets it in `onNewIntent`) |
| AVSpeechSynthesizer / AVAudioPlayer / Now Playing | `TextToSpeech`, Media3 + `MediaSession`, `mediaPlayback` foreground service |
| SFSafariViewController | Custom Tabs |
| PhotosPicker / camera / fileImporter | Photo Picker, `TakePicture`, `OpenMultipleDocuments` |
| ShareLink / QuickLook / AVKit | `ACTION_SEND` + FileProvider; in-app renderers + Media3 |
| Share extension "Send to lpm" (its own short link, the app group's directory and inbox, the shared keychain) | exported `ShareActivity` for `ACTION_SEND` (`text/*`, `image/*`) and `ACTION_SEND_MULTIPLE` (`image/*`), each share on a short `LpmClient` link of its own; directory and inbox in `filesDir` |
| Swift Charts (Stats) | Compose Canvas |
| Haptics | `HapticFeedback` |
| WidgetKit (Agents widget: app-group file the app and notification extension write, a timeline reading a minute) | Glance (`:feature:widgets`): a file in `filesDir` the live session and FCM write, redrawn by an inexact non-wakeup alarm each minute while a time is counting |
| App Intents (an answer pressed on the Agents widget: `LiveActivityIntent`, or one that opens the app while it locks itself) | `AgentAnswerReceiver`, a broadcast held open while the answer goes to the Mac, or an intent to `MainActivity` (`WidgetAnswerOpener`) |
| WidgetKit (Usage widget: app-group file the app writes while a Mac is live, with each row's windows so the widget keeps the countdowns moving; a timeline entry a minute for an hour) | Glance (`:feature:usage`): a file in `filesDir` the live session writes, redrawn by an inexact non-wakeup alarm each minute while it has rows |
| WidgetKit (Token activity widget: app-group file the app writes after a 30-day `stats` read; its pills run an App Intent in the widget; a timeline entry at midnight) | Glance (`:feature:usage`): a file in `filesDir` the live session writes; the pills run an `ActionCallback`; `updatePeriodMillis` of an hour moves "Today" past midnight |
| `BGAppRefreshTask` `cx.lpm.mobile.prompts` (the prompts kept for a Mac that was away) | `KeptPromptsWorker` (`WorkManager`, once there is a network) |
| `UIApplicationShortcutItem` (the app icon's quick actions, written as the app leaves the screen) | `ShortcutManagerCompat` dynamic shortcuts (`AppShortcutPublisher`), written when the process stops; a pick opens through `PushNotifier.ACTION_OPEN` as a notification tap does |
| WatchConnectivity (`sendMessage` with a reply handler; `updateApplicationContext` for the list) | Wearable Data Layer: `MessageClient.sendRequest` to the node with the `lpm_link_phone` capability, answered by `WatchListenerService` (`onRequest`); the list left as an urgent `DataItem` at `/lpm/glance` for a node with `lpm_link_watch`, read by the watch's `GlanceListenerService`. Both apps declare their capability in `android_wear_capabilities`, which a release build drops without its `tools:keep` in `res/raw/wear_keep.xml` (shrinking ignores one in `res/values`) |
| watchOS app (SwiftUI, `NavigationStack`) | Wear OS app (`:wear`): Compose for Wear OS Material 3, Navigation 3 with `SwipeDismissableSceneStrategy`, Hilt |
| WidgetKit on the watch (`accessoryCircular/Corner/Inline/Rectangular`, a timeline entry for when the list turns old) | `Material3TileService` (tile) and `SuspendingTimelineComplicationDataSourceService` (`SHORT_TEXT`, `LONG_TEXT`), each with an entry for when the list turns old; redrawn by `TileService.getUpdater` and `ComplicationDataSourceUpdateRequester` when the phone's list is news |
| Watch dictation and Scribble in a `TextField` | `RemoteInputIntentHelper.createActionRemoteInputIntent` (voice, handwriting or keyboard) |
| `WKInterfaceDevice` wrist detection (`WristCheck`) | `KeyguardManager.isDeviceSecure` / `isDeviceLocked` |
| Keyboard handling (steady terminal frame, hardware Return sends, no smart punctuation) | `WindowInsets.ime`, `onPreviewKeyEvent`, `KeyboardOptions(autoCorrectEnabled = false)` |
| Embedded Go `LpmTailnet` static lib | `gomobile bind` AAR from a new `tailnet/android` module (own `go.mod` with `replace lpm.cx/tailnet => ..` and `tool golang.org/x/mobile/cmd/gobind`, so the desktop sidecar's module stays clean). Android 11+ blocks netlink, so register a netmon interface getter fed from `ConnectivityManager` (the role `defaultroute_darwin.go` plays on iOS). The `.so` is already 16 KB page-aligned, as Play requires for native code |

Manifest needs: `INTERNET`, `ACCESS_NETWORK_STATE`, `CHANGE_WIFI_MULTICAST_STATE`,
`CAMERA`, `POST_NOTIFICATIONS`, `POST_PROMOTED_NOTIFICATIONS`,
`FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `RECORD_AUDIO`, `FOREGROUND_SERVICE_MICROPHONE` (Catch
up, above); cleartext is not needed (the Mac speaks `wss` with
a pinned self-signed cert).

## Persisted state (same keys)

| iOS | Key | Contents |
|---|---|---|
| Keychain `cx.lpm.mobile` | `device-credential.<localId>` | `{"deviceId","token"}` per Mac |
| Keychain `cx.lpm.mobile` | `cert-pin.<localId>` | lowercase hex SHA-256 of the Mac's leaf cert |
| Keychain `cx.lpm.mobile` | `phone-id` | this install's lowercase UUID, minted once, sent as `phoneId` in every first frame and `unpair` |
| Keychain `cx.lpm.mobile.push` | `push-key` | 32 random bytes, one per phone, registered with every Mac |
| Application Support `saved-macs.json` (Android: `lpm.macs`, `lpm.activeMacId` in Preferences) | `macs`, `active` | saved Macs (`MacRecord` JSON) and the active one. iOS can start the app before the first unlock after a restart, when UserDefaults read as empty; Android can't, as nothing here is `directBootAware` |
| UserDefaults | `lpm.machineImports`, `lpm.machineImportsRevoked` | machine-import ledger, machines that removed this phone |
| UserDefaults | `lpm.push.registered.<localId>` | last acknowledged push registration |
| UserDefaults | `lpm.notify.enabled` / `.waiting` / `.done` / `.error` / `.automation.started` / `.automation.done` / `.automation.error` / `.weeklyRecap` / `.ci` / `.disk` / `.liveActivity` | missing = on, except `automation.started` (off) |
| Android only | `liveActivity.dismissed` | Macs whose agents-at-work card was swiped away, kept off until their agents are done (iOS's system ends a dismissed Live Activity) |
| UserDefaults | `appearanceMode`, `terminalFontSize` (12, 8–24), `terminalTheme` (`claude-dark`), `terminal.view` (`terminal`; missing = conversation) | appearance |
| UserDefaults | `conversation.replyFooter` (a JSON object of only the items turned away from their default, keys sorted: `{"time":false,"tokens":true}`; "" or missing = the defaults, everything shown but tokens and cost) | the buttons and details under every reply (More › Customize Footer…) |
| UserDefaults | `terminal.keyBar` (a JSON array of the bar's keys in order, keys sorted: `[{"key":"command","label":"tests","text":"npm test"},{"key":"esc"}]`, each `key` one of `ctrl`, `esc`, `tab`, `shiftTab`, `ctrlC`, `return`, `ctrlReturn` (shown only in tabs running Claude), `up`, `down`, `left`, `right`, `command`), `terminal.chatReplies` (a JSON array of strings); "" or missing = the default bar and Yes, No, Continue | the key bar as the reader set it up (Settings › Terminal › Edit Keys, or hold a key) |
| UserDefaults | `conversation.view` (`focus`, `normal` or `detailed`; "" or missing = `normal`) | how much of the agent's work chats show, picked in … › View › Chat View |
| UserDefaults | `conversation.seen` (`[terminal, entry]` pairs, the latest tab last, the newest 200 kept; Android: a JSON array string) | where the reader got to in each agent tab's conversation: the "New" divider, and where it opens |
| UserDefaults | `speech.engine`, `speech.voiceId`, `speech.rate` | read aloud |
| UserDefaults | `builtInTailscale.enabled`, `pairing.usesTailscaleApp` | Tailscale |
| UserDefaults | `automation.scheduleOpen`, `automation.setupOpen`, `filePreviewMarkdownSource`, `actionPrimaryLastUsed`, `memoryContinueLastUsed` (project → agent id, a line break, option id: what its memory sessions last continued in), `zoneOpenLayers`, `newTab.lastPick`, `todos.lastAgent`, `todos.lastPlace` (`here`, `copy` or `worktree`; anything else = `here`), `gitReview.wrap` (missing = on), `gitReview.hideWhitespace` (missing = off), `gitReview.commented` (missing = off: the Changes summary says a line can be tapped), `gitReview.pictures` (`sides`, `swipe` or `fade`; missing = `sides`), `codeBlock.wrap` (missing = off: code blocks scroll sideways), `gitMerge.method` (missing = `squash`), `prDrafts` (Mac id, project and branch, a line break between → the pull request's title, description and when they were written; kept 14 days), `prAsDraft` (Mac id and project, a line break between: the projects whose last pull request was opened as a draft; Android keeps them as a map), `projects.sidebarHidden` (missing = shown; only where there's room for two panes), `macUpdate.dismissed.<id>` | UI memory |
| UserDefaults | `lpm.shownMachines`, `lpm.hiddenMachines` (string arrays of saved-machine ids ticked and cleared; one in neither shows when the live Mac lists it, or when the older `lpm.allMachines` was on), `lpm.tips.closed` (a string array; Android keeps both as JSON array strings, like the other lists) | the machines ticked and cleared in the title menu; the tips closed, which Settings › Tips brings back |
| UserDefaults | `lpm.startAnyway` (an object of `<localId>/<project>` to the ids of what it was started without, sorted; Android: a JSON object string) | what Start anyway chose, so the same things don't hold that project back again |
| UserDefaults | `lpm.mergedCopies.dismissed.<localId>` (copy → pull request number; Android: `lpm.mergedCopies.dismissed`, one JSON object string by `<localId>`) | the merged copies "Not now" was said about, asked again for a new pull request |
| UserDefaults | `lpm.listFolds` (an object of `<localId>` to `{<folder id>: true or false}`, true = open; one of the Mac's computers is `m:<slug>`; Android: a JSON object string) | the folders and computers of the projects list opened or closed on this phone, never sent to the Mac; one not in it follows the Mac's own state |
| UserDefaults | `lpm.awayProjects` (an object of `<localId>`, or `<serverId>/<slug>` for one of a Mac's own machines, to `{projects: [{name, label, parentName}], at}`; iOS: JSON data with `at` in seconds since 2001, Android: a JSON object string with `at` in milliseconds) | the projects last seen on each other computer and when, listed dimmed while it is away; removed with the computer |
| Files | `ApplicationSupport/waiting-prompts.json` (Android: `filesDir`) | the prompts kept for Macs that were away, sent within a week; removed with the Mac |
| Files | `Caches/project-lists/<localId>.json`; `ApplicationSupport/tailnet/` (no backup) | offline project list; tailnet state (`noBackupFilesDir`) |
| Files | `Caches/agent-tabs/<localId>/` (`tabs.json`, `<sha256 of the terminal id>.json`) | each project's tab list and each agent tab's last screen, for reading them while the Mac is away; removed with the Mac |
| App group `group.cx.lpm.mobile` | `Library/Caches/agent-answers.json` (Android: `cacheDir`) | the answer each agent tab last ended a turn on, from the live Mac or a finish's push; removed with the Mac |
| App group `group.cx.lpm.mobile` | `token-activity.json` (Android: `filesDir`); UserDefaults `tokenActivity.range` (7, 14 or 30; missing = 7) | the Token activity widget's last 30-day read and the range its pills picked |
| App group `group.cx.lpm.mobile` | `share-directory.json`, `share-inbox/<id>/` (`share.json`, `image-<n>.jpg`) (Android: `filesDir`); UserDefaults `share.mac`, `share.project`, `share.destination`, `share.agent` | the Macs, local projects and agents the share sheet offers, the shares it kept for later, and its last choices |
| App group `group.cx.lpm.mobile` | `agent-widget.json` (Android: `filesDir`); UserDefaults `lpm.widget.locked` (iOS only: Android's widget reads the app lock itself) | the Agents widget's rows, each with the question it can answer, and whether an answer has to unlock the app first |
| App group `group.cx.lpm.mobile` | `usage-widget.json` (Android: `filesDir`) | the Usage widget's rows from the Mac last live, and when the phone last had them |
| Watch UserDefaults | `recentReplies`, `recentInstead` (Android: the watch's `recents` SharedPreferences, JSON string arrays, the last 3) | the words last sent from the watch for a finished turn's Reply and for what a prompt does instead |
| Watch UserDefaults | `recentTalk` (Android: the watch's `recents` SharedPreferences, a JSON array of `{"text","icon"}`, the last 3) | the Talk sentences last run from the watch |
| Watch UserDefaults (app group) | `watchGlance` (Android: the watch's `glance` SharedPreferences, `WatchGlance` JSON) | the last list and agents at work the watch had from the phone and when, for a launch out of reach and for the tile and complication |

## Demo Mode

The only entry is **"No computer nearby? Try the demo"** on the root pairing screen
(`model.enterDemo()`); "Exit" on the "Demo — sample projects" banner, "Exit Demo" in
the Mac menu, or "Add a machine…" leaves it. Nothing persists. `DemoServer` receives
every frame `LpmClient` would send and answers with protocol frames through the normal
inbound path, after `ready` from serverId `demo-mac` / "Demo Mac". The seed:
projects `storefront` (running; web, api running, worker stopped; Terminal 1 + a
scripted Claude session), `api-gateway`, `mobile-app`, folder "Client Work" (`blog`,
`design-system`); git changes on `storefront`; jobs "Nightly tests" and "Weekly
dependency check"; notes, memory, history, Claude and Codex accounts, usage and stats.

Port the server and seed as-is so the same flows see the same data. Seed dates are
relative to now, so a few numbers shift between runs.

## Milestones

Each one: write or extend the parity flows first and make them pass on iOS, then
build Android until the same flows pass there.

| # | Scope | Parity flows |
|---|---|---|
| 0 | Scaffold, toolchain, harness, build-logic, CI (done) | the harness itself (`parity.js`) |
| 1 | `:core:model`, `:core:protocol`, `:core:demo` (iOS golden replay), `:core:data`, `:core:navigation` (done) | — (unit tests against PROTOCOL.md frames and the iOS demo goldens) |
| 2 | Pairing screen, Enter a Code, demo entry/exit (done) | 01, 02, 12–16 |
| 3 | Projects list, project detail, project menu, services (done) | 03–05, 30–34 |
| 4 | Terminal (WebView + shim) and composer (done) | 06, 17 |
| 5 | Automations, Stats, Usage, Settings (done) | 08–11, 35–37, 40–42, 46 |
| 6 | Git review (50–55), Notes and Memory (60–66), Actions (70–76), config editors (80–87), file preview (90–94), Claude accounts and Auto Pull (95–99), speech (100–101), machines and lpm updates (unit and Robolectric tests: Demo Mode has neither) (done) | as listed |
| 7 | Real Mac: OkHttp client + pin, Bonjour, QR, approve-on-Mac, reconnect (done on the emulator against the desktop app: Bonjour, approve-on-Mac, Enter a Code at `10.0.2.2`, services, logs, terminal, Git commit, reconnect after a network drop, a cold start, a Mac restart and backgrounding, and the R8 release build; QR with a real camera and a physical phone still untested) | by hand against an isolated debug desktop app (`.claude/skills/app-review-video/scripts/review.js setup`, port 8792; a code from `remote_start_pairing` through its `eval`) |
| 8 | Push (FCM) (done: `PushRegistrar` registers the FCM installation ID over the live link with `pushToken` and sweeps the other saved Macs; `:core:push` opens the sealed blob, posts it on the channel of its Settings → Notifications kind, withdraws cleared and stale ones, and a tap opens the project, terminal or automation on its Mac. Verified on an emulator signed in to Google, through a local relay: registration, delivery, tap-through, withdrawal. firebase-messaging 26 needs Google Play services 26.12+; an emulator without a Google account gets no FCM ID) | needs the items below |
| 9 | Built-in Tailscale (done: `tailnet/android` bound with gomobile, `DefaultBuiltInTailscale` mirroring iOS — switch, sign-in, restart after the app was frozen, network changes, loopback bridge routing. Verified on a 16 KB-page emulator: signed in, connected, reached a Mac at its tailnet address through the bridge, and sign-out left the tailnet) | `tailnet/android` |

## Decisions

1. **Push: FCM data messages**, the only push channel on Play devices. The payload stays
   the AES-GCM blob iOS decrypts; the app decrypts it and posts the notification on
   channels matching the `lpm.notify.*` toggles. The protocol gets a platform-neutral
   registration (`pushToken` + `platform: "apns" | "fcm"`) beside `apnsToken`, which
   stays for existing iOS clients, and the relay (`website/app/api/push`) gets an FCM
   HTTP v1 sender: a desktop + website + PROTOCOL.md change in milestone 8. Built that
   way: the phone sends `pushToken` with `platform: "fcm"` and no `env`; the desktop
   keeps the token in the device record's `apns_token` beside `push_platform: "fcm"`
   and posts `platform: "fcm"` to the relay, which sends a data-only FCM v1 message
   (Vercel env `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`). The app reads
   `app/google-services.json` (gitignored) into the resource values the google-services
   plugin would write; a build without it runs with no push, and `bundleRelease`
   refuses to build without it.
2. **Play: App Bundle, Play App Signing**, with a separate upload key kept outside the
   repo. Package `cx.lpm.mobile`, the iOS bundle id; it can't change after the first upload.
3. **Demo seed: kept identical by a test, not shared.** `:core:demo` is a line-by-line
   port of `Demo*.swift`, and `IosParityTest` replays a fixed script of some 1,300 frames into it
   and compares every reply with goldens recorded from the iOS demo code itself, compiled
   on a Mac (`core/demo/ios-parity/generate.sh`, needs `swiftc`). A change to
   `Demo*.swift` is ported to `:core:demo` and the goldens regenerated in the same change;
   any difference fails the test. Moving the static seed into shared JSON stays possible
   but isn't needed for parity. Binary sample files live once in `mobile/shared/demo`
   (bundled by iOS as `demo/`, read by `:core:demo` as resources), e.g. the Notes
   attachment `summary-card.png`.
4. **Icon-only controls** (list below) get the same accessible name on both apps in the
   change that ports their screen; iOS gains VoiceOver labels.
5. **Tailscale ABIs: `arm64-v8a` + `x86_64`** (emulators, ChromeOS). Play delivers only
   the device's ABI from the bundle (~21 MB of native code). A 32-bit phone gets no
   `libgojni.so`: the node reports itself unavailable there and every address is dialed
   directly, as with the Tailscale app.
6. **Desktop links**: a Play link joins the App Store one in
   `desktop/frontend/src/mobile/links.ts` at release.

Needs an account:

- **Firebase project** `lpm-link` (Spark plan, no Analytics), Android app `cx.lpm.mobile`.
  Its `google-services.json` goes in `app/` (gitignored). The relay's service-account key
  lives only in Vercel (`FCM_*`, Production).
- **Play Console.** A personal account created after 13 Nov 2023 must run a closed
  test with at least 12 opted-in testers for 14 consecutive days before production;
  organization accounts are exempt. Start the closed test once milestone 3 works.

## Play release

- **Upload key**, made once and kept outside the repo (back it up; Play App Signing holds
  the app signing key, and a lost upload key can be reset in Play Console):
  `keytool -genkeypair -keystore ~/keys/lpm-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000`.
  Then in `~/.gradle/gradle.properties`: `lpmUploadStoreFile`, `lpmUploadStorePassword`,
  `lpmUploadKeyAlias`, `lpmUploadKeyPassword` (CI: `ORG_GRADLE_PROJECT_lpmUpload…`).
- **Watch app**: `./gradlew :wear:bundleRelease` → `wear/build/outputs/bundle/release/wear-release.aab`,
  uploaded to the Wear OS track of the same Play listing (`wear:production`). It shares
  the phone's package and upload key; its `versionCode` is the phone's with `1_000_000`
  added, so the two never collide. `deploy.sh` sets both versions and ships both apps;
  `APPS=wear VERSION_CODE=<phone's code>` sends the watch alone, and `TRACK=internal`
  sends it to `wear:internal`. Its Demo Mode is the phone's: while lpm Link is in Demo Mode the phone
  adds the demo Mac's questions to the list it serves the watch (`DemoAlerts`, iOS
  `WatchDemoItems`), so a reviewer without a Mac can answer one from the wrist. The
  reviewer instructions (App content → Sign in details) have to say to start the demo on
  the phone first. The review also wants the store description to name every surface the
  watch app has: Wear OS, the tile and the complication.
- **Build**: `./gradlew bundleRelease` → `app/build/outputs/bundle/release/app-release.aab`.
  It refuses to run without the upload key or `google-services.json`; `assembleRelease`
  (CI) still builds unsigned. Bump `versionCode` for every upload; `versionName` follows
  iOS's `MARKETING_VERSION`.
- **Foreground services** (Play Console → App content): declare media playback (Read
  aloud, Catch up) and microphone (a voice reply in Catch up, started with the app on
  screen and answered from headphones with the phone locked), each with a short video.
- **Data safety** (matches lpm.cx/privacy): data is encrypted in transit; no account, so
  nothing to delete. Collected, all by Google SDKs, none shared, none for ads:
  - *Device or other IDs* — the FCM installation ID (App functionality, optional: only once
    notifications are allowed) and ML Kit's per-install ID (Analytics).
  - *App info and performance → Diagnostics* — ML Kit's device model, Android version, app
    version and scan timings (Analytics).
  - Photos, files and terminal text go only to the user's own paired computer, never to us.
- **Store listing**: 512 px icon, 1024×500 feature graphic, phone screenshots (Demo Mode,
  as for iOS), privacy policy `https://lpm.cx/privacy`; then add the Play link beside the
  App Store one in `desktop/frontend/src/mobile/links.ts`.

## iOS controls with no accessible name

Flows can't reach these by text until both apps label them the same way (adding
the label on iOS also helps VoiceOver). Done: the composer's send ("Send"), key bar
("Escape", "Tab", "Shift Tab", "Control C", "Return", "Up", "Down", "Left", "Right",
"Hide keyboard"), attachment "Remove",
prompt tab "Close", mention "Preview", history "New folder", the Git review jump
menu ("Jump to file"), per-file "Viewed" (valued On/Off) / "More", the commit
sheet's file rows (named by path, valued Included/Excluded) and the branch sheet's
"New branch", Notes "New Chat", error-banner "Close",
"Attach", "Send", "Remove", "Download", the memory picker's "Preview" eye, a memory
session's "Continue in another agent" and the Commands bar's "New command". Still
unlabeled: composer rewrite run and variant steppers; QR scanner close. The project
"…" menu already reads "More" through SwiftUI's default symbol label.
