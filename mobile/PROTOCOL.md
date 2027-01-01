# lpm mobile ↔ desktop wire protocol (v1)

The desktop server lives in `desktop/frontend/src-tauri/src/remote.rs`. The phone
is a WebSocket client. This document is the contract both sides implement.

## Transport

- `wss://<host>:<port>/` — WebSocket over TLS (`tungstenite` wrapping a `rustls`
  server session; see `desktop/frontend/src-tauri/src/remotetls.rs`). There is
  **no plaintext (`ws://`) fallback** — every accepted socket is wrapped in TLS
  before the WebSocket handshake.
- Default port `8765` (configurable under + above your projects → Phone).
- The server binds every interface (`0.0.0.0`) whenever remote control is on, so
  a paired phone reaches it over the LAN, and away from home over a **Tailscale**
  tailnet (connect to the Mac's tailnet IP); the tailnet and TLS layers simply
  compose. Reaching the port grants nothing by itself: every connection still has
  to pair or authenticate (below).
- **Certificate & pinning.** The Mac presents a single **self-signed** leaf
  certificate (ECDSA P-256, CN `lpm`, ~10-year validity), generated once and
  persisted as PEM next to `remote.json` in `~/.lpm` (`remote-cert.pem` /
  `remote-key.pem`, mode `0600`) — it is **never rotated**. The client does **not**
  use a CA/PKI: it **pins the leaf certificate's SHA-256** (lowercase hex of the
  DER) and refuses any connection whose presented leaf does not match the pinned
  value.
  - **QR pairing:** the pairing QR URL (`lpm://pair?p=<port>&c=<code>&h=<host>…`)
    carries the fingerprint as **`&f=<hex sha256>`**; the phone pins that value up
    front and verifies the leaf against it on the pairing connection. The phone
    also opens this URL from outside the app (the system Camera or any QR reader:
    the `lpm` URL scheme on iOS, an `lpm://pair` intent filter on Android). Since
    any app or page can open a URL, a code that arrives this way is never paired
    on its own: the phone asks first, showing the Mac's address.
  - **Trust-on-first-use:** a device that has no pinned fingerprint yet (paired
    before TLS, or paired by a path without `f=`) pins the leaf SHA-256 it observes
    on its **first successful** pair/auth, then enforces it on every later connect.
  - A fingerprint **mismatch** is treated as a failed/refused connection by the
    client (never silently trusted).
- Every frame is a **text** WebSocket message containing a JSON object with a
  discriminator field `t`. Unknown `t` values are ignored (forward-compatible).
  **Unknown *fields* inside a known frame are ignored too, on both sides** — the
  Mac reads named keys off the decoded object and the phone reads named keys off
  the decoded dictionary, so neither trips over an extra one. That is what makes
  every optional addition below (e.g. `replaces` on `pair`) safe in both
  directions: a newer phone can send it to an older Mac, and a newer Mac never
  requires it from an older phone.

## Discovery (Bonjour/mDNS)

The desktop advertises the WebSocket server over Bonjour so the phone can find it
on the LAN — and, crucially, **re-find a saved Mac whose LAN IP changed** by
matching the stable `serverId` in the TXT record rather than a remembered address.

- **Service type:** `_lpm._tcp.` (`_lpm._tcp.local.`).
- **SRV port:** the effective WebSocket port actually bound (the same port the
  phone connects to — includes the dev instance's port offset).
- **Instance name:** `<serverName> [<first 6 chars of serverId>]`, sanitized and
  truncated to the 63-byte instance-label limit while always keeping the id
  fragment. It exists only to be unique on the wire; the phone shows the `name`
  TXT value, not the instance name.
- **TXT records:**
  - `id` — the full `serverId` UUID (the match key; equals the `serverId` from
    `paired`/`ready`).
  - `name` — the user-visible `serverName` (same value as `paired`/`ready`).
  - `v` — protocol version, currently `"1"`.
  - `rp` — `"1"` when this machine can show a **pair-by-approval** dialog, `"0"`
    when it cannot (a headless host: nobody is at it to tap Allow, so a
    `pairRequest` there is refused on the spot — see
    [Pair by approval](#handshake-first-frame-required-within-20s)). The phone
    should hide the "ask to pair" affordance on a `"0"` record and offer the
    machine's pairing code instead. **Absent** on a desktop that predates the
    key; treat a missing `rp` as `"1"` (every such build is a Mac).
  - `dev` — present and `"1"` **only** on a dev build; absent on release. Lets the
    phone distinguish a dev and a prod instance running on the same Mac (which
    also have distinct `serverId`s and ports).
- **When advertising is active:** whenever the remote server is **running** — it
  listens on every interface while remote control is on (see
  [Transport](#transport)). The record is withdrawn when the server stops or
  can't bind its port, and re-published (with a fresh port/name) whenever a
  config change rebinds the server. Dev and prod instances each advertise their
  own record.

## Handshake (first frame, required within 20s)

The phone sends exactly one of the frames below. Every one of them (`pair`,
`pairRequest`, `auth`, `relay`, `unpair`) also carries `"phoneId": "<uuid>"`:
this install's own id, a lowercase UUID minted once and kept in the Keychain
beside the credentials, never rotated. It names the phone behind any credential,
so a Mac that removed it can refuse it however it arrives. Macs that predate it
ignore the field; the examples leave it out.

**Pair** (first time, using a one-time code from the desktop's QR):
```json
{ "t": "pair", "code": "AB12-CD34", "name": "My iPhone" }
```
`replaces` (**optional**) names a device id this pairing supersedes:
```json
{ "t": "pair", "code": "AB12-CD34", "name": "My iPhone", "replaces": "<uuid>" }
```
The phone sends it when it is **re-pairing** a Mac it already has a credential
for — the "Pair Again" flow it offers after an `unauthorized` reply — passing the
`deviceId` the Mac just rejected. The Mac then drops that record in the same
write that appends the new one, so the phone ends up with exactly one device
record instead of accumulating a ghost per re-pair. Omit it (or send an empty
string) for a first-time pairing; an older phone that never sends it, and an
older Mac that ignores it, both behave exactly as before — the only difference is
that the superseded record stays until it is revoked by hand.

→ on success the server replies and the code is consumed (single use). A phone that
never heard the reply may send the same code again for a minute after: the Mac
knows it by `phoneId` and replaces the credential it missed with a new one. Any
other phone is refused:
```json
{ "t": "paired", "deviceId": "<uuid>", "token": "<base64 bearer token>",
  "serverId": "<uuid>", "serverName": "My MacBook Pro", "platform": "macos",
  "hosts": ["192.168.1.23", "100.101.102.103"] }
```
The phone stores `deviceId` + `token` in the Keychain. `serverId` is this Mac's
stable identity (minted once, persisted in `remote.json`); `serverName` is its
user-visible computer name (from `scutil --get ComputerName`, falling back to the
hostname). Together they let a phone paired with **several Macs** tell them apart
and label each one.

`platform` is the operating system of the machine that answered, spelled as Rust's
`std::env::consts::OS` — `"macos"` for a Mac, `"linux"` for a headless host a Mac
installed lpm on. It rides `paired` **and** `ready` (see below) so a phone learns
it on the pairing and re-learns it on every resume. A phone talking to a Linux
host should not offer what only a Mac has: pair-by-approval, or anything that
assumes someone is sitting in front of the machine. **Absent** from a desktop that
predates the field; treat a missing `platform` as `"macos"`.

`launcher` rides `paired` and `ready`: the port lpm's login helper answers on, or `null` while it's
off (see [Opening lpm again](#opening-lpm-again)). **Absent** from a desktop that
predates it.

`version` is the lpm release the machine runs (`"dev"` for a development build),
and `selfUpdate` is true when the phone may install a newer release there (see
[Updating lpm](#updating-lpm)) — only a release build replaces itself: on macOS, or on
Windows when the lpm installer put it there.
Both ride `paired` **and** `ready`. **Absent** from a desktop that predates them;
treat a missing `selfUpdate` as false.

`features` lists requests this machine answers that an older one silently
ignores, so the phone sends them only where they will get a reply. Today:
`"fileUpload"` — the chunked attach (`uploadBegin` … `uploadDone`, under
[Requests](#requests-phone--desktop-and-their-replies)); `"serviceLogsWatch"` — live service logs
(`serviceLogsWatch` / `serviceLogsUnwatch`); `"serviceRestart"` — `restartService` /
`stopService`, and an ended service reported as `exited`; `"agentAnswers"` — a terminal
agent's answers for the copy key (`answers`); `"sessionAnswers"` — `answers` of a past
session from `agentSessions`; `"agentConversation"` — an agent tab's
conversation as a list (`conversationWatch`, `conversationUnwatch`, `conversationKept`,
`conversationPage`, `conversationDetail`); `"conversationImages"` — the pictures pasted with a prompt in that
list (`conversationImage`); `"conversationAgents"` — a Claude Code subagent's own
conversation, named with `agent` on those requests (An agent's conversation);
`"conversationPins"` — messages pinned in it (`conversationPin`, `conversationUnpin`, and
`until` on `conversationPage`); `"answerVideos"` — videos explaining its answers
(`answerVideo`, `answerVideoRemove`); `"restartTerminal"` — running an ended
terminal again in its tab (`restartTerminal`); `"restartAgent"` — the same for an agent
still running (`running` on `restartTerminal`); `"agentLaunch"` — `agentOptions`, and
`newTerminal` starting an agent; `"agentMode"` — an agent's permission mode: `modes` in
`agentOptions`, `mode` on `newTerminal` and in `conversation` frames, and `setAgentMode`
(An agent's mode); `"chatModel"` — what a chat's agent runs on, and switching it: `chatModel`
and `setChatModel` (An agent's model); `"launchAccount"` — the `account` a `newTerminal`'s agent or a
`runAction` starts on; `"makeDir"` — New Folder… in the folder
picker (`makeDir`); `"terminalTyped"` — `newTerminal` with a command `typed`
at the new shell's prompt; `"agentSessions"` — `agentSessions` and `resumeSession`;
`"chatSearch"` — `chatSearch`; `"takeBack"` — taking back a message Claude Code hasn't read
yet (`takeBack`); `"undoFile"` — undoing one file of a turn (`undoFilePlan`, `undoFile`);
`"actionPrompt"` — `runAction` with a `prompt`; `"gitConflicts"` — `git`'s `merge` and the
requests that work through it (**Merge conflicts**); `"gitChecks"` — a branch's CI
(`gitChecks`, `gitChecksRerun`) and the `ci` notify switch;
`"iconCount"` — the `count` notify switch, how many agents wait in each agent alert and
clear, for the number on the app's icon;
`"gitCommitChecks"` — `gitCommitChecks`, how each recent commit did on CI;
`"copySetup"` — a copy's `setup` on `projects`, `copySetupOutput`, `copySetupMore` and
`stopCopySetup`; `"copyMerge"` — `copyMerge` and `copyMergeInto`, merging a copy's commits
into its original; `"copyPrompts"` — `prompts` on `duplicate`, a task for each copy;
`"gitMerge"` — `gitMergePr`, merging the open pull request, and `merge` on
`gitChecks`' `pr`; `"gitMergeWhenReady"` — `gitMergePrWhenReady` and
`gitMergePrCancel`, the Mac merging once checks pass, `bypass` on `gitMergePr`,
`mergeWatch` and `merge.canBypass` on `gitChecks`, and `gitMergeWatch` frames;
`"runAfter"` — `runAfterList`, `runAfterOptions`, `runAfterArm`, `runAfterCancel` and
`runAfter` frames, an action waiting to run after something else (**Run after**);
`"ciFixLoop"` — `ciFixLoop`, Keep fixing until green, and
`fixLoop` / `fixLoopPrompt` on `gitChecks`; `"gitScanSecrets"` — `gitScanSecrets`, the commit sheet's look
for secrets; `"gitCommitParts"` — `gitFileParts`, and `parts` on `gitCommit`,
`gitScanSecrets` and `gitGenMessage`, a commit of only some of a file's changes; `"gitLastTurn"` — `gitTurnFiles` and
`gitTurnDiffs`, what the last turn an agent took changed; `"envSecrets"` —
`envSecrets`, `envSecretSave`, `onePasswordItems` and `onePasswordFields`, a
service's secrets kept in 1Password or the Mac's Keychain; `"gitBranchDiff"` — `gitBranchFiles` and `gitBranchDiffs`, the
branch's changes since it left its base; `"gitPrDiscussion"` — `gitPrDiscussion`,
the review on the open pull request; `"gitReviewThreads"` — `gitReviewThreads`,
`gitReviewReply` and `gitReviewResolve`, the review comments still open on it;
`"prReview"` — `prReviewRequests`, `prReview`, `prFiles`, `prSubmitReview`,
`prReviewers`, `prSetReviewers` and `prUpdateBranch`, reviewing a teammate's pull
request (GitHub only); `"gitPictures"` — `git` on `fileChunk`, a changed picture
before and after;
`"gitIssues"` — `gitIssues` and `gitIssue`,
the repository's open issues; `"startFromIssue"` — `startFromIssue`, an agent
started on one of them; `"worktreeFrom"` — `from` on `startFromIssue` and on a
`duplicate` that makes worktrees, the branch they start from; `"gitCheckLog"` — `gitCheckLog`, the end of a
failed check's log; `"writeFile"` — `writeFile`, saving an edit to a project file;
`"startCheck"` — `startCheck` and `startFix`, what's missing before a project can
start; `"startCheckService"` — `service` on `startCheck`, the ports one service
needs, and a `deleteService` that stops a running service first;
`"notesPin"` — `notesPinChat`, and `pinned` on a **NoteChat** (see [Notes](#notes));
`"notesSearchOthers"` — `notesSearchOthers`, searching the other projects' notes;
`"notesMentions"` — `notesMentions`, notes with their whole text for the composer's "@" list;
`"lpmSkillAgentUse"` — `agentsCanUse` on an **LpmCommand** and in `lpmCommandSave`;
`"lpmSkillChanges"` — `lpmSkillChanges`, what a skill's update would change (see
[lpm skills](#lpm-skills));
`"memorySearch"` — `memorySearch`, searching the text of the sessions (see [Session memory](#session-memory));
`"talk"` — `talkPlan` and `talkRun`, a spoken or typed request turned into a plan
to approve (see [Talk](#talk));
`"todos"` — `todos`, `todoAdd`, `todoUpdate`, `todoMove`, `todoRemove` and `todoRun`,
and the `todos` push (see [To-dos](#to-dos)); `"todosNextOn"` — `nextOn` on `todoAdd`
and `todoUpdate`, the day a to-do waits for; `"todoRunInTab"` — `tab` on `todoRun`;
`"todoRunOpenTab"` — `"where": "tab"` on `todoRun`, a to-do put in an open tab's prompt box;
`"todoResult"` — `todoResult`, what a finished to-do's run left;
`"serviceProfiles"` — `profiles` on `saveService`, the profiles a service starts with;
`"mergedCopies"` — `mergedCopies` and `remove`'s `names`, the offer to remove copies
whose pull request has merged; `"queuedPrompts"` — `queued`, `queuePrompt`, `queuedSendNow` and `queuedRemove`, and the
`queued` push (see [Queued prompts](#queued-prompts)); not offered by a headless host;
`"historyRestore"` — `historyRestore`, Undo of a deleted message, `deleted` in
`historyDelete`'s answer, and `draft` on `historyAdd`, `historySaveDraft` and `queuePrompt`;
`"historyRenameFolder"` — `historyRenameFolder`, a new name for a folder of prompts;
`"projectAbout"` — `setProjectAbout` and `duplicate`'s `abouts`; `"linkIcon"` —
`linkIcon`, a site's icon for the About links on project rows;
`"generateApproval"` — `generateRequests` and `answerGenerate`, and the
`generateRequests` push (see [Images and speech](#images-and-speech));
`"signinApproval"` — `signinRequests` and `answerSignin`, and the `signinRequests`
push (see [Signing in to websites](#signing-in-to-websites));
`"signinStop"` — `stopSignins` (see [Signing in to websites](#signing-in-to-websites));
`"tabShare"` — `tabShares`, `shareTab` and `shareEdit`, and the `tabShares` and
`shareTyped` pushes (see [Sharing a tab with someone](#sharing-a-tab-with-someone));
`"listDir"` — browsing a project's folders (`listDir`); `"locatePath"` — where a path
typed into Go to file leads (`locatePath`); the last five under
[Agent tabs and files](#agent-tabs-and-files); `"tabMenu"` — `forkTerminal`,
`forkTerminalCopy`, `titleTerminal` and `closeOtherTerminals`; `"moveTab"` —
`moveTerminal`; `"continueInAgent"` — `continueInAgent` and each Terminal's
`canContinueIn`; `"closeWhenDone"` — `whenDone` on `closeTerminal` and
`closeOtherTerminals`, `keepTerminal`, and each Terminal's `closesWhenDone`; `"revealTab"` —
`revealTerminal` and the `openTab` push (see [Show on the Mac, open on the
phone](#show-on-the-mac-open-on-the-phone)); `"tabAccount"` —
`switchTerminalAccount`, and each Terminal's `canSwitchAccount`, `claudeAccount`,
`switchingTo` and `switchedFrom`; `"limitWays"` — `continueWithModel` and
`continueAtReset`, and `switchTo`, `continueAt` and `continues` on a Terminal's
`limitStop` (see LimitStop); not offered by a headless host; `"weeklyRecap"` — the
desktop's weekly recap card (`weeklyRecap`); `"recapMonth"` — `weeklyRecap` with
`period: "month"`; `"agentArchive"` — seen agents
(`seenEntries`, `seen`, `seenAgentsShown`) and `archiveStatus`, `markStatusSeen` and
`markStatusUnread` (see [Seen and archived agents](#seen-and-archived-agents)); `"finishPaused"` —
`finishPaused`, Mark as finished on a paused agent; `"pauseJobs"` — `pauseJobs` and
`resumeJobs`, every automation paused at once; `"skipJobRun"` — `skipJobRun`, one run of an
automation left out; `"mailPreview"` — `mailPreview`, the recent emails that would have
started an automation; `"jobSkills"` — a job's `run.prompt` may be `/name args` for one of
the user's [lpm commands](#lpm-commands), which the Mac fills in on each run: the editor
lists them under a "/" that starts the prompt, from `lpmCommands` for the job's project, or
for `""` when it runs in several or none; `"codexAccounts"` —
`codexAccounts` and `setCodexAccount`; `"allowClaudeAccount"` — `allow` on
`setClaudeAccount`, an organization's account allowed to take turns; `"limitReminders"` —
`limitReminders`, `setLimitReminder` and `clearLimitReminder` (see
[Limit reminders](#limit-reminders)); `"tellWhen"` — `tellWhen`, `tellWhenCancel` and
`tellWhenList`, the `terminalRun`, `tellWhens` and `tellWhenDone` frames, and the
`tellWhen` push (see [Tell me when it finishes](#tell-me-when-it-finishes)), never on a
`relay` connection; `"wake"` — waking another paired machine (`wake`, see
[Waking a sleeping Mac](#waking-a-sleeping-mac)); `"projectPins"` — `pins` on every sidebar
reply and `sidebarPin` (see [Sidebar folder ops](#sidebar-folder-ops)); `"gitHistory"` —
`gitHistory`, `gitCommitFiles` and `gitCommitPatch` (see [Commit history](#commit-history));
`"gitHistorySearch"` — `gitHistorySearch`; `"gitBranchPulls"` — `gitBranchPulls`, each branch's
pull request; `"gitBranchIssue"` — `issue` on `gitCreateBranch`;
`"keepAwake"` — `keepAwake` and `keepAwakeSet`, and the `keepAwake` push (see
[Keep awake](#keep-awake)); `"power"` — `power`, `lockScreen`, `sleepNow` and
`sleepWhenIdle`, and the `power` push (see [Lock or sleep](#lock-or-sleep)); `"dictation"` — `dictateStart`, `dictateAudio`, `dictateStop`
and `dictateCancel` (see [Dictation](#dictation)), offered only while an installed
VoiceToText takes audio from other apps, so unlike the rest it depends on the machine
as well as the build.
Rides `paired` **and** `ready`;
**absent** from a desktop that predates it, which means none.

`hosts` (**optional**) is the Mac's current candidate address list, most-preferred
first — the same LAN-then-Tailscale list the pairing QR's repeated `h=` params
carry (the Tailscale entry only while that toggle is on and a tailnet interface
is up). It is **omitted** when the Mac has nothing usable to advertise (the QR's
loopback fallback is never sent here). The phone **merges** these into the saved
record for the frame's `serverId` — never replaces the list, and never applies
them to any other Mac — so a phone paired by approval (no QR) still learns the
Tailscale address, and an address that changed after pairing reaches every phone
on its next connect. Older apps ignore the unknown field.

`wake` (**optional**, `ready` only) lists the network cards the Mac can be woken
through: `[{ "mac": "3a:07:2a:86:ff:1c", "ip": "192.168.1.23", "broadcast": "192.168.1.255" }…]`
— the card's hardware address as its network knows it, its private IPv4 address and
that network's broadcast address. Absent when the Mac knows none (Windows, or a Mac
that hides its hardware addresses from lpm). The phone saves it on the record for the
frame's `serverId`, replacing what it had, and uses it to wake the Mac later (see
[Waking a sleeping Mac](#waking-a-sleeping-mac)).

The code is **single use and expires 10 minutes** after the Phone screen arms it; the
desktop clears an expired code rather than leaving it redeemable in
`remote.json`. On rejection:
```json
{ "t": "error", "error": "pairing rejected" }
{ "t": "error", "error": "pairing unavailable" }
```
`pairing rejected` means the **code** was wrong, already used, or expired — ask
the Mac for a fresh one (a wrong-code decline is also delayed ~500ms, and the
connection closes after it, which bounds guessing). `pairing unavailable` means
the code was fine but the Mac **could not save** the new device (`remote.json`
is unreadable, or another writer holds it), so a fresh code won't help either;
lpm on the Mac shows what to fix. Both end the attempt and the connection. The
strings stay readable sentences on purpose: a phone that predates
`pairing unavailable` passes unknown error text straight to the user, so it
still reads as an explanation rather than a code.

`{ "t": "error", "error": "revoked" }` answers a `pair` whose code another Mac
armed for this phone (`machinePair`) when the user removed this phone on this
Mac. The phone stops adding the machine on its own and says it must be paired
on that Mac itself (nearby, QR or a code armed there), which clears the removal.

**Pair by approval** (first time, no typed code — for a phone that found this Mac
via [Discovery](#discovery-bonjourmdns) and asks the user to approve on the Mac):
```json
{ "t": "pairRequest", "name": "My iPhone" }
```
It accepts the same **optional** `replaces` key as `pair`, with the same meaning
(`{ "t": "pairRequest", "name": "My iPhone", "replaces": "<uuid>" }`) — this is
the path the "Pair Again" flow takes for a Mac found on the LAN.

The server replies immediately with one of:
```json
{ "t": "pairPending", "matchCode": "1234" }
{ "t": "pairDenied", "reason": "busy" }
{ "t": "pairDenied", "reason": "declined", "message": "<why, in a sentence>" }
```
`pairPending` means the Mac is now showing an approval dialog; `matchCode` is 4
random digits the Mac displays and the phone should show too, so the user can
confirm the same device (the phone never sends it back — a human compares them).
`busy` means another request is already pending or one was shown too recently
(the Mac spaces prompts out) — the phone may retry shortly.

An immediate `declined` means this machine cannot present the dialog at all — a
headless host has nobody at it to tap Allow — and it carries an **optional**
`message`, a sentence to show the user pointing them at the machine's pairing
code instead. It is `declined` rather than a new reason so a phone that predates
the field still reads it as the terminal refusal it is. This is the same thing
the `rp` TXT key advertises ahead of time, so a phone that reads `rp` should
never get here.

Then, within a 30-second window, exactly one of:
```json
{ "t": "paired", "deviceId": "<uuid>", "token": "<base64 bearer token>",
  "serverId": "<uuid>", "serverName": "My MacBook Pro", "platform": "macos",
  "hosts": ["192.168.1.23", "100.101.102.103"] }
{ "t": "pairDenied", "reason": "declined" }
{ "t": "pairDenied", "reason": "timeout" }
```
`paired` (user tapped Allow) is byte-for-byte the same shape and meaning as the
code-based `paired` above — same token/device minting, same optional `hosts`
(this path had no QR, so it is how an approval-paired phone learns the Mac's
Tailscale address at all), same post-pairing behavior. `declined` (user tapped Deny) and `timeout` (30s elapsed with no
decision) are terminal; the server then closes the connection. If the phone
disconnects while pending, the Mac cancels the request and dismisses its dialog.

**Auth** (every subsequent connect):
```json
{ "t": "auth", "deviceId": "<uuid>", "token": "<base64 bearer token>", "active": false? }
```
→ `{ "t": "ready", "serverId": "<uuid>", "serverName": "My MacBook Pro",
"platform": "macos", "version": "0.6.10", "selfUpdate": true,
"features": ["fileUpload", "serviceLogsWatch", "agentAnswers"], "hosts": ["192.168.1.23", "100.101.102.103"] }`
on success, or `{ "t": "error", "error": "unauthorized" }`. `serverId` and
`serverName` are the same stable identity + computer name returned by `paired`,
re-sent on every resume so a phone paired with multiple Macs keeps them labeled
and can route each connection to the right Mac. `platform` is the same OS name as
on `paired`, re-sent for the same reason — a phone that paired before the field
existed learns it on its next connect. `hosts` is the same optional
candidate address list as on `paired` (merge into this `serverId`'s saved
record; omitted when the Mac has nothing usable to advertise) — re-sent on every
resume so a LAN or Tailscale address that changed since pairing propagates
without re-pairing.

`active: false` (**optional**, omitted while the app is on screen) says the app is
away: an answer from a notification, a share, or an app woken by a push. The phone
then never counts as on screen, not even until its `presence` arrives, so no alert is
held back from it. A server that predates it ignores the field, so the phone still
sends `presence` after `ready`.

The server stores only `sha256(token)`; the raw token never leaves the phone
after pairing. Revoking a device on the desktop (+ above your projects → Phone)
deletes its hash and drops any live connection.

Before checking the token the Mac **re-reads the paired-device list from
`remote.json`** (at most once a second, and only the device list — never the
server settings). A read that *fails* doesn't spend that second: it is retried
after a much shorter floor, so a momentary failure can't turn away, for a whole
second, phones this Mac would otherwise accept — while a file that stays damaged
still isn't re-read on every frame.

A device paired or revoked by another lpm instance sharing the same config is
therefore honoured immediately, without restarting either build: the running
process accepts a phone the other one just paired, and stops accepting one it
just revoked.

Already-authed connections get the same refresh every few seconds, so a revoke
reaches a phone that is **already connected** — its socket is dropped mid-session
rather than surviving until it next reconnects. This refresh is best-effort: if
another writer holds the file it is skipped and retried on the next pass, so it
never delays terminal output.

`unauthorized` means the Mac holds **no record** for this `deviceId`/token —
revoked, or the app's data was reset. Retrying the same credential can never
succeed, so the phone stops reconnecting and offers to pair again (sending
`replaces` with the dead `deviceId`, above) rather than looping.

`{ "t": "error", "error": "revoked" }` instead means the Mac removed **this
phone** (Revoke under the desktop's + above your projects → Phone, or
`lpm mobile revoke`, remembered by
`phoneId`). The Mac sends it at `auth`, and to a phone connected at that
moment just before it closes the socket. The phone removes the Mac from its own
list, as if the user had removed it there, but sends no `unpair`, and says once
that the Mac removed it. A removed Mac that a phone opened through another Mac
goes alone; a direct one takes the machines opened through it with it.

**Relay** (instead of `auth`, to open one of the Mac's
[machines](#machines-this-mac-connects-to) without pairing with it):
```json
{ "t": "relay", "deviceId": "<uuid>", "token": "<base64 bearer token>", "slug": "<machine slug>" }
```
The credential is this Mac's, checked exactly as for `auth`; `slug` names the
machine in the `machines` reply. The Mac carries the connection on over its own
link to that machine, and from there on the machine answers as itself: its
`ready` (with its own `serverId`, `serverName`, `platform`, `version`, `features`,
and no `hosts`), then every request and push exactly as on a direct connection,
in the same order. The machine knows the phone by the `deviceId` it has on this
Mac, so a terminal's `owner` still names this phone. Its push notifications
don't reach a phone that way — `apnsToken` and `pushToken` belong to Macs the
phone is paired with — and the machine's own phone server can be off.

Failures, each followed by the Mac closing the connection:
`{ "t": "error", "error": "unauthorized" }` as for `auth`;
`{ "t": "error", "error": "revoked" }` — the machine removed this phone
(by `phoneId`), sent as the first frame of the carried session; the phone stops
retrying and offers pairing on that machine itself, as for a `pair` refused the
same way;
`{ "t": "error", "error": "relay-offline" }` — the Mac isn't connected to the
machine right now (retry with backoff); `{ "t": "error", "error":
"relay-unsupported" }` — the machine's lpm predates relayed phones. A relayed
connection also ends when the Mac loses its link to the machine. The machine
says `bye` when it sleeps or quits, but not when its own phone server is turned
off — that doesn't end a relayed connection. A Mac that predates `relay` closes
the connection without a reply; the phone only relays to a machine marked
`relay: true`.

**Unpair** (instead of `auth`, when the user removes this Mac from the phone):
```json
{ "t": "unpair", "deviceId": "<uuid>", "token": "<base64 bearer token>" }
```
The credential is checked exactly as for `auth`. On a match the Mac deletes the
device's record — as Revoke on the desktop does, dropping any live
connection for it and its push registration — replies `{ "t": "unpaired" }` and
closes; an open Phone screen refreshes its device list. A credential with no
record gets `{ "t": "error", "error": "unauthorized" }`, and a Mac that can't
save the removal (`remote.json` unreadable or held by another writer) answers
`{ "t": "error", "error": "unpair unavailable" }` and keeps the record.

The phone sends it on a short-lived connection of its own, on the pinned
certificate only, and drops its own credential either way: removal never waits
for the Mac. A Mac that is off or unreachable, that answers `unpair unavailable`,
or that predates `unpair` and closes without a reply, stays in the phone's
pending list. That list is kept with the credentials (the iOS Keychain, sealed
on Android). The phone tries again at launch and each time it comes to the
foreground, for 30 days. `unpaired` or an `unauthorized` reply settles it. A machine opened [through another Mac](#machines-this-mac-connects-to)
holds no credential of its own, so removing it sends nothing.

## Requests (phone → desktop) and their replies

| Request | Reply |
|---|---|
| `{ "t": "projects" }` | `{ "t": "projects", "projects": [ProjectInfo…], "workStatuses": [CustomWorkStatus…], "workStatusOrder": ["<status key>"…], "autoPullMode": "off"\|"chosen"\|"all", "seenAgentsShown": N, "keepFinishedAgents": bool, "videoQuality": "low"\|"normal"\|"high"\|null }` — `seenAgentsShown` and `keepFinishedAgents` (only when `features` has `"agentArchive"`) are the Mac's Settings › Agents › In the sidebar › Seen agents per project (1–10, 5 by default) and Keep finished agents until archived (on by default; see [Seen and archived agents](#seen-and-archived-agents)). `videoQuality` is the Mac's Video settings › Default quality, which a new video starts with: the phone offers it first when it asks about a video of an answer, and adds ` --quality low` or `high` to a prompt it sends as a video. It is null, and missing from an older Mac, where videos can't be asked for one, and the phone then offers none. `workStatuses` is the user's own work-status palette (`{ label, emoji, withNote? }` each), and `workStatusOrder` the order the Status menu was dragged into (each entry a status key: a built-in state, or `custom:<label>`). Both live in the Mac's `~/.lpm/statuses.json` (as `custom` and `order`; the wire names predate that file). `workStatuses` always starts with the five shipped statuses (Review, Ready, Waiting, Needs decision, Paused), then the user's own additions; `workStatusOrder` is `[]` until the user reorders the menu. The phone lists its three built-in states (In progress / Blocked / Done) plus that list, sorted by the order (its own default order when that is empty), and assumes the five shipped statuses when a Mac too old to send `workStatuses` omits the key. `autoPullMode` is the Mac's Settings › Git › Auto pull: `off` (never), `chosen` (only projects set to On), `all` (every project not set to Off); a missing or unknown value reads as `off`. A project's effective auto pull is: off when the mode is `off`; else its own `autoPull` when set; else, for a duplicate or worktree, its parent's `autoPull` when set; else on only in `all`. |
| `{ "t": "stats", "days": N, "machine": "all"\|"local"\|slug?, "fresh": bool? }` | `{ "t": "stats", "ok": true, "machine": "…", "stats": AgentUsageStats, "machines": [UsageMachine] }` / `{ "ok": false, "error": "…", "machine": "…" }` — agent token-usage stats for the last `N` days (`0` = all time), i.e. the desktop Stats page. `machine` picks whose: `"local"` (the default when absent, which is all an older Mac answers) this Mac's own, a paired computer's `slug` that computer's, read over the Mac's peer link, or `"all"` every connected computer's added together (a project, model or day they share is one row; `recentSessions` then carry `machine`). A computer that is offline or fails is left out of `"all"` and marked in `machines`; picking it alone fails the request. Each computer keeps a read for a minute, so switching computers after `"all"` answers at once; `fresh: true` (pull to refresh) scans again, as does any request without `machine`. The Mac scans Claude Code / Codex session-history files (usage metadata only — no prompts or responses), so it runs off this connection's read loop and the reply arrives **asynchronously** (later than a fast request sent after it). SSH projects are excluded. The usage rows under the projects list ask for `days: 1` with no `machine` (today's spend on this Mac, as the desktop sidebar does) while the list is showing — at most every 30 seconds and every 3 minutes at rest — and tell the two apart from the Stats screen's by the `days` and `machine` the reply echoes. When the period on the Stats screen has no usage (`totals.totalTokens` 0), the phone asks for the longer ones in turn (7, 30, then 0) until one has some, to say whether earlier days are there and open that period |
| `{ "t": "weeklyRecap", "week": "last"\|"this", "period": "week"\|"month"?, "fresh": bool? }` | `{ "t": "weeklyRecap", "ok": true, "week": "last"\|"this", "period": "week"\|"month", "recap": WeeklyRecap }` / `{ "t": "weeklyRecap", "ok": false, "week": "…", "period": "…", "error": "…" }` — the desktop's weekly recap ("My agents' week", or "My agents' month"): last week (the default) or this week so far, Monday to Sunday by the **Mac's** calendar, or with `period: "month"` last or this calendar month, added up over this Mac and every connected computer as the desktop's own card is. `period` defaults to `"week"`; send `"month"` only when `features` has `"recapMonth"`, since an older Mac ignores it and answers with a week and no `period`. Reads the agents' history and the user's commits, so it runs off the read loop and the reply arrives **asynchronously**; the Mac keeps a week's read for ten minutes, or until a paired computer that was offline for it connects, and `fresh: true` (pull to refresh) reads again. The phone draws the card itself from `recap` with the desktop's rules (see **WeeklyRecap**) and shares it as an image; no project name goes on the card. Only when `features` has `"weeklyRecap"` |
| `{ "t": "limits" }` | `{ "t": "limits", "ok": true, "limits": AgentLimits, "claudeEnabled": bool, "now": unix MILLIS }` / `{ "ok": false, "error": "…" }` — the agent plan-usage meters (the desktop Usage page): how much of each tool's 5-hour and weekly window is used. Answered inline from an in-memory store, so it is fast and ordered. `claudeEnabled` is false when Claude reporting has not been switched on for this Mac — the phone must show "off on this Mac" rather than an empty spinner, because an off Mac never reports Claude windows at all. Codex needs no opt-in. `now` is the Mac's own clock when it built the frame; it anchors `updatedAt`, which the Mac stamps, and not `resetsAt`, which comes from the tool's own servers (see AgentLimits below) |
| `{ "t": "ttsSpeak", "reqId": "<uuid>", "text": "…" }` | `{ "t": "ttsSpeak", "reqId": "<uuid>", "ok": true, "format": "aac"\|"mp3"\|"wav", "audio": "<base64>" }` / `{ "ok": false, "error": "…" }` — synthesizes `text` with the voice picked in the Mac's Settings › Text to Speech (Phonon, which speaks on the Mac itself, or an OpenAI or Google model and voice; its OpenAI voice when Text to Speech uses Kokoro) and returns the whole clip as base64. `format` names it: `aac` from OpenAI's speech models and, on a Mac, Gemini, OpenAI Realtime and Phonon; `mp3` from Google Cloud voices; `wav` from Gemini, Realtime and Phonon on a Linux or Windows host, at half the rate when it's over three minutes long. A clip too long for one message (16 MiB) is answered with `ok: false`. Both players read the format from the bytes. Slow (a network round trip per chunk, and long text is split across several), so the reply arrives on the out-queue rather than in order; `reqId` lets the phone drop the answer to a request it has already superseded. Requires that voice's key (OpenAI, Google Gemini or Google Cloud) saved on the Mac, or Phonon installed there — without it the reply is `ok: false`. |
| `{ "t": "jobs", "issueEvents"?: true }` | `{ "t": "jobs", "ok": true, "jobs": [JobInfo…], "defaultAgent"?: "<id>", "missingAgents"?: ["<id>"…] }` / `{ "ok": false, "error": "…" }` — every automation across local projects. A phone that words `issueLabeled` and `issueAssigned` events says so with `issueEvents`; one that doesn't gets such an automation's `schedule` as `{ "mode": "cron", "cron": "<its words>" }`, the only schedule it shows as written, since it would call any event it doesn't know an agent finishing. `defaultAgent` is the agent an AI prompt automation that names none runs with here ("claude", "codex", "gemini" or "opencode"), so the editor can show "Default · Codex" and hold `access: "read"` back from OpenCode, which always runs with full access; an older Mac leaves it out. `missingAgents` are the ones of those four that aren't installed here, whose runs can't start |
| `{ "t": "jobHistory", "project": "<name>", "jobId": "<id>" }` | `{ "t": "jobHistory", "project": "<name>", "jobId": "<id>", "ok": true, "entries": [JobHistoryEntry…] }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "jobLiveOutput", "project": "<name>", "jobId": "<id>" }` | `{ "t": "jobLiveOutput", "project": "<name>", "jobId": "<id>", "ok": true, "live": { "startedAt": N, "text": "…" }\|null }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "runJob", "project": "<name>", "jobId": "<id>" }` | `{ "t": "runJob", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "stopJob", "project": "<name>", "jobId": "<id>" }` | `{ "t": "stopJob", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "takeOverJob", "project": "<name>", "jobId": "<id>" }` | `{ "t": "takeOverJob", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — for a job whose row has `takeOverIn`, which is the `project` to send: stops the run and carries its conversation on in a new terminal tab of the project it worked in (`runningIn`, else that project), which the Mac's window opens and selects. The reply comes once the run has stopped, within a few seconds. Refused when no window is open on the Mac, while the run hasn't started its conversation yet, or when the run still hasn't stopped after 15 seconds (its conversation is then in Resume session) |
| `{ "t": "continueJobRun", "project": "<name>", "jobId": "<id>", "at": N }` | `{ "t": "continueJobRun", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — for a finished run whose last entry (`at`) has `terminalIn`: resumes its conversation in a new terminal tab of that project, which the Mac's window opens and selects. The run stays in the history. Refused when no window is open on the Mac, or when the conversation or its copy is gone |
| `{ "t": "pauseJobs", "until"?: N }` | `{ "t": "pauseJobs", "ok": true }` / `{ "ok": false, "error": "…" }` — only when `features` has `"pauseJobs"`: nothing starts by schedule or event on this Mac until `until` (unix seconds), or until `resumeJobs` when it is left out. Runs going carry on, and one that comes due meanwhile is skipped. Pushes `jobs-changed` |
| `{ "t": "resumeJobs" }` | `{ "t": "resumeJobs", "ok": true }` / `{ "ok": false, "error": "…" }` — ends the pause. Pushes `jobs-changed` |
| `{ "t": "mailPreview", "project": "<name>", "jobId": "<id>" }` | `{ "t": "mailPreview", "project": "<name>", "jobId": "<id>", "ok": true, "mail": { "count": N, "emails": [{ "from", "subject", "at": unix MILLIS }], "unchecked": [string] } \| null }` / `{ "ok": false, "error": "…" }` — only when `features` has `"mailPreview"`, for a job whose schedule is `on: "mailReceived"`: the inbox emails of the last 30 days its `search` finds in its `account`, asked of Gmail by the computer the job runs on, which takes a few seconds. `emails` are the newest three, newest first; `unchecked` names the accounts that couldn't be searched; `mail` is null for a job no email starts. Mail stays unread. The editor asks once as it opens and lists them under the schedule |
| `{ "t": "skipJobRun", "project": "<name>", "jobId": "<id>", "skip": bool, "seen"?: N }` | `{ "t": "skipJobRun", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — only when `features` has `"skipJobRun"`: leaves out the job's next run there while it stays on, or with `skip: false` puts it back while it's still ahead. `seen` is the `nextFireAt` the phone shows: refused when that run has started since, and for a job that is off or has no run coming. Send it for each of `targets`, as `setJobEnabled`. Pushes `jobs-changed` |
| `{ "t": "setJobEnabled", "project": "<name>", "jobId": "<id>", "enabled": bool }` | `{ "t": "setJobEnabled", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "markJobSeen", "project": "<name>", "jobId": "<id>", "at": N? }` | `{ "t": "markJobSeen", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — mark this automation's runs read up to `at`, the entry the phone opened, leaving anything newer unread; omit `at` to read all of it. The watermark only moves forward, so opening an older run can't un-read newer ones. Read state is per project/job pair and shared with the desktop, so a job spanning several projects needs one call per entry in `targets`. Pushes `jobs-changed` |
| `{ "t": "markAllJobsSeen" }` | `{ "t": "markAllJobsSeen", "ok": true }` / `{ "ok": false, "error": "…" }` — mark every automation read. Pushes `jobs-changed` |
| `{ "t": "sendJobFollowup", "project": "<name>", "jobId": "<id>", "at": N, "message": "…", "agent": "…", "model": "…", "effort": "…" }` | `{ "t": "sendJobFollowup", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — continues the conversation containing history entry `at`; empty agent/model/effort use the automation's settings. A conversation waiting on a question (an entry with an open `JobAsk`) takes the message as the answer, in the user's own words |
| `{ "t": "answerJobQuestion", "project": "<name>", "jobId": "<id>", "askId": "<ask id>", "answers": { "<question id>": true\|false\|["<label>"…]\|"<text>" } }` | `{ "t": "answerJobQuestion", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — answers the question the automation is waiting on (`JobInfo.ask`; `project` is `ask.project`). One answer per question id: a bool for `confirm`, the picked option labels for `choice` (with `other`, a label may be the user's own words), text for `text` and any type the phone doesn't know. Optional questions may be left out. The first answer from any device wins; a later one fails with a message saying so. An agent run resumes with the answer; a command run that was waiting carries on. Pushes `jobs-changed` |
| `{ "t": "dismissJobQuestion", "project": "<name>", "jobId": "<id>", "askId": "<ask id>" }` | `{ "t": "dismissJobQuestion", "project": "<name>", "jobId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — drops the question unanswered: an agent run stays where it stopped, a waiting command hears that no answer is coming. Pushes `jobs-changed` |
| `{ "t": "jobConfig", "project": "<name>", "jobId": "<id>", "source": "project"\|"repo"\|"global" }` | `{ "t": "jobConfig", "project": "<name>", "jobId": "<id>", "ok": true, "job": { …raw YAML body… } }` / `{ "ok": false, "error": "…" }` — the stored job body (`label`/`emoji`/`schedule`/`check`/`duplicate`/`run`/`projects`) read from `source`'s layer file, so the phone editor can seed an edit. Mirrors the desktop's readJobPayloadFrom |
| `{ "t": "saveJob", "id": "<id>", "source": "project"\|"repo"\|"global", "project": "<name>", "job": { …body… } }` | `{ "t": "saveJob", "ok": true, "id": "<id>" }` / `{ "ok": false, "id": "<id>", "error": "…" }` — write `job` to `jobs.<id>` in `source`'s layer file (create if new, overwrite if it exists). A new job's `id` is a fresh slug the phone derives from the label, uniquified against every visible job id so it never shadows another job's saved history; editing reuses the job's own id. An empty `id` is rejected. `job` is the full YAML body (same shape the desktop's buildJobPayload writes): `label`, optional `emoji`, `schedule` (`{ manual: true }` \| `{ every: "30m"\|"6h"\|"2d" }` — the interval floor is 5 minutes \| `{ at: "09:00", days?: [mon…] }`; a schedule the phone has no controls for — a cron line, an event's `{ on, branches?, services?, from?, atMost? }`, several times a day and the like — is written back exactly as `jobConfig` read it), optional `check`, optional `verify` (a shell command run after the run finishes, deciding whether it is reported as done or as needing a look; rejected on `action` jobs, which lpm hands off without waiting), optional `onAnswer` (a shell command run when a keyed question is answered; the phone has no control for it and leaves it out, which keeps the job's own), optional `duplicate` (`true` for a plain copy with default options, or `{ mode?: "copy"\|"worktree", pullLatest?, reinstallDeps?, excludeUncommitted? }` — **write back every key you read**, since the body replaces the job's whole mapping), `run` (`{ action }` \| `{ cmd }` \| `{ prompt, agent?, model?, effort?, access?: "read" }`), and — global-layer jobs only — `projects` (the "runs in" list; `[]` = standalone, omitted = every project), and optional `machines` (the computers that may run it, best first: hostIds, `"this"` for this Mac, a paired computer's name, and `"any"` last for any other computer that's on; `[]` = every computer that has it). A body without `machines` keeps the job's own, and a new job without one runs on this Mac only. New jobs use `source: "global"`. Writes off the read loop; on success the desktop's Jobs views refresh and a `jobs-changed` push goes to phones. The scheduler validates on its next read, so a bad body surfaces as an invalid row, not an error here |
| `{ "t": "deleteJob", "id": "<id>", "source": "project"\|"repo"\|"global", "project": "<name>", "deleteCopies": bool }` | `{ "t": "deleteJob", "ok": true, "id": "<id>" }` / `{ "ok": false, "id": "<id>", "error": "…" }` — remove the job from `source`'s layer file and forget its saved state (run history, pause override); `deleteCopies` also tears down the duplicates its runs left behind. A run still going is stopped; with `deleteCopies` the call is refused until it ends, or while a copy has work found nowhere else (the `error` names it), and nothing is removed. Writes off the read loop; refreshes desktop + pushes `jobs-changed` like `saveJob` |
| `{ "t": "terminals", "project": "<name>" }` | `{ "t": "terminals", "project": "<name>", "terminals": [Terminal…] }` — a project the Mac hasn't shown since lpm started has its saved tabs restored first (off screen), so the reply can take a few seconds |
| `{ "t": "slash", "id": "<termId>", "project": "<name>" }` | `{ "t": "slash", "id": "<termId>", "commands": [SlashCommand…] }` — slash-command autocomplete; empty unless the terminal runs a known AI CLI (the frontend registers each terminal's CLI: the one it was launched with, or one started from its shell until it exits). When `features` has `"lpmCommands"`, the list holds the user's [lpm commands](#lpm-commands) too (`source: "lpm"`, with `folder` and `scope`), and an agent command whose name one of them takes is left out. Any row may carry `recentRuns` and `lastRunAt`, and a skill not made in lpm its `folder`; the phone [puts the rows in order](#lpm-commands) |
| `{ "t": "answers", "id": "<termId>", "project": "<name>", "limit": N, "reqId": <any> }` | `{ "t": "answers", "id": "<termId>", "ok": true, "answers": [{ "text": "…", "at": N\|null, "media"?: [Media…] }…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — the terminal agent's most recent answers, **newest first**, as the raw markdown it wrote (read from its Claude Code, Codex or OpenCode transcript, the same text the desktop's copy pill copies). `at` is epoch ms, `null` when the record had no timestamp. `media` is the pictures and videos the answer names, read the way [an agent's conversation](#an-agents-conversation) reads a `text` item's; left out when it names none, and by a Mac that predates it. The phone doesn't show them. `limit` defaults to 1 and is clamped to 1–20; the phone's copy key asks for 1, its earlier-answers sheet for 20. The phone names the terminal, never a session: the Mac maps it to the conversation the desktop's tab tree reported, and a terminal with none (a plain shell, a Codex session before its first hook, a peer-hosted or SSH tab) answers `ok: true` with an empty list. A reply carries at most about 1 MiB, dropping the oldest answers first; the newest always goes out whole. Runs on a worker thread, so replies may arrive out of order: `reqId` is echoed verbatim. Only when `features` has `"agentAnswers"`. With `"sessionAnswers"`, a `session` (`{ "provider", "sessionId" }` of an `AgentSession`) in place of `id` reads that past session instead, which the Resume Session sheet shows when a row is held: `ok: false` for an agent whose transcript isn't read (Gemini, Cursor) |
| `{ "t": "upload", "id": "<termId>", "data": "<base64 blob>", "mime": "image/jpeg", "name": "<original filename>"?, "reqId": <any>? }` | `{ "t": "upload", "id": "<termId>", "ok": true, "path": "<on-Mac path>", "reqId": <any>? }` / `{ "ok": false, "error": "…", "reqId": <any>? }` — saves the blob to a temp file on the Mac (scp'd first for a remote pane); the phone drops the path into the composer, which pastes it so an agent loads it. With `name` the file is saved under its **original basename** (uniquified in a fresh temp subdir) and **any** `mime` is accepted — arbitrary files, not just images. Without `name` (image-only callers, unchanged) the file is keyed by `mime` (default `image/png`) like before. Runs on a worker thread (base64 decode + fs write + possible scp), so a large upload never stalls this connection's keystrokes/resizes — replies may therefore arrive **out of order**. Pass `reqId` (string or number) and it is echoed verbatim so the phone correlates each reply to its request by id rather than FIFO (FIFO desyncs permanently if a reply is lost on a socket drop). Omit `reqId` (older phones) → the reply omits it too, unchanged |
| `{ "t": "uploadBegin", "id": "<termId>", "name": "<original filename>", "bytes": N, "reqId": <any> }` | `{ "t": "uploadBegin", "id": "<termId>", "ok": true, "uploadId": "<id>", "chunk": 1048576, "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — starts the **chunked attach**, for a file too big for one `upload` frame (the phone uses it for every video and Files pick when `features` has `"fileUpload"`). The Mac opens an empty file under the name's basename in a fresh temp folder; over 1 GiB is refused here, before any bytes. `chunk` is the piece size to send. The same state machine takes a file from another Mac (`peeruploadhost.rs`) |
| `{ "t": "uploadChunk", "id": "<termId>", "uploadId": "<id>", "offset": N, "b64": "<base64 piece>", "reqId": <any> }` | `{ "t": "uploadChunk", "id": "<termId>", "ok": true, "received": N, "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — appends one piece. Pieces must arrive **in order** (`offset` = bytes received so far) and the Mac answers each on its own thread, so send the next only after this reply. A piece out of order or past `bytes` is refused and nothing is written. An upload untouched for 10 minutes is deleted |
| `{ "t": "uploadDone", "id": "<termId>", "uploadId": "<id>", "reqId": <any> }` | `{ "t": "uploadDone", "id": "<termId>", "ok": true, "path": "<on-Mac path>", "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — closes the file and answers with its path, quoted for pasting exactly as `upload` quotes it (scp'd first for a remote pane, which can take a while). Refused while bytes are missing; the upload stays open so the rest can still be sent |
| `{ "t": "uploadAbort", "id": "<termId>", "uploadId": "<id>" }` | — (no reply) deletes the partial file. The phone sends it when it gives up on an upload, queued across a reconnect so the Mac still frees the space |
| `{ "t": "mentions", "project": "<name>" }` | `{ "t": "mentions", "project": "<name>", "entries": [{ path, dir, changed }…], "computers": [{ name, slug, access, places: [{ label, path, insert }…] }…] }` — @-mention targets: the project's files/dirs (relative paths), with git working-tree changes flagged. Fetched once, filtered client-side. `computers` (only when `project` is a local, non-SSH project of this Mac; absent otherwise, and empty when none is reachable) lists the other computers this Mac connects to whose lpm takes its agents' commands or copies, in the desktop's "@" menu order: `name`, `slug`, `access` (what that computer lets this Mac's agents do, e.g. `"commands · copy from it"`, or `"off · turn on in Connections"`), and `places` — its lpm projects (SSH ones left out) in this Mac's sidebar order, then `{ "label": "Home folder", "path": "NAME:~" }`. A place's `path` is `NAME:PATH` (`~/…` inside that computer's home, absolute otherwise), e.g. `"Mac mini:~/storefront"`; NAME is the computer's `name`, or its `slug` when another computer's name reads the same or the name can't stand before `:` (it has `:`, `/` or `\`, or is one letter), so `lpm exec --on` and `lpm cp` reach that computer and no other; picking it replaces the typed "@fragment" with `insert` verbatim (no "@") plus a space, e.g. `"Mac mini:~/storefront (on another computer; reach it with lpm exec --on and lpm cp)"`. Naming a place grants nothing: that computer's policy and lpm's approval still hold every command and copy. Asking the other computers takes up to ~2 s, so the reply is built on a worker thread and may arrive after later replies. Older phones ignore the field |
| `{ "t": "history", "project": "<name>", "q": "<search>" }` | `{ "t": "history", "project": "<name>", "rows": [HistoryRow…] }` — recent sent prompts for the project, its original and every copy of it (newest first), for recall |
| `{ "t": "historyAdd", "project": "<name>", "id": "<termId>", "label": "<tab>", "text": "…", "draft": "<msgId>"? }` | — records a prompt the phone sent into the shared message history. `draft` is the saved draft it was opened from (its history `id`), which becomes this sent message, keeping its star and folder, instead of staying in Drafts. Leave it out once the field was emptied or written over |
| `{ "t": "status", "project": "<name>" }` | `{ "t": "status", "project": "<name>", "status": [StatusEntry…], "seen": [StatusEntry…], "scheduledPanes"?: [string] }` — `seen` (only when `features` has `"agentArchive"`) is the project's seen agents, the same list as its `seenEntries` (see [Seen and archived agents](#seen-and-archived-agents)); `scheduledPanes` is the project's own, absent from an older Mac, where the ones it last listed stand |
| `{ "t": "clearStatus", "project": "<name>", "paneId": "<terminal id>", "value": "Done"\|"Error" }` | — dismisses a finished agent status, acting on **every** entry on `paneId` whose value is `value`; two agents sharing one terminal therefore clear together. The terminal screen sends it, once per value, for the `Done` and `Error` its terminal shows when it opens and on the next touch while it is on top — the desktop's tab click — and leaves `Waiting` alone. While the Mac's **Keep finished agents until archived** is on (`features` has `"agentArchive"`), those entries are marked **seen** — they move from `statusEntries` to `seenEntries` — instead of removed; with it off, or on an older Mac, they are removed. No reply: on a change the Mac emits `status-changed`, which refreshes the desktop and every connected phone. A no-op when nothing matches |
| `{ "t": "archiveStatus", "project": "<name>", "keys": ["<status key>"…] }` | — archives agents: removes each key's `Done` or `Error` from `statusEntries`, or its entry from `seenEntries`. A `Running` or `Waiting` entry is left alone. No reply; `status-changed` follows a change. Only when `features` has `"agentArchive"` |
| `{ "t": "markStatusSeen", "project": "<name>", "keys": ["<status key>"…] }` | — marks agents seen without opening them: each key's `Done` or `Error` moves from `statusEntries` to `seenEntries`. No reply; `status-changed` follows a change. Only when `features` has `"agentArchive"` |
| `{ "t": "finishPaused", "project": "<name>", "keys": ["<status key>"…] }` | — marks paused agents finished: each key whose `Running` entry carries `pausedAt` turns `Done` now, as if its shells had ended, and those shells hold back none of the session's later finishes. Other keys are left alone. No reply; `status-changed` follows, and the finish is announced as any finish. Only when `features` has `"finishPaused"` |
| `{ "t": "markStatusUnread", "project": "<name>", "keys": ["<status key>"…] }` | — takes seen agents back to new: each key's entry moves from `seenEntries` back to `statusEntries`, unchanged. No push notification is sent for them again. No reply; `status-changed` follows a change. Only when `features` has `"agentArchive"` |
| `{ "t": "sub", "id": "<termId>", "from": <streamOffset>?, "chat": true? }` | `{ "t": "seed", "id": "<termId>", "cols": N, "rows": N, "data": "<recent scrollback>", "off": <streamOffset>, "reset": bool, "owner": ControlOwner\|null, "draft": { "text": "…", "rev": N, "todo"?: "<id>" }? }`, then a live stream of `o` frames. A terminal the Mac no longer has gets `exit` with `gone: true` instead of a seed. Subscribing also *claims* the terminal (see control ownership below); `owner` tells the phone whether it may render live or must show a "take control" placeholder. With `chat: true` (the screen shows the terminal as a chat) it claims nothing and stops presenting the terminal if this phone was, so control stays with, or passes to, a surface that draws it; an older Mac ignores the field and claims. `cols`/`rows` are the PTY's current size, which can still be the previous owner's — an owning phone whose fitted size differs sends `resize` right after the seed. The optional `draft` carries the terminal composer's mirrored active-input text (see composer draft sync below); it is **present only** when a non-empty draft is stored, so on (re)open/reconnect the phone restores it — but only into an empty input, never clobbering a prompt in progress. **Resuming:** a phone that still has the terminal on screen (reconnect, unlock, a gap in `o` frames) sends `from` = the offset it last applied; when the Mac still holds that point the reply is `reset: false` and `data` is **only the missed slice**, appended to the live emulator. Otherwise (`from` omitted, or scrolled out of the ring) it is `reset: true`: reset the emulator and replay `data` as the whole screen. That `data` begins with the modes the program turned on before it (alternate screen, bracketed paste, focus reports); a Mac before that sends only the text, so a mode no output has named is unknown, not off. Prefer resuming — a replay only approximates the screen a running full-screen program believes it is drawing on, so its next incremental update lands on stale cells |
| `{ "t": "unsub", "id": "<termId>" }` | — (also stops presenting the terminal) |
| `{ "t": "claim", "id": "<termId>" }` | — (the "Take control" action, and switching a screen from its chat to its terminal view) takes ownership of the terminal; the previous owner is pushed a `control` frame and flips to its own placeholder |
| `{ "t": "release", "id": "<termId>" }` | — (switching a screen from its terminal view to its chat, and leaving one while a message it sent is still on its way: `unsub` follows once that has arrived or failed) stops presenting the terminal while keeping its stream: control passes to the next presenter, as on `unsub`. An older Mac ignores it |
| `{ "t": "in", "id": "<termId>", "d": "ls\r", "again"?: bool }` | — (keystrokes; see hex framing). `again` goes only with the Enter that sends a message the phone typed for an agent (`"d": "\r"`): `false` the first time, `true` when the phone presses it again because the message still seems to be in the agent's box. What the phone sees can be old, so the Mac presses such an Enter only while its own screen shows no question from Claude, Codex or OpenCode (which would take it as the answer), and one with `again: true` only when Claude's box still holds that same message and the last such Enter is at least 0.5 s old. When the agent has just quit and its tab doesn't say `agentEnded` yet, the Mac clears the line instead, as the shell would run the message. An older Mac ignores the field and presses it |
| `{ "t": "resize", "id": "<termId>", "cols": N, "rows": N }` | — (see note) |
| `{ "t": "runAction", "project": "<name>", "action": "<actionName>", "inputValues": { "<key>": "<val>"… }, "confirmed": bool, "prompt"?: "<text>", "agent"?: "claude"\|"codex", "account"?: "<id>" }` | `{ "t": "runAction", "ok": true }` — relay for **terminal/command** actions: forwarded to the desktop's owner window, which runs the action in its normal terminal flow (needs the main window open). The phone now owns the inputs + confirm gauntlet, so it sends the collected `inputValues` and `confirmed: true` and the Mac runs the action **directly without re-prompting** (an omitted/`false` `confirmed` falls back to the Mac's own inputs/confirm dialogs). A non-empty `prompt` (only when `features` has `"actionPrompt"`) is submitted to the agent the action opens once it is ready, in place of the action's own `prompt`; one the agent can't be handed is left out, which the Mac's window says, so the phone offers no field for it — see [Agent tabs and files](#agent-tabs-and-files). `account` (only when `features` has `"launchAccount"`) starts the action's agent on that account for this run alone, `agent` saying whose it is; without it the project's own is used. An item of a header split button or menu opens in its group's colour when it has none of its own. The new terminal appears on a subsequent `terminals` re-request |
| `{ "t": "runActionBackground", "project": "<name>", "action": "<actionName>", "inputValues": { "<key>": "<val>"… }, "runId": "<uuid>" }` | `{ "t": "runActionBackground", "ok": true }` / `{ "ok": false, "runId": "<uuid>", "error": "…" }` — runs a **non-terminal** action (type `background` or the default headless type) entirely in Rust on a worker thread, so it works **even with the Mac's main window closed**. The caller-minted `runId` keys the run for polling/cancel; output + status stream into the background registry (poll with `actionBgOutput`). Also emits the desktop's `action-bg-output` event so a live Mac window shows its toast |
| `{ "t": "actionBgOutput", "project": "<name>", "runId": "<uuid>" }` | `{ "t": "actionBgOutput", "ok": true, "found": bool, "runId": "<uuid>", "project": "<name>", "label": "<action>", "startedAt": <unix>, "text": "<accumulated output>", "running": bool, "success": bool, "error": "…", "tests": TestReport\|null, "cwd": "<folder>" }` — one poll of a background run's live output + terminal status (the phone polls every ~2s while `running`, mirroring `jobLiveOutput`). `found:false` once the run has been reaped (finished runs are retained ~5 min) or never existed. `tests` is what a test tool's output came to, read by the Mac once the run ended: `null` (or left out, by a Mac that predates it) when it ran none, or when the output can't be read for certain, and the phone then shows only the output. A `TestReport` is `{ failedLabel, passedLabel, failures: [{ name, file?, line?, message, tag? }…], passes: [{ name, count? }…], failuresNote?, passesNote?, rerun? }`: the labels are the tabs' names ("2 failed, 1 not run", "14 passed"), `""` when there are none and the tab isn't shown; `file` is named from `cwd`, the folder the run was in, where it was inside it, so it opens with `fileChunk` at `<cwd>/<file>` and then at `file`; `tag` is `"Not run"` or `"Error"`; `count` is how many tests a file stands for; the notes say what a list leaves out (it holds at most 100 failures and 300 passes); `rerun` is the command that runs only what failed, for the desktop's Run failed only |
| `{ "t": "cancelActionBackground", "runId": "<uuid>" }` | `{ "t": "cancelActionBackground", "ok": true, "runId": "<uuid>" }` — reaps the run's process tree; a no-op if it already finished or is unknown |
| `{ "t": "backgroundRuns", "project": "<name>" }` | `{ "t": "backgroundRuns", "ok": true, "project": "<name>", "runs": [{ "runId", "label", "startedAt", "running", "success", "error" }…] }` — running plus recently-finished background runs for the project (newest first), so a reconnecting phone can re-attach to a run it started before relaunch |
| `{ "t": "newTerminal", "project": "<name>", "agent"?: "<agent id>", "model"?: "<value>", "effort"?: "<value>", "mode"?: "<value>", "account"?: "<id>", "prompt"?: "<text>", "typed"?: "<command>", "install"?: "<agent id>" }` | `{ "t": "newTerminal", "ok": true }` / `{ "ok": false, "project": "<name>", "error": "…" }` — same relay; opens a new tab in the project, behind whatever the Mac shows. Without `agent` (or with `""`) it is a plain terminal; a non-blank `typed` (only when `features` has `"terminalTyped"`, and ignored with an `agent`) is left at its prompt once the shell is up, pasted as a paste is so a command of several lines waits whole, and is **not** run. With one (an `id` from `agentOptions`, only when `features` has `"agentLaunch"`) the tab starts that agent — see [Agent tabs and files](#agent-tabs-and-files) — on the Claude or Codex `account` it names (only when `features` has `"launchAccount"`), else on the project's own. `install` (ignored with an `agent`) names an agent whose AgentOption has a `missing.install`: the tab runs the Mac's own command for it, which the phone never sends, and the phone keeps the task typed for when it's there. The new terminal appears on a subsequent `terminals` re-request |
| `{ "t": "closeTerminal", "project": "<name>", "id": "<termId>", "whenDone"?: bool }` | `{ "t": "closeTerminal", "ok": true }` — owner-window relay; kills the terminal and removes its tab. A pinned tab stays open whoever asks, so the phone offers no Close on one until it's unpinned. Re-request `terminals` to refresh. The Mac doesn't ask, so the phone does when the tab's agent is mid-task (`Running` or `Waiting` in the project's status), as the desktop does: **Close Now** sends the close, **Close When Done** sends it with `whenDone: true` (only when `features` has `"closeWhenDone"`). The tab then stays, listed with `closesWhenDone`, and closes by itself once its agents report `Done` and it stands for a few seconds. A turn interrupted or stopped by an error, an agent that quits, a finish someone looks at and unsent text take the wait back: the tab stays, listed without it. A pinned tab isn't marked |
| `{ "t": "revealTerminal", "project": "<name>", "id": "<termId>" }` | `{ "t": "revealTerminal", "ok": true }` / `{ "t": "revealTerminal", "ok": false, "project": "<name>", "error": "…" }` — the phone's tab menu › **Show on <Mac>**: brings lpm's window forward on the Mac with the project open and the tab selected, in the project's own window when it's open in one. `ok: false` when lpm's window isn't open there ("Open the lpm app on your Mac to see this tab there."). Only when `features` has `"revealTab"`, which a headless Linux host never sends |
| `{ "t": "keepTerminal", "project": "<name>", "id": "<termId>" }` | `{ "t": "keepTerminal", "ok": true }` — relay; the desktop's tab menu › **Keep open**: takes back a close that waits. A tab that was to close with its whole pane keeps the pane open. Only for a terminal listed with `closesWhenDone` |
| `{ "t": "renameTerminal", "project": "<name>", "id": "<termId>", "label": "<new>" }` | `{ "t": "renameTerminal", "ok": true }` — relay; renames the desktop tab (a `terminals.json` write, no PTY op) |
| `{ "t": "pinTerminal", "project": "<name>", "id": "<termId>" }` | `{ "t": "pinTerminal", "ok": true }` — relay; toggles the tab's pinned flag. Each of the desktop's panes keeps its pinned tabs first: the tab moves to the end of them, or to the start of the rest, in the next `terminals` |
| `{ "t": "restartTerminal", "project": "<name>", "id": "<termId>", "running"?: true }` | `{ "t": "restartTerminal", "ok": true }` — relay; runs a terminal whose process ended again in its own tab, as the desktop's **Restart** does: a fresh shell that resumes the tab's agent session, or reruns the command it was opened with. The tab keeps its name and place under a **new** id, which the next `terminals` push carries — follow it to the tab now in the old one's place. A terminal still running is left alone. Only when `features` has `"restartTerminal"`. With `"running": true` (only when `features` has `"restartAgent"`) it is an agent still running that starts again in its tab, with the same chat, so it reads what changed in its settings: at once when it's idle, else a few seconds after its turn is over |
| `{ "t": "forkTerminal", "project": "<name>", "id": "<termId>", "at"?: "<entry id>" }` | `{ "t": "forkTerminal", "ok": true }` — relay; the desktop's **Fork session**: a new tab right of this one, past the forks of it already there (after the pinned tabs when this one is pinned), continues its agent conversation while the original keeps running. With `at`, the id of an entry of a Claude Code tab's [conversation](#an-agents-conversation), the fork holds the conversation only up to the end of that entry's turn, as the desktop's Fork session on a message does; a Mac that can't forks the whole conversation. Codex forks only whole, so the phone offers Fork Session on a message only for a `claude` tab. The fork arrives on a later `terminals` push. **Ask Aside**, over words selected in an answer, sends the same (with `at` only for a `claude` tab) and puts the words, quoted, in the fork's composer once it arrives. Only for a terminal listed with `canFork`, and only when `features` has `"tabMenu"` |
| `{ "t": "forkTerminalCopy", "project": "<name>", "id": "<termId>", "at"?: "<entry id>" }` | `{ "t": "forkTerminalCopy", "ok": true }` — relay; the desktop's **Fork into copy**: makes one copy of the project (working tree as it is, nothing pulled) and continues the conversation in a tab there, up to the end of entry `at`'s turn as with `forkTerminal`. The copy arrives on the projects list. Ask before sending it, as the desktop does — the Mac doesn't. Only for a terminal listed with `canForkCopy`, and only when `features` has `"tabMenu"` |
| `{ "t": "continueInAgent", "project": "<name>", "id": "<termId>", "agent": "claude"\|"codex"\|"gemini"\|"opencode" }` | `{ "t": "continueInAgent", "ok": true }` — relay; the desktop's tab menu › **Continue in**, and the Claude limit bar's **Continue in Codex**: the Mac saves the tab's conversation to session memory (the tab's own memory session gets a timeline entry; otherwise a new session is named after the conversation, with why it moved when the tab stopped at a limit), then opens `agent` in a new tab beside it, started with that session. The original tab keeps running. The new tab arrives on a later `terminals` push. Any agent but the tab's own; an `agent` the Mac doesn't start does nothing, and a failure shows on the Mac. Only for a terminal listed with `canContinueIn`, and only when `features` has `"continueInAgent"` |
| `{ "t": "titleTerminal", "project": "<name>", "id": "<termId>" }` | `{ "t": "titleTerminal", "ok": true }` — relay; the desktop's **Use conversation title**: the tab drops its manual name and follows its agent conversation's title again. Only for a terminal listed with `canTitle`, and only when `features` has `"tabMenu"` |
| `{ "t": "switchTerminalAccount", "project": "<name>", "id": "<termId>", "account": "<id>" }` | `{ "t": "switchTerminalAccount", "ok": true }` — relay; the desktop's tab menu › **Claude account**: continues the tab's Claude conversation on another of the Mac's accounts (`id` from `claudeAccounts`, `"default"` for the main login). The Mac interrupts a turn in progress as Esc does, moves the conversation's own files to that account, and resumes it in the same tab under a **new** id, sending "Continue where you left off." when it interrupted a turn or the conversation's last turn stopped at its account's 5-hour or weekly limit (read from the transcript, so with switching off too, when the tab lists no `limitStop`). While it does, the `terminals` push lists the new terminal with `switchingTo` and `switchedFrom` (see Terminal). Only for a terminal listed with `canSwitchAccount`, never to an account that isn't signed in, and only when `features` has `"tabAccount"` |
| `{ "t": "dismissLimitStop", "project": "<name>", "id": "<termId>" }` | `{ "t": "dismissLimitStop", "ok": true }` — puts away the tab's limit bar on the Mac and every phone, as its × does on the desktop; the next `terminals` push lists it without `limitStop`. Sent only for a terminal listed with `limitStop` |
| `{ "t": "continueWithModel", "project": "<name>", "id": "<termId>" }` | `{ "t": "continueWithModel", "ok": true, "project": "<name>", "id": "<termId>" }` / `{ …, "ok": false, "error": "…" }` when the limit is over — relay; the limit bar's **Switch to <switchTo.label>**: the Mac switches the tab's Claude to `limitStop.switchTo` with `/model`, as the desktop composer's model menu does, then sends "continue". A switch that fails shows on the Mac, where nothing more is sent; one that works drops `limitStop` as the new turn starts. Only for a terminal whose `limitStop` has `switchTo`, and only when `features` has `"limitWays"` |
| `{ "t": "continueAtReset", "project": "<name>", "id": "<termId>", "all"?: true }` | `{ "t": "continueAtReset", "ok": true, "project": "<name>", "id": "<termId>" }` / `{ …, "ok": false, "error": "…" }` when the limit is over, the tab isn't open on the Mac, Claude Code is waiting the limit out by itself, or another copy of lpm on the Mac is the one sending scheduled prompts — the limit bar's **Continue at 2:08 AM**: the Mac sends "continue" to the tab at `limitStop.continueAt` (a Send later prompt, shown in the desktop's strip too). The next `terminals` push lists it in `continues`; **Cancel** sends `queuedRemove` with `continues.id`. Asked twice, it is set once. `all` sets it in the other tabs the same limit stopped too (`limitStop.alike`); an older Mac sets this one alone. Only for a terminal whose `limitStop` has `continueAt`, and only when `features` has `"limitWays"` |
| `{ "t": "moveTerminal", "project": "<name>", "id": "<termId>", "to": "<project>" }` | `{ "t": "moveTerminal", "ok": true }` — relay; the desktop's tab menu › **Move to**: hands the running tab to another project on this Mac. Its shell, and any agent in it, keeps running in the folder it started in, and after a restart the tab opens there again; its agent's status moves with it. The next `terminals` pushes list it under `to` and no longer under `project`. `to` is a project the Mac lists, never one on a remote host, and a tab of such a project doesn't move. Only when `features` has `"moveTab"` |
| `{ "t": "closeOtherTerminals", "project": "<name>", "id": "<termId>", "whenDone"?: bool }` | `{ "t": "closeOtherTerminals", "ok": true }` — relay; closes every other **unpinned** terminal of the project, in any of the desktop's panes, at once, and keeps `id`. Pinned tabs and the desktop's browser, files and other non-terminal tabs stay. Ask before sending it. With `whenDone: true` (only when `features` has `"closeWhenDone"`) those with an agent mid-task close once it is done instead. Only when `features` has `"tabMenu"` |
| `{ "t": "duplicate", "name": "<name>", "count": N, "labels": ["<per-copy>"…], "abouts"?: ["<per-copy>"…], "groupName": "<folder>", "excludeUncommitted": bool, "reinstallDeps": bool, "pullLatest": bool, "runMode": "none"\|"action"\|"command", "action": "<actionName>", "command": "<cmd>", "prompt": "<text>", "prompts"?: ["<per-copy>"…], "worktree"?: bool, "from"?: "<branch>", "reqId"?: <any> }` | Streams `{ "t": "duplicateProgress", "done": i, "total": N, "name": "<copy>" }` per copy as they're created, then a final `{ "t": "duplicate", "ok": true, "name": "<first>", "names": [...], "warning": "…"?, "left"?: N, "reqId"?: <any> }` / `{ "ok": false, "error": "…", "left"?: N, "reqId"?: <any> }` — clones the project, mirroring the desktop modal. Rust creates each copy directly (works with no main window) with `labels[i]` as copy i's display label (blank → auto-named) and `abouts[i]` as its About (blank → none; only when `features` has `"projectAbout"`); `groupName` groups them under a sidebar folder (replicating the desktop's applySidebarLayout — writes groups.json + settings.json). `prompts`, sent in place of `prompt` by the sheet's **One each** and only when `features` has `"copyPrompts"`, gives copy i `prompts[i]` as its task and never another's (blank → none). The three git toggles default false (phone seeds `pullLatest` true from settings). `worktree: true` makes linked Git worktrees rather than folder copies (`excludeUncommitted` and `pullLatest` don't apply), and `from` is the branch they start from, as `startFromIssue` takes it. **runMode** `action`/`command`: as soon as each copy is made, before the next one starts, its task is relayed to the main window (`remote-run-task`) which runs it in the copy's terminal (types the command, seeds the AI `prompt`, which nothing but an agent is sent: it takes the place of a task the command brings of its own, and is left out when that task can't be told apart, as in a pipe) — **that step needs the desktop main window open**; if it's closed, copies are still made and the reply carries a `warning`. `warning` also says that `prompt` went unused, `The prompt wasn't used: "Review" can't take one.` (the phone offers no field for what can't take one, so only an older phone sends it), and why `pullLatest` left copies on the original's commit (work in the way, commits of its own, a remote that didn't answer); several are joined by a newline. Copies also reach the phone via `projects-changed`. `left` is how many of the copies asked for, counted from the end, aren't there after an error: the phone offers "Edit and try again" when that's all of them and "Make the other N" when it isn't, and sends those with their own labels, abouts and prompts. One made before what failed isn't in `left`, nor in `names`; without `left` (an older Mac) nothing is offered, so no copy is made twice. `name` = first copy; `names` = all created |
| `{ "t": "duplicateDefaults" }` | `{ "t": "duplicateDefaults", "excludeUncommitted": bool, "reinstallDeps": bool, "pullLatest": bool }` — the desktop's persisted duplicate-modal toggle defaults (from `settings.json`), so the phone's duplicate modal opens with the same initial state. Fallbacks mirror the desktop: `excludeUncommitted`/`reinstallDeps` default false, `pullLatest` defaults true |
| `{ "t": "remove", "name": "<name>", "keepBranch"?: true }` | `{ "t": "remove", "ok": true, "warning": "…"? }` / `{ "ok": false, "error": "…" }` — tears down the project and, for a duplicate, runs its original's cleanup script (see `copyScripts`; up to 5 minutes), then deletes its folder from disk. `warning` is what went wrong in that script: the copy is gone all the same. Refuses an original that still has duplicates referencing it, and a copy that worktrees were made from: their branches and commits are kept in its folder. `keepBranch` leaves the branch lpm made for a worktree, with its commits, in the project it was made from: sent by the sheet's **Keep its branch**, which is there only when `onlyHere` names a `branch` (older Macs always delete it, and name none) and starts on when that branch has commits found nowhere else that no pull request has merged. Until it is gone, `projects` already leaves it out for a phone; on an error it is listed again, with a `projects-changed`. The phone only offers this for duplicates. It asks in a sheet, as the desktop's dialog does: what goes, an agent at work or a service running in the copy ("Claude Code has worked here for 3 min. Removing stops it."), the work that exists only there with **Review Changes** when it has changed or untracked files, and Remove, which waits for `git` and `mergedCopies` to answer but no longer than ten seconds |
| `{ "t": "remove", "names": ["<name>"…] }` | `{ "t": "remove", "ok": true }` / `{ "ok": false, "error": "Failed to remove …" }` — several duplicates in one go, worktrees first, as the desktop's batch delete does; `error` names the ones that stayed, each with why. The sheet lists the copies with a tick on each, and only the ticked ones are sent. Only when `features` has `"mergedCopies"` |
| `{ "t": "mergedCopies", "fresh"?: "<name>" }` | `{ "t": "mergedCopies", "copies": [{ "project": "<name>", "number": N, "title": "…", "clean": bool, "host"?: "gitlab" }…] }` — the duplicates on the Mac's own disk whose branch's pull request has merged with every commit they hold, by the desktop sidebar's rule. `clean` is false with uncommitted or untracked files in one, commits on another of its branches that only it has, or a stash its original doesn't have. Empty when "Check origin" is off in the Mac's settings, and without any on its way out. The Mac asks GitHub or GitLab about each copy it last found not merged at most every 5 minutes, and at once about `fresh`, one the phone just merged or is about to remove. `host` is there for a GitLab merge request, so the phone says "Merge request !41". The phone also asks as it confirms removing a copy whose `onlyHere` has `head` and commits, and with it listed says "Pull request #41 is merged with all 4 commits.", then "Nothing is lost." when it has no files, stashes or `offHead` commits, in place of a warning about them. The phone asks while its projects list is on screen, every 5 minutes, and after a merge, and offers at the end of the list to remove the clean ones without an agent at work or waiting in them: "2 copies of storefront are merged.", **Remove 2 copies** (confirmed first) and **Not now**, which each phone keeps by copy and `number`. Only when `features` has `"mergedCopies"` |
| `{ "t": "copySetupOutput", "project": "<name>" }` | `{ "t": "copySetupOutput", "project": "<name>", "ok": true, "output": "<text>" \| null }` — what a copy's install and setup script printed so far (the last 64 KB, each command after a `$`), or `null` once it is through. A project carries `setup: { "command": "<cmd>", "startedAt": unix MILLIS }` from when the copy is listed until then; the phone shows it over the copy's tabs and doesn't start its services meanwhile, though terminals open. Only when `features` has `"copySetup"`. Async (worker) |
| `{ "t": "stopCopySetup", "project": "<name>" }` | `{ "t": "stopCopySetup", "project": "<name>", "ok": true }` — ends what sets the copy up. The copy stays as far as it got, with nothing started in it, and no more of its batch are made: the `duplicate` reply says "Setup was stopped in <copy>". Only when `features` has `"copySetup"` |
| `{ "t": "copyMerge", "project": "<name>" }` | `{ "t": "copyMerge", "project": "<name>", "ok": true, "merge": { "into": "…", "commits": N, "uncommitted": N, "open": bool } }` / `{ "ok": false, "error": "…" }` — what merging a copy into the project it was made from would bring: its `commits` that aren't on `into`, the branch that project is on, and how many files with changes stay in the copy. `open`: that project is in the middle of a merge or a rebase, so nothing can be merged into it yet. The Git section of a copy on the Mac's own disk has the row **Merge into <original>** with the count, off at "Up to date". Only when `features` has `"copyMerge"`. Async (worker) |
| `{ "t": "copyMergeInto", "project": "<name>" }` | `{ "t": "copyMergeInto", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…", "conflicts"?: true }` — merges them there, asked first; a plain copy's commits are fetched from its folder, so nothing is pushed. `conflicts`: the merge stopped on them, and the original's `git` carries `merge` (see **Merge conflicts**). The phone then offers to open the original and to remove the copy. Only when `features` has `"copyMerge"`. Async (worker) |
| `{ "t": "renameProject", "project": "<name>", "name": "<new label>" }` | `{ "t": "renameProject", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets the project's display label, reusing the desktop's `set_project_label` (writes the project's own YAML; an empty `name` clears the label so it falls back to the project id). Emits the desktop's `projects-changed`, so the Mac's own window and every paired phone refresh the list |
| `{ "t": "setProjectAbout", "project": "<name>", "about": "<text>" }` | `{ "t": "setProjectAbout", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets the project's About, as the desktop's About… does (`set_project_about`: trimmed, line endings made `\n`, cut at 4,000 characters, written to the project's own YAML as `about`; empty removes it). Emits `projects-changed`. The phone shows the new About at once and asks for `projects` again on a failure. Only when `features` has `"projectAbout"` |
| `{ "t": "linkIcon", "url": "<http(s) url>" }` | `{ "t": "linkIcon", "url": "<url>", "icon": "data:image/…;base64,…" \| null }` — the site's icon for an About link: the Mac fetches the site's `/favicon.ico`, else the icon its page names, and keeps it in `~/.lpm/link-icons` (30 days; a site without one is asked again after a day). The phone asks once per site a connection and keys icons by host and port. `null` leaves the link's letter. Only when `features` has `"linkIcon"`. Async (worker) |
| `{ "t": "setWorkStatus", "project": "<name>", "status": { "state": "in_progress"\|"blocked"\|"done"\|"custom", "label": "…", "emoji": "…", "note": "…" }\|null }` | `{ "t": "setWorkStatus", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets the person-set work status on a project (originals and duplicates alike), reusing the desktop's `set_work_status` (writes the project's own YAML under `~/.lpm/projects/`). A `null` or absent `status` clears it. `label`/`emoji` describe a `custom` status and are dropped for a built-in one; a `custom` with no `label` is rejected. `since` is stamped by the Mac: entering a different status restarts it, editing only the note or emoji keeps it. Emits the desktop's `projects-changed`, so the Mac's own window and every paired phone refresh the list |
| `{ "t": "setCopyPorts", "project": "<name>", "step": N\|null }` | `{ "t": "setCopyPorts", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — the Duplicate sheet's **Give each copy its own ports**. `project` may be the original or any copy; the choice is the original's (`copyPorts` in its YAML). A `step` (100 for the switch, 1–65534 allowed) gives every copy and worktree the original's ports moved up by its number times the step (3000 → 3100, 3200…), and each service starts with `PORT`, `LPM_PORT_<SERVICE>` and `LPM_PORT_OFFSET`; copies made before are numbered in the order they were made. `null` puts every copy back on the original's ports. A copy picks up the change at its next start. Emits the desktop's `projects-changed`. Only for a Mac whose `features` has `"copyPorts"` |
| `{ "t": "copyScripts", "project": "<name>" }` | `{ "t": "copyScripts", "project": "<name>", "ok": true, "scripts": { "setup": { "command": "…", "repo": "…", "held": false }, "cleanup": { … } } }` / `{ "ok": false, "error": "…" }` — the Duplicate sheet's **Advanced**: what runs in every copy of the project once it's made, and just before it's deleted. `project` may be the original or any copy. `command` is what runs, empty for nothing; `repo` is the one in the repo's `.lpm.yml`, empty when there's none; `held` is true while `command` is the repo's and nobody on the Mac has allowed it, so it doesn't run. Refused for an SSH project and for a copy of a pull request from a fork. Only when `features` has `"copyScripts"`, as are the next two |
| `{ "t": "setCopyScripts", "project": "<name>", "setup": "…", "cleanup": "…" }` | `{ "t": "setCopyScripts", … }`, as `copyScripts` replies — saves both to the original's config, as the desktop's fields do: text equal to the repo's keeps following the repo's, and an empty one turns the repo's off. Sent when a field is left, and before `duplicate` |
| `{ "t": "allowCopyScripts", "project": "<name>", "setup": "…", "cleanup": "…" }` | `{ "t": "allowCopyScripts", … }`, as `copyScripts` replies — lets the repo's scripts run, and nothing else its `.lpm.yml` runs by itself. `setup` and `cleanup` are the held ones as the phone showed them, empty for one that isn't held; refused when the repo's read differently by then. One that changes later is held again |
| `{ "t": "setAutoPull", "project": "<name>", "value": true\|false\|null }` | `{ "t": "setAutoPull", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets the project's own auto pull choice (originals, duplicates and worktrees alike), writing `autoPull` in the project's own YAML under `~/.lpm/projects/`. A `null` or absent `value` removes the key, so the project follows its parent or the Mac's `autoPullMode` again. Emits the desktop's `projects-changed`, so the Mac's own window and every paired phone refresh the list |
| `{ "t": "claudeAccounts" }` | `{ "t": "claudeAccounts", "ok": true, "accounts": [ClaudeAccount…], "askOrgAccount": bool, "switching": ClaudeSwitching }` — what the desktop's project menu › Claude account submenu reads: every Claude login the Mac knows, the main login (`id: "default"`) first and then each account added in Settings › Accounts & usage › Claude, plus where automatic switching stands (see ClaudeAccount and ClaudeSwitching below). `askOrgAccount` is the Mac's setting (Settings › Accounts & usage › Claude › Ask before using an organization's account; on when absent, from an older Mac): while it's on, the phone asks before `setClaudeAccount` pins, or `switchTerminalAccount` moves a tab to, a signed-in account whose `plan` isn't max or pro, unless it is in `switching.allowed` or the project's new sessions use it already. The Mac doesn't check this itself. The phone shows its Claude Account menu only once an account beyond the main login exists, and never for an SSH project, whose agents run under the far host's login. Reading it opens every project file and each account's login, so the reply arrives on the out-queue. Usage per account comes from `limits` (keys `claude:<id>`) |
| `{ "t": "readUsage", "account": "<id>" }` | `{ "t": "readUsage", "ok": true, "account": "<id>" }` / `{ "t": "readUsage", "ok": false, "account": "<id>", "error": "…" }` — a Usage card's **Read it now**: Claude reports an account's plan usage only inside a reply, so the Mac asks the account (`id` from `claudeAccounts`, `"default"` for the main login) for the smallest reply there is and records the windows it reports. The new reading arrives as `limits-changed`; the reply only says whether it worked, and `error` is a sentence for the card ("This account isn't signed in.", "Claude couldn't answer: …"). Takes a few seconds, so it answers on the out-queue. A second read of the same account while one runs fails with "Already reading this account." Only when `features` has `"readUsage"` |
| `{ "t": "setClaudeAccount", "project": "<name>", "choice": { "kind": "parent" } \| { "kind": "main" } \| { "kind": "pin", "id": "<id>" } \| { "kind": "list", "ids": ["<id>"…] }, "confirm"?: ["<id>"…], "allow"?: ["<id>"…] }` | `{ "t": "setClaudeAccount", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets which login new Claude sessions in the project use, reusing the desktop's `set_claude_account_choice`, which writes `claudeAccount` and `claudeAccounts` in the project's own YAML together: `parent` removes both so a copy follows its parent again; `main` removes both on an original and writes `claudeAccounts: []` on a copy; `pin` writes `claudeAccount` (`""` is the main login only); `list` writes 1 to `maxMembers` ids, in order, to take turns on. Sessions already running keep their login. `confirm` names accounts the person just confirmed are theirs alone, recorded (with consent to the current notice) before the choice is written, as the desktop's confirmation dialog does; the phone asks before a list gains a signed-in account whose `confirmed` is false. `allow` names those of them, also in `confirm`, whose `plan` isn't max or pro and which the person allowed to take turns after reading that their use can be billed to the organization: the Mac adds them to `switching.allowed`, as the desktop's **Allow…** does, and never turns switching on. Only when `features` has `"allowClaudeAccount"`; an older Mac ignores it, so the phone keeps saying to allow it on the Mac. Emits the desktop's `projects-changed`. Out-queue |
| `{ "t": "codexAccounts" }` | `{ "t": "codexAccounts", "ok": true, "accounts": [CodexAccount…] }` — what the desktop's project menu › Codex account submenu reads: every Codex login the Mac knows, the main login (`id: "default"`) first and then each account added in Settings › Accounts & usage › Codex. The phone shows its Codex Account menu only once an account beyond the main login exists, and never for an SSH project, whose agents run under the far host's login. Reading it opens each account's login, so the reply arrives on the out-queue. Usage per account comes from `limits` (`codex` for the main login, `codex:<id>` for an added one). Only when `features` has `"codexAccounts"` |
| `{ "t": "setCodexAccount", "project": "<name>", "account": "<id>"\|""\|null }` | `{ "t": "setCodexAccount", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets which login new Codex sessions in the project use, reusing the desktop's `set_codex_account`, which writes `codexAccount` in the project's own YAML: an account's id, `""` for the main login, or `null` to remove the key so a copy follows its parent again. On a project with no parent `""` removes the key too. Sessions already running keep their login, and a resumed conversation goes back to the account it began on. Emits the desktop's `projects-changed`. Out-queue |
| `{ "t": "sidebarCreateFolder", "name": "<folder>" }` | `{ "t": "sidebarCreateFolder", "ok": true, "order": […], "groups": [ProjectFolder…] }` / `{ "ok": false, "error": "…" }` — creates an empty sidebar folder and appends it to the top-level order. The reply carries the **updated** sidebar (same shape as `sidebar`) so the requesting phone re-renders; the desktop learns of the change via the emitted `projects-changed` (as the duplicate flow's group write does). See the sidebar folder ops note below |
| `{ "t": "sidebarRenameFolder", "id": "<folder id>", "name": "<folder>", "newName": "<new>" }` | `{ "t": "sidebarRenameFolder", "ok": true, "order": […], "groups": [ProjectFolder…] }` / `{ "ok": false, "error": "…" }` — renames the folder with that `id` |
| `{ "t": "sidebarDeleteFolder", "id": "<folder id>", "name": "<folder>" }` | `{ "t": "sidebarDeleteFolder", "ok": true, "order": […], "groups": [ProjectFolder…] }` / `{ "ok": false, "error": "…" }` — deletes the folder; its member projects spill back into the top-level order at the folder's former slot (they are **not** removed) |
| `{ "t": "sidebarMoveProject", "project": "<name>", "folder": "<folder>"\|null, "folderId"?: "<folder id>" }` | `{ "t": "sidebarMoveProject", "ok": true, "order": […], "groups": [ProjectFolder…] }` / `{ "ok": false, "error": "…" }` — moves a project into the folder with `folderId`, or without one into the folder named `folder` (**created** if it doesn't exist — the "New folder…" affordance), detaching it from wherever it currently sits; a `null`/absent `folder` moves it back out to the top level (ungrouped) |
| `{ "t": "sidebarPin", "project": "<name>", "pinned": bool }` | `{ "t": "sidebarPin", "ok": true, "order": […], "groups": [ProjectFolder…], "pins": ["<name>"…] }` / `{ "ok": false, "error": "…" }` — the desktop's **Pin to top** (`pinned: true`, appended after the other pins) and **Unpin** (`pinned: false`). Writes the Mac's settings `pinnedProjects` exactly as the desktop does, so its sidebar shows the change at once. Only when `features` has `"projectPins"` |
| `{ "t": "readFile", "project": "<name>", "path": "<relative path>" }` | `{ "t": "file", "project": "<name>", "path": "<path>", "ok": true, "content": "<utf-8 text>", "truncated": bool }` / `{ "ok": false, "error": "…" }` — reads a project file for the unchanged lines a diff leaves out, which the Changes screen puts back with a tap. The path is resolved through symlinks and **confined to the project root** (a `..` or symlink escaping the root is rejected), the read is capped at ~1 MB (`truncated: true` when the file is longer), and **non-UTF-8 (binary) content is refused** with an error. fs work runs on a worker thread, so the reply arrives **asynchronously** via the out-queue |
| `{ "t": "fileChunk", "project": "<name>", "path": "<abs \| ~/… \| relative path>", "offset": N, "length": N, "page": "<token>"?, "git": PictureVersion?, "reqId": <any> }` | `{ "t": "fileChunk", "ok": true, "reqId": <any>, "path": "<resolved abs path>", "projectPath": "<path in the project>", "size": N, "mtime": <ms since epoch>, "offset": N, "data": "<base64>" }` / `{ "t": "fileChunk", "ok": false, "reqId": <any>, "missing": bool, "error": "…" }` — one byte range of **any** file, for the phone's file preview (a path tapped in a terminal, or the eye button in the @-mention list). `~/…` and absolute paths resolve on their own; a relative path resolves against `project`'s root. **Not** confined to the project (unlike `readFile`) — a paired phone already drives a shell on this machine. `length` is capped at 1 MiB; a range past the end returns empty `data`. Every reply carries the file's current `size` + `mtime`, so the phone can tell the file changed between ranges and start over. `missing: true` marks a path that doesn't exist: a path read off the terminal can be a guess (a long path the agent CLI line-wrapped, rejoined), so the phone then tries its next reading. `projectPath` is where the file sits in `project`, `/`-separated as git and `mentions` list it (`""` when it is outside the project); the phone names the file by it for Diff, Mention and Copy Path. A Mac that predates it leaves it out, and the phone then counts only a relative path as the project's. SSH projects are refused (their files are on another machine). With `"page": "<token>"` (an action page's [`files`](#action-popups)), `path` is instead relative to that page's folder and confined to it, as the desktop serves a page's own files: a folder answers with its `index.html`, a path that leaves the folder through `..` or a link is refused (`missing: false`), and a token the Mac no longer knows (it restarted) is refused with "Open this page again to load its files.". With `"git"`, it reads one version of a [changed picture](#changed-pictures) instead of the file on disk. Each range reads on its own worker thread, so replies arrive **out of order** — the phone keeps several ranges in flight, matches them by `reqId`, and re-asks a range whose reply was lost |
| `{ "t": "writeFile", "project": "<name>", "path": "<relative or abs path>", "content": "<utf-8 text>", "base": "<sha256 hex>", "reqId": <any>? }` | `{ "t": "writeFile", "project": "<name>", "path": "<as sent>", "reqId": <any>?, "ok": true, "size": N, "mtime": <ms since epoch>, "sha256": "<hex>" }` / `{ …, "ok": false, "changed": bool, "error": "…" }` — saves an edit made in the phone's file preview. `base` is the SHA-256 of the bytes the phone opened; the file is written only while it still hashes to it, so a change made on the Mac meanwhile (an agent's) is never overwritten: `changed: true` says so, and the phone opens the file again. Only a UTF-8 text file inside the project (symlinks resolved, `.git` excluded), at most 1 MiB; SSH projects are refused. `sha256` is the new content's, the `base` of the next save. Only when `features` has `"writeFile"`. Inline |
| `{ "t": "start", "name": "<name>", "profile": "" }` | `{ "t": "start", "ok": true, "name": "<name>" }` / `{ "ok": false, "error": "…", "name": "<name>" }`; the phone shows the error in an alert (an older desktop leaves `name` out). The optional `profile` starts exactly that profile's services (empty = the project's default set, and leaves `lastProfile` as it was; a name no profile has starts every service); the phone's Start sends `activeProfile`, else `lastProfile`, which it shows under Start, and it offers a "Start with profile" variant when `ProjectInfo.profiles` is non-empty, with All Services (`"default"`) unless a `default` profile is declared. A service's `portConflict` decides a held port, as on the desktop: `free` frees it first, `fail` answers `ok: false` and starts nothing (`portpolicy.rs`) |
| `{ "t": "startCheck", "project": "<name>", "profile": "" }` | `{ "t": "startCheck", "project": "<name>", "profile": "", "items": [StartItem] \| null }` — what's missing before that start's services can run: packages nobody installed, an env file nobody copied, a tool that isn't on the machine, a database that isn't up, a port another project or process holds unless its service is `portConflict: free` (`startcheck/`). Asked before a Start the person tapped, never before a restart; `[]` or `null` (an SSH project, or no telling in time) means start as before, and so does no answer within a second. **StartItem**: `{ "id", "kind": "packages"\|"env"\|"tool"\|"database"\|"port", "title", "detail", "action": "<button>"\|null, "command": "…"\|null, "started": bool }`: `title` and `detail` are the words to show, `action` the button that sorts it out (null when lpm can't), `command` what that button runs, `started` when it was run and isn't done yet. `id` stays the same for the same finding, so Start anyway is remembered by the ids. Nothing in it comes out of an env file but a database's kind and port. Only when `features` has `"startCheck"`. With `"service": "<svc>"` (only when `features` has `"startCheckService"`) it is asked before one service is turned on: `items` holds only the ports that service and what it depends on need, services already up left out, and the reply echoes `service`. Async |
| `{ "t": "startFix", "project": "<name>", "profile": "", "id": "<StartItem id>" }` | `{ "t": "startFix", "project": "<name>", "profile": "", "id": "<id>", "ok": true, "open": ".env" \| null, "items": [StartItem] \| null }` / `{ …, "ok": false, "error": "…" }` — does what that item's button says: copies the example env file (`open` is the new file, relative to the project), or runs the item's command in a new tab on the desktop. The phone names the item, never a command. `items` is what's missing now. Only when `features` has `"startCheck"`. Async |
| `{ "t": "stop", "name": "<name>" }` | `{ "t": "stop", "ok": … }` |
| `{ "t": "toggleService", "name": "<name>", "service": "<svc>" }` | `{ "t": "toggleService", "ok": …, "error"?: "…", "name": "<name>", "service": "<svc>" }` — a start applies the service's `portConflict` first, as a project start does. Why a start was refused shows under the service until it runs or is tried again; an older desktop leaves `name` and `service` out, and the phone takes the oldest toggle still out. Async (worker) |
| `{ "t": "restartService", "name": "<name>", "service": "<svc>" }` | `{ "t": "restartService", "ok": true, "name": "<name>", "service": "<svc>" }` / `{ "ok": false, "error": "…", "name": "<name>", "service": "<svc>" }` — stops the service's process (if it still runs) and starts it again in its pane; also how a service that ended (`exited` in `services`) is brought back. The service reads Starting… until this answer, and why one that ended didn't come back shows under it, as for `toggleService`. Async (worker): a restart waits up to ~3s for the old process. A desktop that predates `name` and `service` leaves them out, and an older one never answers it |
| `{ "t": "stopService", "name": "<name>", "service": "<svc>" }` | `{ "t": "stopService", "ok": true, "name": "<name>", "service": "<svc>" }` / `{ "ok": false, "error": "…", … }` — stops one service whatever its state; unlike `toggleService`, never starts one that ended. Async (worker). Older desktops never answer it |
| `{ "t": "stopRestarting", "name": "<name>", "service": "<svc>" }` | `{ "t": "stopRestarting", "ok": true }` — leaves a crashed service down instead of starting it again (its `restarting` goes; see **ProjectInfo**). Only for a service that has `restarting`, so an older desktop never gets it. Inline; emits `projects-changed` |
| `{ "t": "ping" }` | `{ "t": "pong" }` — an app-level round trip the server answers; the iOS app doesn't use it (its keepalive is a **protocol-level** WebSocket Ping every ~20s, `URLSessionWebSocketTask.sendPing`, answered by tungstenite automatically). Liveness on the server keys off **any successful read** — a data frame, the phone's Ping, or a Pong: after ~30s of read silence the Mac sends a protocol-level Ping of its own (URLSession answers it with no app code involved), and after ~90s of silence it drops the connection — so a phone that vanished without a TCP reset can't leave a zombie session holding terminal control |

### Git review & ship

Review a project's working-tree changes and ship them (pull, push, fetch, switch
branch, commit, open a PR, discard) from the phone — mirroring the desktop's
project Git submenu. Every reply echoes the `project` it was addressed to, so a
reply can be matched to its request even with several in flight. The **local**
ops (`gitDiff`, `gitCommit`, `gitBranches`, `gitCheckout`, `gitDiscardAll`, `gitRestoreDiscarded`) reply
inline; the **worker** ops — the `git` snapshot and `gitDiffs` batch (a status
scan / many-file diff can be slow on a big repo), the **network / AI** ops
(`gitPull`, `gitPush`, `gitFetch`, `gitAutoPullUndo`, `gitCreatePr`, and the AI generators) — run on
a worker thread on the desktop, so their reply arrives asynchronously (the
project is still resolved inline first, so a bad project fails fast). There is no
separate ack, the phone just waits for the typed reply below.

Pull, push, and fetch take no flags from the phone: the desktop applies the
user's persisted git options (`gitPull` `{strategy, autostash, noVerify}`,
`gitPush` `{mode, noVerify, tags}`, `gitFetch` `{all, prune, pruneTags, tags}`),
identical to the desktop submenu, so behavior stays consistent across surfaces.

| Request | Reply |
|---|---|
| `{ "t": "git", "project": "<name>" }` | `{ "t": "git", "project": "<name>", "ok": true, "isRepo": bool, "unreadable"?: true, "branch": "…", "detached": bool, "hasUpstream": bool, "ahead": N, "behind": N, "defaultBranch": "…", "ghCli": bool, "canReviewPrs": bool, "files": [{ path, status, staged, stamp }…], "linesAdded": N, "linesRemoved": N, "autoPulled"?: { "count": N, "branch": "…", "from": "<sha>", "to": "<sha>", "at": unix MILLIS }, "aheadOfDefault"?: N, "onlyHere"?: { "commits": N, "offHead": N, "stashes"?: N, "head"?: "<sha>", "branch"?: "…", "branchIn"?: "…", "offBranch"?: N, "ignored"?: ["<path>"…] }, "merge"?: MergeState, "issue"?: N, "ownCommits"?: N }` — the project's git status + changed files in one shot. `aheadOfDefault` is present only for a branch with no upstream that isn't the default branch (a fresh worktree's): its commits not on `defaultBranch`, the work that exists only there. `ownCommits` counts the same for a branch that has an upstream, so what a pull request of it would hold: with it above 0, `ahead: 0`, `ghCli` and a `gitChecks` answer with no `pr`, the project's Git section offers "Create Pull Request" (older Macs omit it, and then the row stays out). `onlyHere` is present for a duplicate: the commits that go with it, on no remote and not in the project it was made from. A copy counts all its branches, a worktree what it has checked out and the branch deleted along with it. `offHead` counts those that what's checked out doesn't have, which a merged pull request says nothing about. `stashes` counts the stashes a copy has and its original doesn't, always 0 for a worktree, whose stashes stay with its repository. `head` is the commit checked out, so the phone can tell whether a copy is still as it was when it was checked; older Macs omit both, and then nobody can say that nothing is lost. `branch` is the one lpm made for a worktree, which `keepBranch` leaves alone, `offBranch` how many of `commits` go even then, and `branchIn` what the copy that has it is called when the worktree was made from another copy. `ignored` lists the files Git ignores, such as a `.env`, that the original doesn't have the same, those in a folder it ignores included; logs and what tools fill by themselves, such as `node_modules` or a build folder, are never in it. It is `[]` when none differ, and missing from an older Mac, which doesn't compare them, or when Git couldn't list them or there was too much to compare. The Remove confirmation uses it, and without it (older Macs) `ahead` or `aheadOfDefault`. `status` ∈ `added`\|`deleted`\|`renamed`\|`modified`\|`untracked`\|`conflicted` (an unmerged path, left by a merge, rebase or pull with conflicts). `stamp` is an **opaque change token** for the file's working-tree content and the commit it is compared with: if a file's `stamp` is unchanged between two snapshots, its diff is unchanged and needn't be refetched (skip the `gitDiff` round-trip); treat an unknown or absent `stamp` as changed (older servers omit it, so always refetch then). `ghCli` reports whether the `gh` CLI is available (gates the "Open PR" affordance). `canReviewPrs` is `ghCli` for a repository on GitHub: the phone offers Waiting for Your Review and asks `prReviewRequests` only then (absent reads as `false`). `linesAdded`/`linesRemoved` total the lines the changed files add and remove, counted as the review screen diffs them (a tracked file against HEAD, an untracked file as wholly added, a binary file as nothing); the terminal header shows them beside the file count. Older Macs omit them, and the phone then shows the file count alone. `autoPulled` describes the last time lpm fast-forwarded the project by itself (`count` commits onto `branch`, HEAD moving from `from` to `to`, both 7-character short SHAs) and is present only while that auto pull can still be undone with `gitAutoPullUndo`. `merge` is there while a merge, pull or rebase left conflicts to work through (see **Merge conflicts** below). When the project isn't a git repo: `ok:true, isRepo:false` with empty/zero fields. With those, `unreadable: true` says the folder has a repository that Git couldn't read (a worktree whose repository was moved, a damaged one, no permission), so nobody can say what is in it: the Remove confirmation then says "Couldn't check for unsaved work.", and for several copies lists it as "couldn't check" after those with work to lose, counted with them ("2 of 3 may have unsaved work:"). It is left out for a folder with no Git at all or no folder, and by older Macs, where the phone says nothing. On a bad project: `{ "ok": false, "error": "…" }`. Async (worker) `issue` is the issue the branch was started from (a worktree's "From issue…"), which a pull request from it closes; absent when there is none and from older Macs |
| `{ "t": "gitDiff", "project": "<name>", "path": "<file>" }` | `{ "t": "gitDiff", "project": "<name>", "path": "<file>", "ok": true, "diff": "<unified diff>", "binary": bool, "truncated": bool }` — the unified diff (HEAD vs working tree) for one file, including untracked files. A binary file returns `binary:true, diff:""`. The diff is capped at ~400 KB, truncated at a line boundary with `truncated:true` when it exceeds that. Errors → `{ "ok": false, "error": "…" }`. Inline |
| `{ "t": "gitDiffs", "project": "<name>", "paths": ["<file>"…] }` | `{ "t": "gitDiffs", "project": "<name>", "ok": true, "files": [{ "path": "<file>", "diff": "<unified diff>", "binary": bool, "truncated": bool }…] }` — **batch** form of `gitDiff`: one `files` entry per requested path (same order), each with the same `binary`/`truncated`/~400 KB-cap semantics as `gitDiff`. Fetched from a single `git diff HEAD -- <paths>` split per file (plus a per-file diff for untracked paths), so N files cost one round trip instead of N. A path whose diff couldn't be produced degrades to an entry `{ "path": "<file>", "error": "…" }` (no `diff`) rather than sinking the batch — the phone routes such an entry through its per-file error state. On a bad project the whole reply is `{ "ok": false, "error": "…" }`. Async (worker) |
| `{ "t": "gitCommit", "project": "<name>", "message": "…", "files": ["<path>"…], "parts"?: Picks, "skipHooks"?: bool }` | `{ "t": "gitCommit", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…", "hookFailure"?: HookFailure }` — stages exactly the given files (resetting the index first) and commits them with `message`, together with the ticked changes of the files in `parts` (see `gitFileParts`), whose other changes stay uncommitted; `skipHooks` commits with `--no-verify`, only ever from the hook panel's Commit Without Hooks. When a git hook stopped the commit, `hookFailure` = `{ "hook": "pre-commit", "summary": "eslint · 3 errors in src/a.ts"\|null, "output": "<what it printed, colours taken out>", "changed": ["<picked files it rewrote and left unstaged>"…], "root"?: "<the project's folder>" }` comes with `error` (the same as text, for an older phone). The commit sheet then shows the desktop's hook panel in place of an alert: "The pre-commit hook stopped this commit", the summary, the output's findings, each under its file's line (`root` cut off the path; an older Mac sends none, and the commit's own files say which one it is), "It rewrote <file> and left the change out of the commit." when `changed` isn't empty, **Fix with <agent>** rows (a new tab told what the hook printed and to commit the same files again with the hook running), **Try Again** ("Add the file it changed and commit" after a formatter), and **Commit Without Hooks** behind a confirmation. An older Mac sends only `error` |
| `{ "t": "gitPush", "project": "<name>" }` | `{ "t": "gitPush", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — `git push -u origin HEAD`, applying the persisted `gitPush` flags (`--force-with-lease` when `mode=="force-with-lease"`, `--no-verify`, `--tags`). When only the push under a commit fails, the alert reads "Committed, but not pushed" and its Retry sends `gitPush` alone, never `gitCommit` again; an `error` ending "Pull first, then push." offers "Pull and push" (`gitPull`, then `gitPush`) instead. Async (network) |
| `{ "t": "gitPull", "project": "<name>" }` | `{ "t": "gitPull", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — pulls with the persisted `gitPull` strategy (`ff` default \| `ff-only` \| `rebase`) and flags (`--autostash`, `--no-verify`). Async (network) |
| `{ "t": "gitFetch", "project": "<name>" }` | `{ "t": "gitFetch", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — fetches with the persisted `gitFetch` flags (`--all`, `--prune` default on; `--prune-tags`, `--tags` default off). Async (network) |
| `{ "t": "gitAutoPullUndo", "project": "<name>" }` | `{ "t": "gitAutoPullUndo", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — undoes the project's last auto pull (the one `autoPulled` describes) with `git reset --keep <from>`. Auto pull then skips those commits until origin moves again. The phone reloads the `git` snapshot on success. Async (worker) |
| `{ "t": "gitBranches", "project": "<name>" }` | `{ "t": "gitBranches", "project": "<name>", "ok": true, "current": "<branch>", "branches": [{ name, committerDate, remote?, behind? }…] }` / `{ "ok": false, "error": "…" }` — the branch list for the "Switch branch" picker and an issue's "Start from" (local + remote, newest first). `committerDate` is unix seconds. A remote branch is listed only when no local one has its name; `behind`, on a local branch (only the default one from an older Mac), is how many commits origin's has that it lacks, and then "Start from" offers origin's too (absent when there are none, and from an older Mac). `remote` is **omitted** for a local branch (present only for a remote-tracking one). `current` is the checked-out branch. Inline |
| `{ "t": "gitBranchPulls", "project": "<name>" }` | `{ "t": "gitBranchPulls", "project": "<name>", "ok": true, "pulls": [{ "branch", "number", "url", "title", "isDraft": bool, "state": "OPEN"\|"MERGED"\|"CLOSED", "others": [N…] }…] }` / `{ "ok": false, "error": "…" }` — the pull request made from each branch, newest first, one entry per branch, with the numbers of the branch's other ones in `others`. Empty with no GitHub or GitLab remote, or no `gh` or `glab` on the Mac. The Switch Branch sheet asks once its list is up and puts the number, in its state's color, on each branch's row; tapping it opens `url`. Asks the host, so it runs off the read loop and the reply arrives **asynchronously**. Only when `features` has `"gitBranchPulls"` |
| `{ "t": "gitCheckout", "project": "<name>", "branch": "<name>", "remote": "<remote>" }` | `{ "t": "gitCheckout", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — checks out `branch`; pass the `remote` from a `gitBranches` entry to create a local tracking branch (empty `remote` for a plain local checkout). Inline |
| `{ "t": "gitCreateBranch", "project": "<name>", "name": "<branch>", "from"?: "<branch>", "issue"?: N }` | `{ "t": "gitCreateBranch", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — creates a new branch off HEAD and checks it out (reuses the desktop's `create_branch`: `git branch` + checkout, falling back to `git switch -c`). Optional `from` starts it at that branch instead (a `gitBranches` name, or `<remote>/<name>` for a remote one; the new branch tracks nothing); older Macs ignore it and branch off HEAD. Optional `issue` is the open issue the branch is for (picked in the New Branch sheet, which then fills in the name with that issue's `branch` from `gitIssues`): the branch gets linked to it, so `git` carries `issue` and its pull request closes it. Only when `features` has `"gitBranchIssue"`. Rejects an empty or already-existing name. Inline; on success the phone re-requests `gitBranches` + `git` so the new current branch shows |
| `{ "t": "gitDiscardAll", "project": "<name>" }` | `{ "t": "gitDiscardAll", "project": "<name>", "ok": true, "undo"?: "<id>" }` / `{ "ok": false, "error": "…" }` — discards all working-tree changes (reset + clean), keeping a copy first for 7 days. `undo` names that copy, for `gitRestoreDiscarded`; it is absent (or null) when there was nothing to keep, and older Macs never send it, so the phone shows Undo only when it's there. When the copy can't be made nothing is discarded and the reply is an error. Inline |
| `{ "t": "gitDiscardFiles", "project": "<name>", "paths": ["<path>"…] }` | `{ "t": "gitDiscardFiles", "project": "<name>", "paths": […], "ok": true, "undo"?: "<id>" }` / `{ "ok": false, "error": "…" }` — discards the changes to `paths` only (the paths as the `git` snapshot lists them): a file in HEAD goes back to HEAD (a staged deletion included), a staged new file or an untracked one is removed, and a staged rename goes back to its old name. Like `gitDiscardAll` it keeps a copy first for 7 days and names it in `undo` for `gitRestoreDiscarded`; when the copy can't be made nothing is discarded. `paths` is echoed. Only when `features` has `"gitDiscardFiles"`. Inline |
| `{ "t": "gitRestoreDiscarded", "project": "<name>", "id": "<id>" }` | `{ "t": "gitRestoreDiscarded", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — Undo for a discard: puts the copy `gitDiscardAll` or `gitDiscardFiles` named back (`git stash apply`, merging with anything changed since), then forgets it. When a file it holds exists again nothing is restored and the copy is kept; with conflicts the files are restored with conflict markers and the error says so. The phone reloads the `git` snapshot either way. Inline; older Macs never answer it |
| `{ "t": "gitWatch", "project": "<name>" }` | `{ "t": "gitWatch", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — starts watching the project's working tree **for this connection**; while watched, the desktop sends a debounced `git-changed` push (below) on each burst of file changes so the review screen self-refreshes. Watching an already-watched project is a no-op (still `ok:true`). The watch is scoped to the connection and is dropped on `gitUnwatch`, disconnect, and device revocation. Inline |
| `{ "t": "gitUnwatch", "project": "<name>" }` | `{ "t": "gitUnwatch", "project": "<name>", "ok": true }` — stops watching the project for this connection (no-op if it wasn't watched). Inline |
| `{ "t": "gitGenMessage", "project": "<name>", "files": ["<path>"…], "parts"?: Picks, "account"?: "<id>", "agent"?: "<cli>", "model"?: "<model>" }` | `{ "t": "gitGenMessage", "project": "<name>", "ok": true, "message": "…", "retried"?: Retried }` / `{ "ok": false, "error": "…", "limit"?: LimitStop }` — AI-drafts a commit message from the diff of the given files, and of only the ticked changes of the files in `parts`. Async (AI). Uses the desktop's persisted AI settings (`aiCli` default `claude`, `aiModel`, `aiEffort`, `aiFast`). See **Claude limits on AI writing** below for `account`, `agent`, `model`, `limit` and `retried` |
| `{ "t": "gitGenPr", "project": "<name>", "account"?: "<id>", "agent"?: "<cli>", "model"?: "<model>" }` | `{ "t": "gitGenPr", "project": "<name>", "ok": true, "title": "…", "body": "…", "retried"?: Retried }` / `{ "ok": false, "error": "…", "limit"?: LimitStop }` — AI-drafts a PR title and description for the current branch vs the default branch. Async (AI); same AI settings and limit fields as `gitGenMessage` |
| `{ "t": "gitCreatePr", "project": "<name>", "title": "…", "body": "…", "draft"?: bool, "closeIssue"?: bool }` | `{ "t": "gitCreatePr", "project": "<name>", "ok": true, "url": "<pr url>" }` / `{ "ok": false, "error": "…" }` — pushes the current branch and opens a PR via the `gh` CLI against the default branch, returning its URL. Optional `draft: true` opens it as a draft (`gh pr create --draft`); omitted means ready for review, and older Macs ignore it. On a branch with an `issue` (see `git`), the body gets a line "Closes #N" unless it closes that issue already; `closeIssue: false` leaves the body as it is. Async (network) |
| `{ "t": "gitScanSecrets", "project": "<name>", "files": ["<path>"…], "parts"?: Picks }` | `{ "t": "gitScanSecrets", "project": "<name>", "ok": true, "findings": [{ "path", "line", "rule", "masked" }…] }` / `{ "ok": false, "error": "…" }` — the desktop commit dialog's look for credentials (`git_scan_secrets`): well-known key formats and `.env` files in the lines the given files add against HEAD, untracked files included. `line` is 1-based (`0` for a finding about the whole file), `rule` names what it looks like ("Stripe secret key", "Environment file"), and `masked` shows only the key's kind and last characters (`sk_live_••••Qx`) — the secret itself never leaves the Mac. The phone asks before a commit and, with findings, offers to leave those files out, ignore a line, or commit anyway; a Mac without `"gitScanSecrets"` commits as before. Async (worker) |
| `{ "t": "gitFileParts", "project": "<name>", "path": "<path>", "reqId": "<id>" }` | `{ "t": "gitFileParts", "project": "<name>", "path": "<path>", "reqId": "<id>", "ok": true, "file": { "stamp": "…", "diff": "@@ …", "parts": N, "modeChanged": bool }\|null }` / `{ "ok": false, "error": "…" }` — a changed file as the separate changes a commit can take. A change is one unbroken run of `+` and `-` lines in `diff`, numbered from 0 in order; `parts` is how many there are, and a phone that counts another number offers the file whole. `file` is null for a file that only goes in whole: a new, deleted, renamed, binary or conflicted one, a symlink or a submodule. With `modeChanged` the file's permissions changed too, which go in only with all of its changes. The commit then sends `Picks` = `[{ "path", "stamp", "parts": [<number>…] }…]` for the files it takes some changes of, each left out of `files`. `stamp` names the two versions the changes are between: when the file isn't at that version any more the commit is refused ("`src/billing.ts` changed after you picked its changes. Check it again."), and nothing goes in. The phone reads the file again whenever its diff changes and keeps the ticks on the same changes, or says that they moved. Only sent to a Mac with `"gitCommitParts"`: an older one would ignore `parts` and commit without those files. Async (worker) |
| `{ "t": "gitBranchFiles", "project": "<name>" }` | `{ "t": "gitBranchFiles", "project": "<name>", "ok": true, "base": "<branch>", "range": "since"\|"unpushed", "commits": N, "files": [{ path, status, staged }…] }` / `{ "ok": false, "error": "…" }` — every file the branch's own commits changed, uncommitted work left out: against `origin/<default>` (else the local default branch) when the branch isn't the default one (`range: "since"`, `base` its name), else against the upstream it hasn't pushed to (`range: "unpushed"`, `base` like `origin/main`). `base: ""` with no `files` when there's nothing to compare with (the default branch without an upstream, a detached HEAD). `commits` counts the branch's commits in that range. Only when `features` has `"gitBranchDiff"`. Async (worker) |
| `{ "t": "gitBranchDiffs", "project": "<name>", "paths": ["<file>"…] }` | `{ "t": "gitBranchDiffs", "project": "<name>", "ok": true, "files": [{ "path", "diff", "binary", "truncated" } \| { "path", "error" }…] }` / `{ "ok": false, "error": "…" }` — `gitDiffs` for the same range as `gitBranchFiles` (`<base>...HEAD`), with its binary detection and ~400 KB cap per file. Async (worker) |
| `{ "t": "gitTurnFiles", "project": "<name>" }` | `{ "t": "gitTurnFiles", "project": "<name>", "ok": true, "turn": { "base", "head", "at", "agent", "running", "files": [{ path, status, staged }…] }\|null }` / `{ "ok": false, "error": "…" }` — what the last turn an agent took in the project's folder changed: the files as it started (`base`) against the files as it left them (`head`), two copies the Mac saves around every turn, so changes made before or after aren't in it. `at` is when it started (ms) and `agent` whose it was (`"claude"`, `"codex"`, …). While it's `running`, `head` is the files now: ask again after a `git-changed`. A turn that changed nothing leaves the one before it; `turn: null` when there's none to show. Only when `features` has `"gitLastTurn"`. Async (worker) |
| `{ "t": "gitTurnDiffs", "project": "<name>", "base": "<base>", "head": "<head>", "paths": ["<file>"…] }` | `{ "t": "gitTurnDiffs", "project": "<name>", "ok": true, "base": "<base>", "head": "<head>", "files": [{ "path", "diff", "binary", "truncated" } \| { "path", "error" }…] }` / `{ "ok": false, "error": "…" }` — `gitDiffs` between the two copies a `gitTurnFiles` named. Async (worker) |
| `{ "t": "gitPrDiscussion", "project": "<name>" }` | `{ "t": "gitPrDiscussion", "project": "<name>", "ok": true, "discussion": PullRequestDiscussion\|null, "prompt"?: "<text>" }` / `{ "ok": false, "error": "…" }` — the review on the branch's pull request, as the desktop's "@" menu reads it (`gh pr view` and the line comments): `{ number, title, url, body, notes: [{ kind: "review"\|"line"\|"comment", author, body, state, path, line, createdAt }…] }`, notes oldest first; `state` is a review's verdict (`APPROVED`, `CHANGES_REQUESTED`, …), `path`/`line` place a line comment. `null` when the branch has no pull request. `prompt` is what an agent is told to address it, the thread written as the desktop's "@" menu writes it. Only when `features` has `"gitPrDiscussion"`. Async (worker) |
| `{ "t": "gitReviewThreads", "project": "<name>", "number": <pr number> }` | `{ "t": "gitReviewThreads", "project": "<name>", "number": <n>, "ok": true, "threads": [ReviewThread…], "prompt": "<text>" }` / `{ …, "ok": false, "error": "…" }` — the review comments still open (unresolved) on pull request `number` (a GitLab merge request's iid), as the desktop's PR card lists them: `gh api graphql` `reviewThreads`, or GitLab's resolvable discussions. Each `ReviewThread` is `{ id, path, line: number\|null, outdated: bool, url, comments: [{ author, body, createdAt }…] }`, threads and comments oldest first; `id` names it in a reply or resolve; `path` opens with `fileChunk` and is always inside the project (`./~/x` for a folder named `~`), empty when the comment's file leads out of it, so the phone shows no file to open; `outdated` says its lines have changed since. `prompt` is what an agent is told to address them all (empty with none). Only when `features` has `"gitReviewThreads"`. Async (worker) |
| `{ "t": "gitReviewReply", "project": "<name>", "number": <n>, "thread": "<id>", "body": "<text>" }` | `{ "t": "gitReviewReply", "project": "<name>", "number": <n>, "thread": "<id>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — replies to an open review comment on GitHub (or GitLab) as the Mac's signed-in `gh` (`glab`) account; an empty `body` is refused. Ask `gitReviewThreads` again to show it. Only when `features` has `"gitReviewThreads"`. Async (worker) |
| `{ "t": "gitReviewResolve", "project": "<name>", "number": <n>, "thread": "<id>" }` | `{ "t": "gitReviewResolve", "project": "<name>", "number": <n>, "thread": "<id>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — marks an open review comment resolved. Only when `features` has `"gitReviewThreads"`. Async (worker) |
| `{ "t": "gitIssues", "project": "<name>", "fresh"?: bool, "reqId"?: <any> }` | `{ "t": "gitIssues", "project": "<name>", "reqId"?: <any>, "ok": true, "issues": [{ "number": N, "title", "url", "author", "labels": ["…"], "branch" }…] }` / `{ "ok": false, "error": "…" }` — the repository's open issues, newest first (100 at most), as the desktop's "@" menu lists them: read through `gh`, or `glab` for GitLab, and kept for two minutes unless `fresh`. `branch` is what a worktree started from the issue calls its branch. An error (no remote, a CLI that isn't installed or signed in) just leaves the menu without issues. The phone's Issues list (Git › Issues) asks `fresh` with a `reqId`, echoed back, as it opens and when it's pulled down. Only when `features` has `"gitIssues"`. Async (worker) |
| `{ "t": "gitIssue", "project": "<name>", "number": N, "reqId": <any> }` | `{ "t": "gitIssue", "project": "<name>", "number": N, "reqId": <any>, "ok": true, "issue": { "number": N, "title", "url", "mention", "prompt" } }` / `{ "number": N, "reqId": <any>, "ok": false, "error": "…" }` — one issue and its comments. Picking it in the "@" menu replaces the typed "@fragment" with `mention` verbatim, the fenced block the desktop puts there; `prompt` is what an agent started on the issue is told. Only when `features` has `"gitIssues"`. Async (worker) |
| `{ "t": "startFromIssue", "project": "<name>", "number": N, "title": "…", "agent": "<id>", "model"?: "…", "effort"?: "…", "prompt": "…", "where": "worktree" \| "here", "closeIssue"?: bool, "url"?: "…", "from"?: "<branch>", "reqId": <any> }` | `{ "t": "startFromIssue", "number": N, "reqId": <any>, "ok": true, "project": "<name>" }` / `{ "number": N, "reqId": <any>, "ok": false, "error": "…" }` — Git › Issues › an issue › Start: an agent on the issue, `prompt` its first prompt (the issue's `prompt` from `gitIssue`, as the user left it), `agent`, `model` and `effort` as `newTerminal` takes them. `where: "worktree"` makes a new worktree of the project, as the desktop's New worktree dialog does From issue…: its branch is the issue's `branch` (with `-2` and so on while that's taken), and unless `closeIssue` is `false` the branch is linked to the issue, so the `git` reply's `issue` names it and `gitCreatePr` closes it; `closeIssue: false` only names the branch. The worktree's label is the issue's number and title ("#431 Retry failed webhooks", with " 2" and so on while that's taken), and its About is `url`, the issue's `url` from `gitIssues` (none without it). `from` is the branch it starts from, `main` or `origin/main` (only when `features` has `"worktreeFrom"`); left out or blank, it starts from the commit the project is on, and a branch the project doesn't have fails the request. `"here"` starts the agent in the project itself. The reply comes once the worktree is made and the tab asked for; `project` is where the agent works (the new worktree's name), which the phone opens. The tab needs lpm's window open on the Mac, as `newTerminal` does. Only when `features` has `"startFromIssue"`. Async (worker) |
| `{ "t": "prReviewRequests", "project": "<name>" }` | `{ "t": "prReviewRequests", "project": "<name>", "ok": true, "prs": [WaitingPr…] }` / `{ …, "ok": false, "error": "…" }` — the open pull requests in the project's GitHub repository that ask the Mac's signed-in `gh` account for its review (`gh pr list --search "review-requested:@me"`), most recently updated first but one built on another after it, 50 at most. `WaitingPr` is `{ number, title, author, additions, deletions, changedFiles, isDraft, checks: "pass"\|"fail"\|"pending"\|"none", stack?: { place, of, on?, base } }`: `stack` says where it stands among the repository's open pull requests built on one another, whoever reviews them. `place` is 1 for the one to merge first, `of` how many there are from that one to the last built on this, `on` the pull request it's built on (absent for the first) and `base` the branch it merges into. It's absent for one that stands alone and from an older Mac. A GitLab repository answers `ok: false`. The phone asks at most once a minute unless the list is open. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prReview", "project": "<name>", "number": N }` | `{ "t": "prReview", "project": "<name>", "number": N, "ok": true, "pr": PrDetails, "discussion": PrDiscussion\|null }` / `{ …, "ok": false, "error": "…" }` — one pull request opened for review, whichever branch the project has checked out. `PrDetails` is `{ number, title, url, body, author, additions, deletions, changedFiles, isDraft, state, headSha, base, head, checks, mine: bool, reviewers: [{ login, state: "approved"\|"changes"\|"commented"\|"waiting" }…] }`: `mine` says the viewer opened it (GitHub takes only a comment then), `headSha` is its latest commit, `reviewers` lists those asked (waiting) before those who reviewed, by their latest verdict. `discussion` is shaped as `gitPrDiscussion`'s. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prFiles", "project": "<name>", "number": N }` | `{ "t": "prFiles", "project": "<name>", "number": N, "ok": true, "files": [PrFile…], "more": bool, "commit": "<sha>" }` / `{ …, "ok": false, "error": "…" }` — the pull request's files as GitHub has them (`pulls/N/files`), without checking its branch out: `PrFile` is `{ path, previousPath?, status: "added"\|"modified"\|"deleted"\|"renamed", additions, deletions, diff, binary, truncated, tooBig, contents? }`, `diff` its hunks (each capped as `gitDiff` caps a file; `tooBig` once the reply passes 3 MiB) and `contents` a name for what the file holds: the phone's Viewed mark on it stays until that changes, or until the next commit from a Mac that leaves it out. `more` says GitHub has more than the first 100. `commit` is the one these diffs are of: the phone leaves its review on it, so a push in the meantime can't move a note onto another line. When `prReview` then names another `headSha`, it asks for the files again and moves each note to where its line is now; a note whose line is gone, or can't be told from another, goes into the review's summary. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prSubmitReview", "project": "<name>", "number": N, "verdict": "comment"\|"approve"\|"changes", "body": "…", "commit": "<sha>", "notes": [{ "path", "line": N, "side": "RIGHT"\|"LEFT", "body" }…] }` | `{ "t": "prSubmitReview", "project": "<name>", "number": N, "ok": true, "verdict": "…" }` / `{ …, "ok": false, "error": "…" }` — sends the review as the Mac's `gh` account: Comment, Approve or Request changes, with its summary and a comment on each noted line (`side` `RIGHT` names the new file's line, `LEFT` a removed line's old one), left on `commit` when given, the one `prFiles` named. Request changes needs a `body`; Comment needs a `body` or a note. The phone sends it only on a live link, so a reconnect never sends it twice. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prReviewers", "project": "<name>", "number": N }` | `{ "t": "prReviewers", "project": "<name>", "number": N, "ok": true, "reviewers": { "requested": ["login"…], "reviewed": [{ login, state }…], "candidates": ["login"…] } }` / `{ …, "ok": false, "error": "…" }` — who reviews the branch's own pull request, and who else could: the repository's assignable people, the author left out, sorted. A team reads as `org/slug`. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prSetReviewers", "project": "<name>", "number": N, "add": ["login"…], "remove": ["login"…] }` | `{ "t": "prSetReviewers", "project": "<name>", "number": N, "ok": true }` / `{ …, "ok": false, "error": "…" }` — asks `add` to review and stops asking `remove` (`gh pr edit`). Sent only on a live link. Only when `features` has `"prReview"`. Async (worker) |
| `{ "t": "prUpdateBranch", "project": "<name>", "number": N }` | `{ "t": "prUpdateBranch", "project": "<name>", "number": N, "ok": true, "upToDate": bool, "pulled"?: "here"\|"changes"\|"unpushed"\|"otherBranch"\|"failed"\|null }` / `{ …, "ok": false, "error": "…" }` — merges the base branch's new commits into the pull request's branch on GitHub (`gh pr update-branch`), as the CI sheet's Update Branch does when GitHub says it's behind; the checks run again. The Mac then fast-forwards the project's folder to the new commit when it's clean and on that branch, and `pulled` says how that went: `here` when it did, `changes` with uncommitted changes in the folder, `unpushed` with commits GitHub doesn't have, `otherBranch` when another branch is checked out, `failed` when the pull didn't work, `null` when `upToDate`. It's absent from an older Mac, which never pulls. Sent only on a live link. Only when `features` has `"prReview"`. Async (worker) |

#### Claude limits on AI writing

When a Claude run writing a commit message, PR text, a branch name or a
`transform` stops at its account's limit, the reply's `error` is a sentence
("Main login hit its 5-hour limit. Work has room.") and, from a Mac whose
`features` has `"aiLimit"`, `limit` is the stop as a **LimitStop** (the shape a
terminal's `limitStop` has, see Terminal): `kind`, `account`, `accountLabel`,
`window`, `model`, `resetsAt`, and `offer` (the account the Mac's pool would
pick instead, with its usage) or `firstFree` (every account is out; the one that
resets first). `offer` and `firstFree` are there only while account switching
is on; never for a hold. With `limit` comes `agents`: the other agents the Mac
has (`"codex"`, `"gemini"`, `"opencode"`), in that order. The Mac has already
filed the limit against the account, so its next run starts elsewhere.

A run on Codex, Gemini or OpenCode whose plan ran out (Codex's "You've hit your
usage limit") comes back the same way, with `agent`: the CLI that ran out.
`account` is empty, `accountLabel` the agent's name ("Codex"), and there's no
`window`, `offer` or `firstFree`; `resetsAt` is the time the CLI said to try
again, or 0. Its headline is "<accountLabel> hit its usage limit" and its
detail "Another AI can write it instead.". `agents` then lists every other
installed agent, `"claude"` first, and never the one that ran out, so the
button is **Generate with Claude Code**. **Other AI** lists the Mac's Claude
accounts while switching is on (resend with `"account"` and `"agent":
"claude"`), then the rest of `agents`. The Mac's settings never retry it by
themselves.

The commit and PR sheets show it as the desktop's strip does, in place of an
alert: the headline and reset, the detail line, and one button: **Generate on
<offer.label>** (resend with `"account": offer.account`; add "once" when the
project always uses one account), **Generate with <Model>** for `kind:
"model"` (resend with `"model"`: `"sonnet"` after an Opus or Fable limit,
else `"opus"`), or once every account is out **Generate with <Agent>** for the
first of `agents` (resend with `"agent": "<cli>"`, which runs on
that agent's default model). **Other account** lists the Mac's Claude accounts
(`claudeAccounts`) to resend on, the one that ran out greyed. A hold offers no
account, only another agent. Send `account`, `agent` and `model` only to a Mac
with `"aiLimit"`.

A request without `account`, `agent` or `model` that stops at a limit is tried
once more as the Mac's settings say (Settings › Git › Written by AI): with
`aiOnLimit: "switch"` on the offered account, or once every account is out
with `aiLimitFallback` (another agent). Its reply then carries **Retried** =
`{ "from": "<label of the account that ran out>", "account"?: "<id>", "label"?:
"<who wrote it>", "agent"?: "<cli>" }`; the sheet shows "Written on <label>"
(or "Written with <Agent>") under the result.

#### Commit history

The desktop's **History** (the project Git submenu): the current branch's commits,
newest first, each one's changed files, and one file's patch. Each runs on a worker
thread on the Mac, so the reply arrives asynchronously. Only when `features` has
`"gitHistory"`.

| Request | Reply |
|---|---|
| `{ "t": "gitChecks", "project": "<name>" }` | `{ "t": "gitChecks", "project": "<name>", "ok": true, "branch": "<checked-out branch>", "pr": { "number", "url", "title", "checks": [Check…] }\|null, "commit": { "sha", "title", "url", "checks": [Check…] }\|null, "fixPrompt"?: "<text>", "fixLoopPrompt"?: "<text>", "fixLoop"?: FixLoop }` / `{ …, "ok": false, "error": "…" }` — how CI stands, as the desktop footer's checks pill shows it. A branch with an **open** pull request answers its checks in `pr` (heading "Checks on #N") and `commit: null`; any other branch answers `pr: null` and, in `commit`, the commit its upstream points at, the last one pushed (heading "Checks on <branch> · <7-char sha>", `title` under it). From a Mac whose `features` has `"gitMerge"`, `pr` also carries `isDraft` and `merge`: `{ "mergeable": "MERGEABLE"\|"CONFLICTING"\|"UNKNOWN", "state": "<GitHub mergeStateStatus>", "review": "APPROVED"\|"CHANGES_REQUESTED"\|"REVIEW_REQUIRED"\|"", "head": "<head sha>", "base": "<branch it merges into>", "methods": ["merge"\|"squash"\|"rebase"…], "deletesBranch": bool }` — `methods` are the ones the repository allows, in GitHub's order, and `deletesBranch` says GitHub deletes a merged branch by itself. The CI sheet offers a merge above the checks unless something fails: a draft, a `CONFLICTING` or `DIRTY` one, `BEHIND` and `BLOCKED` (by `review` when it says why) say why it can't; while checks run, or `state` is anything else unknown, it waits (asking again 3 s after an unknown state); `CLEAN`, `HAS_HOOKS` and `UNSTABLE` are "Ready to merge", with a method picker when there's more than one, a Delete branch switch when `deletesBranch` is false, and "Merge #N" behind the risky-action confirmation. `commit` lists each check's newest result for that branch over its last 8 pushes, since a workflow that only runs for some paths skips some commits; a result from an earlier push carries that push's short sha in `commit`. Only runs GitHub made for the branch count, never a tag's or a merged branch's. Both are `null` with no upstream, no GitHub or GitLab remote, or no `gh` (`glab` for GitLab) on the Mac: show nothing. On GitLab, `pr` is the merge request: its `url` holds `/-/merge_requests/`, so call it a merge request, write it `!N` rather than `#N`, name GitLab where the sheet says GitHub, and link `<url>/pipelines` in place of `<url>/checks`; a check's `url` is its job's, `…/-/jobs/<id>`. **Check** = `{ "name", "workflow", "state": "pass"\|"fail"\|"pending"\|"skipped", "url", "commit"?, "startedAt"?, "completedAt"?, "usualSeconds"? }`: `startedAt` and `completedAt` are ISO 8601 times, left out while it waits or runs, and `usualSeconds` is how long it usually takes, the median of its recent passed runs on the default branch and in merged pull requests, once the Mac knows. The Mac reads those at most once an hour, so the first reply can come without them and be followed by a second one that has them. Count the checks that aren't `skipped`: any `fail` makes the pill red with "N failing", else any `pending` amber with "N running", else green; none counted, no pill. Sort the list failing, running, passed, skipped, by name within each, with "1 of 3 passed" ("All passed") beside the heading. After the name goes how it stands in time, then `on <commit>`: "1m 20s, usually 2m" while it runs (over a bar of the time so far against the usual, never past 95%), "Waiting" before it starts, "Passed in 22s", "Failed after 1m 48s", "Skipped", and nothing when the times are missing. `workflow` goes under the name when the list has more than one (a check with none, such as Vercel, does not count as one). A job run again from the phone loses its old times until the Mac says more. `fixPrompt` (present while something fails) is what the desktop's Fix with … items send: offer the agents New Tab offers, less the agent actions that start on a task of their own (see **Fixing CI** below), one Fix with … row each, a split button or menu as one row with its items to pick from; a bare agent starts with `newTerminal` (`agent` and `prompt`), an agent action with `runAction` and `prompt` (after its inputs and confirmation) when `features` has `"actionPrompt"`. `resolvePrompt` (present while an open pull request is `CONFLICTING` or `DIRTY`) is the same for its conflicts: the sheet offers one Resolve with … row per agent under "Can't merge yet", started the same way. While the checkout runs ahead of its upstream (`git`'s `ahead`), say so: "N commits not pushed yet. These checks are for <sha>, the last one you pushed." Asks GitHub, so it runs off the read loop and the reply arrives **asynchronously**. Ask again on `git-changed`, and every 20 s while a check is pending (60 s otherwise) while it's on screen. Only when `features` has `"gitChecks"` |
| `{ "t": "gitMergePr", "project": "<name>", "number": N, "method": "merge"\|"squash"\|"rebase", "head": "<sha>", "deleteBranch": bool }` | `{ "t": "gitMergePr", "project": "<name>", "ok": true, "number": N, "deletedBranch": bool }` / `{ …, "ok": false, "error": "…" }` — merges pull request `number` with `gh pr merge <number> --<method> --match-head-commit <head>`, so it merges only while its head is still the commit the phone was shown (`merge.head`); `gh`'s own message comes back as `error` when GitHub refuses. With `deleteBranch`, the Mac then deletes the branch on GitHub (`gh api -X DELETE repos/{owner}/{repo}/git/refs/heads/<branch>`, never a fork's), unless the repository deletes merged branches by itself; `deletedBranch` says whether it's gone. The Mac's working copy is not touched: its branch stays checked out. Afterwards ask `gitChecks` and `git` again. Asynchronous. Only when `features` has `"gitMerge"` |
| `{ "t": "gitMergePrWhenReady", "project": "<name>", "number": N, "title": "<pr title>", "method": "merge"\|"squash"\|"rebase", "deleteBranch": bool, "bypass": bool }` | `{ "t": "gitMergePrWhenReady", "project": "<name>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — arms the Mac's own wait to merge (the desktop PR card's "When checks pass"): it asks GitHub every 20 s (every minute while a `ciFixLoop` runs) and merges the moment the last check passes, with `--match-head-commit` on the head it sees then; it stops when a check fails (one a running `ciFixLoop` is on is that loop's to fix), the pull request closes, turns draft or conflicts, a review is required or changes are asked for, or checks still run after 6 hours. It follows pull request `number`, whatever branch the checkout moves to meanwhile, and holds until the newest commit has been there for a minute, since GitHub lists a push's checks a moment after it lands. With `"needsChecks": true` it leaves a commit that no check ran on to the person instead of merging it. With `bypass` (only when `merge.canBypass` was true) it merges past rules that still hold it back once checks pass. One wait per checkout, replacing an earlier one (which ends as `stopped` when it was for another pull request, just before the new one's `waiting`); it lives as long as lpm runs. Inline. Only when `features` has `"gitMergeWhenReady"` |
| `{ "t": "gitMergePrCancel", "project": "<name>" }` | `{ "t": "gitMergePrCancel", "project": "<name>", "ok": true }` — stops that wait. Inline. Only when `features` has `"gitMergeWhenReady"` |
| *(server push)* | `{ "t": "gitMergeWatch", "project": "<name>", "watch": MergeWatch }` — to every phone whenever a wait is armed, cancelled or ends, wherever it was armed (desk or phone), once per project at that checkout. A wait that merged or stopped also reaches a phone that is away, as that branch's `ci` alert ("storefront · Merged #12" with the pull request's title, or "storefront · Stopped waiting to merge #12" with why). Only when `features` has `"gitMergeWhenReady"` |

| `{ "t": "ciFixLoop", "project": "<name>", "on": true, "agent": "<the Fix with … row's agent, e.g. Claude Code>" }` / `{ "t": "ciFixLoop", "project": "<name>", "on": false }` | `{ "t": "ciFixLoop", "project": "<name>", "ok": true, "loop": FixLoop\|null }` / `{ …, "ok": false, "error": "…" }` — Keep fixing until green. `on: true` arms it for the project, replacing a loop already running there: the CI sheet sends it when the switch is on and a Fix with … row is picked, **right before** opening that row's tab with `fixLoopPrompt` in place of `fixPrompt`. The Mac takes the next tab the project opens (or, for an action that reuses its tab, the one whose agent starts working) as the fix tab, waits for the agent to push, follows that push's checks, and when one fails again types the failing checks into the same tab (as a notification reply is typed), up to 3 rounds. It stops when the checks pass, after round 3 still fails, when the agent asks something (`Waiting`), finishes its turn or quits without pushing, its tab closes, a check that failed before doesn't run again, or GitHub can't be read; `on: false` cancels it. The desktop's Board also arms one as it opens a pull request (Ship it), before anything has failed: it is `watching` at round 0 ("Nothing has failed" in place of "Round N of 3"), the first failure opens the fix tab on the computer the project is on, and checks that pass with no round used end it without an alert. A `gitMergePrWhenReady` wait armed for the same checkout holds while the loop runs. A loop that passes then leaves the news to that merge (`merges` is its pull request's number, and there is no alert); one that stops takes the merge with it, which ends as `cancelled`, and says "#N wasn't merged." in its own `detail`. An error when the project is an SSH project or its branch has no upstream. Every change after the reply (each round, the push, the end) reaches **every** phone as this same frame, `loop` carrying the state, so a phone that wasn't the one asking keeps up too. The loop's end is one alert — the Mac's banner and a `ci` notification under the branch's CI key (`ci:<project>/<branch>`), "CI passed after 2 rounds · fixed by Claude Code" or "Stopped fixing CI: <why>" — and the push watcher's own CI alerts for that branch stay quiet while it runs and for 10 minutes after. A cancel says nothing. **FixLoop** = `{ "project", "agent", "branch", "round": N (0 while nothing has failed yet), "maxRounds": 3, "state": "starting"\|"fixing"\|"watching"\|"passed"\|"stopped"\|"cancelled", "sha": "<short sha being fixed or watched>", "detail": "<one line>", "reason"?: "<why it stopped>", "progress": 0…1, "merges"?: N }`; `detail` is what to show under "Round N of 3" ("Claude Code pushed 7c41e2a · watching the new run", "CI passed after 2 rounds", the reason it stopped), `progress` a bar. `gitChecks` carries the project's loop as `fixLoop` while it runs and for 10 minutes after it ends, and `fixLoopPrompt` beside `fixPrompt`. The sheet shows a "Keep fixing until green" switch at the top of its Fix with … section while something fails and nothing runs; while a loop runs (`starting`, `fixing`, `watching`) the switch stays on above "Round N of 3", `detail`, the bar and a Stop button (`on: false`), in place of the Fix with … rows; an ended loop's `detail` shows once under the switch. Only when `features` has `"ciFixLoop"` |
| `{ "t": "gitChecksRerun", "project": "<name>", "runIds": ["<GitHub Actions run id>"…] }` | `{ "t": "gitChecksRerun", "project": "<name>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — runs the failed jobs of each run again (`gh run rerun <id> --failed`; on GitLab, `glab` retries each job). The run ids are the digits after `/actions/runs/`, or on GitLab after `/-/jobs/`, in the failing checks' `url`s, each once. The failed checks then show as pending: ask `gitChecks` again. Asynchronous. Only when `features` has `"gitChecks"` |
| `{ "t": "gitCheckLog", "project": "<name>", "url": "<check url>" }` | `{ "t": "gitCheckLog", "project": "<name>", "url": "<check url>", "ok": true, "step": "<failed step>", "lines": ["…"…], "more": bool }` / `{ …, "ok": false, "error": "…" }` — why a check failed: `gh run view <run> --job <job> --log-failed` for a GitHub Actions check (`url` names the run and job, as `checks[].url` does), the step that failed and its last 40 lines, timestamps, colours and `##[group]` markers removed, `##[error]` written as `Error:`. `more` says earlier lines were left out. Any other check has no log here (`ok: false`). Only when `features` has `"gitCheckLog"`. Async (worker) |
| `{ "t": "gitCommitChecks", "project": "<name>" }` | `{ "t": "gitCommitChecks", "project": "<name>", "ok": true, "commits": [{ "sha": "<full hash>", "state": "fail"\|"pending"\|"pass" }…] }` / `{ …, "ok": false, "error": "…" }` — how each of the branch's last pushes did by itself, newest first, without the results `gitChecks` carries over from earlier pushes, as the desktop's branch card and History rows show it. Any failing check makes a commit `fail`, else any running one `pending`, else `pass`. A commit with no checks, or only skipped ones, is left out; the list is empty with no upstream, no GitHub remote, or no `gh` on the Mac. History draws the state as an icon on the right of a pushed commit's row, under its age: a red cross, an amber spinner or a green check, read aloud as "CI failed", "CI running" or "CI passed". A commit no remote has keeps its "↑". Ask with each load of the newest page, and every 20 s while a commit is `pending` and History is on screen. Asks GitHub, so it runs off the read loop and the reply arrives **asynchronously**. Only when `features` has `"gitCommitChecks"` |
| `{ "t": "gitHistory", "project": "<name>", "skip": N, "limit": N }` | `{ "t": "gitHistory", "project": "<name>", "skip": N, "ok": true, "commits": [HistoryCommit…], "hasMore": bool }` / `{ …, "ok": false, "error": "…" }` — a page of `HEAD`'s log: `limit` commits (default 100, at most 1000) after skipping `skip`. `hasMore` says an older page exists. A repository without commits yet answers an empty list |
| `{ "t": "gitHistorySearch", "project": "<name>", "query": "<text>" }` | `{ "t": "gitHistorySearch", "project": "<name>", "query": "<text>", "ok": true, "commits": [HistoryCommit…], "hasMore": bool }` / `{ …, "ok": false, "error": "…" }` — the branch's commits that `query` finds, newest first, up to 200 (`hasMore` when there are more): by message, every word somewhere in it, or by author, hash (from 4 characters) or changed file, each matched by the whole query. `query` is echoed, so an answer to an earlier one is dropped. Only when `features` has `"gitHistorySearch"` |
| `{ "t": "gitCommitFiles", "project": "<name>", "hash": "<sha>" }` | `{ "t": "gitCommitFiles", "project": "<name>", "hash": "<sha>", "ok": true, "files": [CommitFile…] }` / `{ …, "ok": false, "error": "…" }` — what the commit changed against its first parent, so a merge shows what it brought in and a root commit shows everything |
| `{ "t": "gitCommitPatch", "project": "<name>", "hash": "<sha>", "path": "<file>", "oldPath"?: "<file>" }` | `{ "t": "gitCommitPatch", "project": "<name>", "hash": "<sha>", "path": "<file>", "ok": true, "diff": "<unified diff>", "truncated": bool }` / `{ …, "ok": false, "error": "…" }` — one file's patch in the commit; pass a renamed file's `oldPath`. Capped at ~400 KB like `gitDiff` |

From a Mac whose `features` has `"gitMergeWhenReady"`, `gitChecks` also carries
`mergeWatch` while a wait is armed for the checkout (also one armed at the
desk), and `merge.canBypass` while `state` is `BLOCKED` or `BEHIND`: whether
GitHub lets whoever `gh` is signed in as merge past the rules
(`viewerCanMergeAsAdmin`). **MergeWatch** = `{ "path", "number", "title",
"method", "deleteBranch", "bypass", "needsChecks", "state": "waiting"\|"merged"\|"stopped"\|"cancelled", "reason"?, "deletedBranch", "base"?, "fixPrompt"? }`
(`base` is the branch it merges into, absent until the Mac has read the pull
request and from an older one).
The CI sheet then offers, while checks run, **Merge When Checks Pass** (method
and Delete branch as for a ready merge; behind the risky-action confirmation)
instead of only "Waiting for checks"; with a wait armed it shows "Merges when
checks pass" with **Cancel Merge** in place of the merge controls. A
pull request held back by rules (`BLOCKED` without a review asked for, or
`BEHIND`) with `canBypass` gets **Bypass Rules and Merge**, which sends
`gitMergePr` with `"bypass": true` (`gh pr merge --admin`) behind the
risky-action confirmation. A `gitMergeWatch` that ends shows "Merged #N" or
"Stopped waiting to merge #N" and why, and asks `gitChecks` again.

The sheets that create a pull request (Create Pull Request and Auto Create PR) offer the
same merge once it exists, from a Mac whose `features` has `"gitMerge"`: under "Pull
request created", a row with how its checks stand ("2 running", opening the CI sheet),
then the CI sheet's merge controls. They read `gitChecks` and take its `pr` only when its
number is the one in the created `url`. GitHub lists a new pull request's checks a moment
after it opens and until then it looks ready to merge, so for 15 s one without checks
shows "Asking GitHub which checks will run" and is asked about every 3 s; afterwards every
20 s while a check runs. While armed they add "You can close this sheet."; once merged,
"Merged #N" stays until the sheet closes.

**HistoryCommit** — `{ hash, short, subject, body, author, email, time, parents, coAuthors, unpushed }`:
`time` is the author time in unix **seconds**; `parents` counts them (2+ is a merge);
`coAuthors` holds each `Co-authored-by` trailer as `"Name <email>"`, which is how the
desktop marks a commit an agent made (Claude, Codex, Gemini, OpenCode); `unpushed` is
true for a commit no remote branch has yet (false everywhere when there is no remote).

**CommitFile** — `{ path, oldPath, status, added, removed }`: `status` is `added`,
`modified`, `deleted` or `renamed`; `oldPath` is set for a rename; `added`/`removed`
are line counts, both `null` for a binary file.

#### Changed pictures

Only when `features` has `"gitPictures"`. Where a review says a file is `binary` and its
name is a picture's (`png`, `jpg`, `jpeg`, `gif`, `webp`, `bmp`, `tif`, `tiff`, `heic`,
`heif`, `avif`, `ico`), the phone shows it before and after instead of "Binary file", each
version read with a `fileChunk` carrying `git`:

**PictureVersion** = `{ "from": "working"|"turn"|"branch"|"commit"|"pr", "side": "old"|"new",
"status"?, "oldPath"?, "base"?, "head"?, "commit"?: "<hash>", "number"?: N }`. `from` is the
review: the uncommitted changes, the last turn's (with its `base` and `head`, only when
`features` has `"gitLastTurn"`), the branch's own (`gitBranchFiles`), one commit (with
`commit`) or a pull request (with `number`). `path`, `status` and `oldPath` are the file's as that review
lists them (`previousPath` for a pull request's); a renamed picture's old side is read
from `oldPath`. The reply is `fileChunk`'s, with `mtime` a stamp of the picture's bytes, so
the same stamp on both sides is the same picture. `missing: true` is a side that isn't
there. One over 10 MB, or left in Git LFS, is refused with a line to show in its place. An
SSH project's are read too. An added picture has only a new side and a deleted one only an
old one, so the phone doesn't ask for the other.

The phone reads a picture while its row is on the screen and lets it go after. The two show
side by side, or one over the other with a slider (Swipe, Fade), both at one scale and
never larger than they are, over their sizes ("512 × 512 · 24 KB"). An SVG keeps its text
diff.

#### Merge conflicts

Only when `features` has `"gitConflicts"`. While a merge, a pull or a rebase left
something to work through, the `git` snapshot carries `merge`, and Review Changes shows
the desktop Merge dialog's conflicts panel above the files:

**MergeState** = `{ "merging": bool, "rebasing"?: true, "source": "<what is being merged in>"|"",
"branch"?: "<the branch being rebased>", "files": [{ "path", "conflicts": N, "firstLine": N,
"resolved": bool, "unmarked"?, "oursOnly"?: N, "theirsOnly"?: N }…], "resolving"?: { "line":
"<what the AI is doing>" } }`. `path` is relative to the project's folder, as in `files`;
`conflicts` counts the `<<<<<<<` lines left in it and `firstLine` is the first one's
1-based line (0 when none is left); `resolved` means staged with no markers left.
`unmarked` says why a file git put no markers in is in conflict: `"oursDeleted"`,
`"theirsDeleted"`, `"bothDeleted"` or `"binary"`.
`oursOnly` and `theirsOnly` count the lines each side has that the other lacks, when Git
can tell. `merging` says a merge is in progress and `rebasing` (sent only when true) a
rebase, so it can be continued or aborted; without either the conflicts are a stash's, or
from an older Mac a rebase's, and only the files can be worked through. In a rebase
`source` is what the branch goes on top of, and `branch` the one being moved, as nothing is
checked out by name meanwhile. `merge` is absent once every file is resolved, or, while
`merging` or `rebasing`, once that is finished.
The title is "Merging `source` into `branch`", "Merging `source`" with no branch,
"Rebasing `branch` onto `source`", or "Merge conflicts" with no source; under it "1 of 3
files resolved" and a bar; each file ends in "2 conflicts", "no markers left" ("deleted in
main", "deleted in both" or "binary file" when `unmarked` says so), "resolved", or
"resolved · kept feat/checkout" and "resolved · took main" for a side picked from here.

The two sides are named after their branches, never "ours" and "theirs": **Keep** is the
branch being worked on and **Take** the one coming in, each by the last part of its name
("Keep checkout", "Take main"), or in full when both end alike, "local main" and "remote
main" when a pull merges a branch into its own copy. In a rebase the branch's own commits
are Git's `theirs`, so there Keep sends `"theirs"`.

| Request | Reply |
|---|---|
| `{ "t": "gitMergeResolve", "project": "<name>" }` | `{ "t": "gitMergeResolve", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — sets AI on the conflicts ("Resolve N with AI"), headless, with the desktop's persisted AI settings: it edits the files and stages what it resolved, and never commits. `ok` means it started; the rest comes as `gitMergeRun` frames. One run per project, whoever started it (the desktop's Merge dialog counts) |
| `{ "t": "gitMergeStop", "project": "<name>" }` | `{ "t": "gitMergeStop", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — stops that run; what it staged stays. Its last `gitMergeRun` has neither `left` nor `error` |
| `{ "t": "gitConflictTake", "project": "<name>", "path": "<path>", "side": "ours"\|"theirs" }` | `{ "t": "gitConflictTake", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — resolves a file with one side's version, whole ("Keep …" and "Take …", see above), and stages it. Async |
| `{ "t": "gitConflictResolved", "project": "<name>", "path": "<path>" }` | `{ "t": "gitConflictResolved", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — stages a file whose conflicts were edited away ("Mark resolved", offered at `conflicts: 0`); one with markers left is an error. Async |
| `{ "t": "gitMergeContinue", "project": "<name>" }` | `{ "t": "gitMergeContinue", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — commits the merge with git's own message, or goes on with the rebase ("Continue rebase"), whose next commit can stop it again; only once every file is `resolved`. Async |
| `{ "t": "gitMergeAbort", "project": "<name>" }` | `{ "t": "gitMergeAbort", "project": "<name>", "ok": true }` / `{ "ok": false, "error": "…" }` — `git merge --abort`, or `git rebase --abort` ("Abort rebase"): the branch and files go back to how they were. The phone asks before it. It also undoes a pull that stopped on conflicts: that `gitPull` error ends "Resolve them to finish it, or abort the merge to undo the pull.", and the alert offers "Undo the Pull" in place of that sentence. Async |

All but `gitMergeResolve` and `gitMergeStop` are refused while AI is at the conflicts,
on the Mac too, whose Merge dialog shows a run a phone started and can stop it. The
phone asks for `git` again after each reply. It sends these only over a live link and
never queues one: an abort that arrived late would undo what was resolved meanwhile.

`gitMergeRun` frame: `{ "t": "gitMergeRun", "project": "<name>", "running": bool, "line"?:
"…", "left"?: N, "merging": bool, "error"?: "…" }` — **broadcast** to
every paired phone as a run starts, says what it's doing (`line`) and ends
(`running: false`). One that ran to its end has `left`, the files that still have
conflicts, and `merging`, whether a merge is left to commit; a stopped one has neither
`left` nor `error`. A phone that missed frames
reads `merge.resolving`, which is there only while a run goes on.

#### Auto Commit, Auto Commit and Push, Auto Create PR

The desktop's AI shortcuts, run **by the desktop end to end**: a run chains
several AI generations and outlives a locked phone's socket, so the desktop keeps
the latest state per project and **broadcasts** every change as a `gitAuto`
frame to every paired phone (not just the one that asked). A phone that
reconnects sends `gitAutoState` for any run it still shows as running. One run
per project: starting while one is running answers with that run instead.

| Request | Reply |
|---|---|
| `{ "t": "gitAuto", "project": "<name>", "kind": "commit"\|"commitPush"\|"pr", "nonce": "<phone-chosen id>" }` | `gitAuto` frames (below), the first right away with every step `pending`. `commit` = AI message, then commit every changed file; `commitPush` = the same, then push (rebasing onto new remote commits when origin moved on, as desktop's auto commit & push does); `pr` = AI branch name + branch (only when on the default branch or detached), commit, push, AI title + description, `gh pr create` against the default branch. Refused up front when there's nothing to submit, or when the branch already has an open PR (`url` set to it). Bad project / unknown kind → `{ "t": "gitAuto", "project": "<name>", "ok": false, "error": "…" }`. AI settings as `gitGenMessage` |
| `{ "t": "gitAutoState", "project": "<name>" }` | One `gitAuto` frame with the project's latest run, or `"run": null` when the desktop holds none (it restarted). Async |
| `{ "t": "gitAutoCancel", "project": "<name>" }` | No direct reply: the run's next `gitAuto` frame has `canceling: true`, then `phase: "canceled"`. Kills an AI generation in flight; a git step already running (commit, push, `gh`) finishes first, and the run stops before the next step |
| `{ "t": "gitAutoSwitchBase", "project": "<name>", "base": "<branch>" }` | `{ "t": "gitAutoSwitchBase", "project": "<name>", "ok": true, "base": "<branch>", "pullError"?: "…" }` / `{ "ok": false, "error": "…" }` — after a PR lands: check out `base`, then pull it with the persisted `gitPull` options. A failed pull still counts as switched and says why in `pullError`. Async |

`gitAuto` frame: `{ "t": "gitAuto", "project": "<name>", "ok": true, "run": GitAutoRun|null }`, where
`GitAutoRun` is `{ runId, nonce?, kind, phase: "running"|"done"|"failed"|"canceled", canceling, steps: [{ id, status, detail? }…], error?, message?, rebased, url?, title?, branch?, base?, limit?: LimitStop, retried?: Retried }` — `limit` when an AI step stopped at a Claude limit (`error` is then its sentence), `retried` when one stopped and the Mac's settings tried it again (see **Claude limits on AI writing**).
Always the whole state, never a delta; drop a frame whose `runId` is lower than the
one shown. `nonce` echoes the start that created the run: a phone waiting on its own
start treats a *finished* run with another nonce as the project's previous run
(its start never arrived), while a *running* one is the run it re-attached to. Step `id`s in order: `commit` (+ `push`) for the commit kinds, `branch`,
`commit`, `push`, `pr` for `pr`. `status` ∈ `pending`|`running`|`done`|`failed`|`skipped`;
`detail` is what a running step is doing, what a done step produced (branch name,
the commit's first line, `origin/<branch>`, the PR title), or why it was skipped.
Result fields fill in as their step lands: `message` (commit first line) and
`rebased` for the commit kinds; `url`, `title`, `branch`, `base` for `pr`.

### Composer parity (AI actions, transform, service logs, history)

Bring the mobile composer to parity with the desktop composer: the user's AI
rewrite actions, running those rewrites headlessly (with variants), service log
capture, and the full message-history surface (paging, favorites, folders,
drafts). The AI/subprocess ops (`transform`, `services`, `serviceLogs`) run on a
worker thread and reply asynchronously through the client out-queue, like the git
AI generators; the history ops are local SQLite and reply inline.

| Request | Reply |
|---|---|
| `{ "t": "composerDraft", "id": "<termId>", "text": "…" }` | — (no direct reply) mirrors the phone's composer active-input text to the Mac. The Mac stores it keyed by `termId`, then **broadcasts** it to every client — including the desktop composer — as `{ "t": "composerDraft", "id": "<termId>", "text": "…", "rev": N, "origin": "<sender deviceId>" }` (see composer draft sync below), with the `todo` the prompt already had. Fire-and-forget: send it debounced on each edit; a dropped frame is superseded by the next edit or the `seed` on reconnect |
| `{ "t": "composerActions" }` | `{ "t": "composerActions", "actions": [{ id, icon, label, instruction }…] }` — the user's **enabled** composer AI actions from `~/.lpm/composer-actions.json`. When that file is absent, the two seeded defaults (`improve`, `concise`) are returned, matching what the desktop shows on a fresh install. `id` is only a stable client-side key (dedup/selection) — it is **not** sent on the wire. To run an action, the phone sends its `instruction` **text** as `transform`'s `instruction` field, exactly like the free-form "Ask AI to rewrite…" path; the server has no action registry and never resolves an id |
| `{ "t": "transform", "reqId": <any>, "project": "<name>", "instruction": "…", "text": "…", "variants": N }` | Streams `{ "t": "transform", "reqId": <any>, "idx": i, "ok": true, "text": "<rewrite>" }` / `{ "ok": false, "error": "…", "limit"?: LimitStop }` per variant as it settles, then a final `{ "t": "transformDone", "reqId": <any>, "ok": bool }`. `reqId` is echoed verbatim (string or number) so the phone matches replies to the request. `variants` is clamped to 1..=5 and runs that many rewrites in parallel; for `variants > 1` each run gets a diversity suffix so the picker isn't near-identical outputs. A failed variant replies `ok:false` but doesn't fail the batch — `transformDone.ok` is true if **any** variant succeeded. AI params (cli/model/effort/fast) come from the desktop's persisted settings (`aiCli` default `claude`, `aiModel`, `aiEffort`, `aiFast`), the same source the git AI generators use. A bad `project` replies one `transform` `ok:false` then `transformDone ok:false` |
| `{ "t": "services", "project": "<name>" }` | `{ "t": "services", "project": "<name>", "ok": true, "running": bool, "services": [{ name, paneIndex, running, cmd, port }…] }` / `{ "ok": false, "error": "…" }` — service discovery for the logs viewer. When the project is running, each running service carries its `paneIndex` (the index to pass to `serviceLogs`) and `running:true`, in pane order; when stopped, every declared service is listed with `paneIndex: null` and `running:false`. A service whose process ended while the project runs keeps its `paneIndex` (its logs are still there) with `running:false`, `exited:true` and `exitCode` (null when the shell couldn't say). `cmd`/`port` are the service's command and label port |
| `{ "t": "serviceLogs", "project": "<name>", "paneIndex": N, "lines": N }` | `{ "t": "serviceLogs", "project": "<name>", "paneIndex": N, "ok": true, "text": "<recent pane output>" }` / `{ "ok": false, "error": "…" }` — captures a running service pane's recent output (tmux capture). `lines` is capped at 200. `project`/`paneIndex` are echoed for matching. Discover valid `paneIndex` values via `services` |
| `{ "t": "serviceLogsWatch", "project": "<name>", "paneIndex": N }` | Pushes `serviceLogs` frames (the same shape as the reply above, 200 lines) for that pane: one at once, then one whenever its output changes, checked every 500 ms like the desktop's logs pane — nothing while it is quiet. A pane that can't be read pushes `ok: false` once, until it can again. Watching the same pane again restarts the watch (and its immediate push). The watch belongs to the connection: it ends on `serviceLogsUnwatch` or when the socket closes, so the phone sends it again after a reconnect. Only when `features` has `"serviceLogsWatch"`; otherwise poll `serviceLogs` |
| `{ "t": "serviceLogsUnwatch", "project": "<name>", "paneIndex": N }` | — (no reply) stops that pane's `serviceLogsWatch` |
| `{ "t": "historyQuery", "project": "<name>"?, "search": "…"?, "favoritesOnly": bool?, "folder": "<folderId>"?, "before": { "at": N, "seq": N, "machine": "<slug>"? }? }` | `{ "t": "historyQuery", "items": [{ id, text, images, timestamp, favorite, folder, kind, project, at, seq, sends, machine?, machineName? }…], "hasMore": bool }` — keyset-paginated history (page size 60): the Mac's own merged with every connected paired computer's (+ above your projects → Another computer or Server), newest first, so a prompt typed on one computer can be picked on another. `project` scopes to that project together with its original and every copy of it, a removed copy's prompts included — under that name on any computer (omit/empty = all projects). `search` finds the prompts that have every one of its words, in any order, in their text, their project's name or their tab's; words in quotes (`"…"` or `“…”`) are one phrase, and capitals A–Z don't matter (an older Mac takes the whole search as one phrase). A prompt sent several times is one row, where it was last sent, with `sends` saying how often within `project` (or in every project without one); a paired computer's sends are a row of their own, and a draft always is. Its `favorite` and `folder` are those any of its sends has. An older Mac lists each send, without `sends`. `favoritesOnly` or `folder` selects a collection (favorites wins if both set); a folder is the Mac's own, so a folder's page lists only its rows. `before` is the previous page's **last item's** `{ at, seq, machine }` — pass it to fetch the next page; omit for the first page. `kind` is `"sent"` or `"draft"`; `folder` is the folder id or null; `project` is the project's name without any paired computer's marker; `timestamp`/`at` are unix millis (`at` + `seq` + `machine` form the cursor). `machine` (the paired computer's slug) and `machineName` (its name, for display) are set only on a row typed on another computer: its `id` is `peer-{slug}-{id}`, and `historyToggleFavorite`/`historyDelete` with it are carried out on that computer, while `historySetFolder` refuses it (`ok: false`). `hasMore` is true when more rows exist beyond this page |
| `{ "t": "historySaveDraft", "message": "<text>", "project": "<name>"?, "id": "<termId>"?, "label": "<tab>"?, "images": { "<token>": "<path>" }?, "draft": "<msgId>"? }` | `{ "t": "historySaveDraft", "ok": true }` — saves the composer text as an unsent draft in shared history (badged as a draft, spared by "clear history"). `message` is the draft text (an object with a `text` field is also accepted); `draft` is the draft it was opened from, updated instead of saved a second time; the rest is optional context |
| `{ "t": "historyToggleFavorite", "id": "<msgId>", "scope": "project"\|"all"? }` | `{ "t": "historyToggleFavorite", "id": "<msgId>", "ok": true, "favorite": bool }` / `{ "ok": false, "error": "…" }` — flips a message's favorite flag and returns the new state. `scope` says which sends of the same prompt go with it, here and in `historySetFolder` and `historyDelete`: `"project"` (the default) those in its project and the copies of it, `"all"` those in every project, as the list the row came from had them |
| `{ "t": "historySetFolder", "id": "<msgId>", "folder": "<folderId>"?, "scope": "project"\|"all"? }` | `{ "t": "historySetFolder", "ok": true }` / `{ "ok": false, "error": "…" }` — moves a message into a folder; omit `folder` to remove it from its folder |
| `{ "t": "historyDelete", "id": "<msgId>", "scope": "project"\|"all"? }` | `{ "t": "historyDelete", "ok": true, "deleted": { … }? }` / `{ "ok": false, "error": "…" }` — deletes a message from history. `deleted` is the message as it was, its other sends in `others`, to hand to `historyRestore` unchanged; null when it was already gone, or is on a paired computer whose lpm can't put it back: offer no Undo then |
| `{ "t": "historyRestore", "message": { … } }` | `{ "t": "historyRestore", "ok": true }` / `{ "ok": false, "error": "…" }` — Undo of `historyDelete`: puts `deleted` back in its place, with its star, folder, images and time, on the computer it was on. In a folder deleted since, it comes back without one |
| `{ "t": "historyFolders" }` | `{ "t": "historyFolders", "folders": [{ id, name, count }…] }` — the message folders (name-sorted) with per-folder message counts, a prompt sent several times counting once |
| `{ "t": "historyCreateFolder", "name": "<name>" }` | `{ "t": "historyCreateFolder", "ok": true, "folder": { id, name, count } }` / `{ "ok": false, "error": "…" }` — creates a folder and returns it |
| `{ "t": "historyRenameFolder", "id": "<folderId>", "name": "<name>" }` | `{ "t": "historyRenameFolder", "ok": true }` / `{ "ok": false, "error": "…" }` — gives a folder a new name; its messages stay in it, and an empty name leaves the one it has. Offer it where the Mac's features have `"historyRenameFolder"` |
| `{ "t": "historyDeleteFolder", "id": "<folderId>", "name": "<name>"? }` | `{ "t": "historyDeleteFolder", "ok": true }` / `{ "ok": false, "error": "…" }` — deletes a folder (its messages are un-filed, not deleted). Pass the folder `id`, or a `name` which is resolved to the matching folder's id |

The pre-existing `{ "t": "history", "project", "q" }` / `{ "t": "historyAdd", … }`
messages are unchanged — `historyQuery` is the richer superset for the paged
history screen, while `history` remains the simple project-scoped recall list
(it merges in connected paired computers' rows the same way).

### Add / import / clone projects

Create projects from the phone: a new empty folder, an existing folder on the
Mac, a git clone, or an SSH (remote) project — mirroring the desktop's Add
Project flow. The folder browser (`listDirs`) and SSH host list (`listSshHosts`)
feed the pickers. `createProject`/`createSshProject` write a config file and
finish quickly, so they reply **inline**; `cloneProject` blocks on the network,
so it runs on a **worker thread** and its reply arrives **asynchronously** via
the out-queue (arm a longer, ~120s, timeout for it). Each successful creation
emits the desktop's `projects-changed`, so the Mac window and every paired phone
refresh their project list.

| Request | Reply |
|---|---|
| `{ "t": "listDirs", "path": "<abs path>" }` | `{ "t": "listDirs", "ok": true, "path": "<canonical>", "parent": "<abs>"\|null, "dirs": ["<name>"…] }` / `{ "ok": false, "error": "…" }` — one level of the Mac's filesystem for the folder picker. An empty `path`, `~`, or `~/…` resolves to `$HOME`; any other value is an absolute path. `dirs` are the immediate child directory names (sorted, case-insensitive; dot-dirs skipped); `parent` is null at the filesystem root. Inline (runs off the UI thread on the Mac) |
| `{ "t": "makeDir", "path": "<abs path>", "name": "<name>" }` | `{ "t": "makeDir", "ok": true, "path": …, "parent": …, "dirs": [] }` / `{ "ok": false, "error": "…" }` — **New Folder…** in the folder picker: makes the folder `name` (trimmed) inside `path` and answers with the new folder's own listing, shaped as `listDirs`. A name that is empty, taken or not allowed on that machine is refused in the words the desktop's file tree uses. Only when `features` has `"makeDir"`. Inline |
| `{ "t": "listSshHosts" }` | `{ "t": "listSshHosts", "ok": true, "hosts": [SshHost…] }` / `{ "ok": false, "error": "…" }` — the Mac's `~/.ssh/config` Host aliases (non-wildcard, `Include`s followed), for the Add-SSH-project picker. Inline |
| `{ "t": "createProject", "name": "<name>", "root": "<abs or ~ path>" }` | `{ "t": "createProject", "ok": true, "name": "<landed name>", "existing": false, "services": ["web", "api"] }` / `{ "ok": false, "name": "<name>", "error": "…" }` — creates the project `name` rooted at `root`, creating the folder if missing (so it works for both a new project and importing an existing folder). The services are detected from the folder's own manifests (package.json scripts, Procfile, manage.py, Gemfile, go.mod, Cargo.toml, compose files, workspace members and conventional subfolders such as `backend/` or `apps/*`); `services` lists the names written, and is empty when nothing was found and the placeholder `dev` service was seeded instead. `name` is only a wish: when it is already taken (possibly by a project shown under another label) the project lands as `<name>-2`, `<name>-3`, …, and the reply's `name` is the one it landed under. When `root` is already a project's root, nothing is written and the reply carries that project's `name` with `existing: true`. Rejects an invalid name. Inline; emits `projects-changed` |
| `{ "t": "createSshProject", "name": "<name>", "ssh": { "host": "<host>", "user": "<user>", "port": N, "key": "<key path>", "dir": "<remote dir>" } }` | `{ "t": "createSshProject", "ok": true, "name": "<name>" }` / `{ "ok": false, "name": "<name>", "error": "…" }` — creates a remote (SSH) project. `host` + `user` are required; `port` `0`/omitted means default 22; `key`/`dir` are optional. Seeds a `shell` service. Inline; emits `projects-changed` |
| `{ "t": "checkSshProject", "reqId": "<id>", "ssh": {…as createSshProject}, "trustHost": bool? }` | `{ "t": "checkSshProject", "reqId": "<id>", "ok": true, "fault"?: { "field": "host"\|"user"\|"port"\|"key"\|"dir"\|"", "words": "…" }, "needs"?: { "kind": "trustHost", "keyType": "ED25519"\|null, "fingerprint": "SHA256:…"\|null }, "identity"?: { "kind": "changed", "command": "ssh-keygen -R …"\|null } }` / `{ …, "ok": false, "error": "…" }` — connects to the server as the Mac would and looks for the folder, before `createSshProject`, so a typing mistake is fixed in the form. None of the three means it can be added. `fault` is what's wrong, `field` the one to mark (`""` when none explains it); the phone offers **Add Anyway**, for a server that is just off. `needs` asks whether to trust a server this Mac has never connected to: ask again with `trustHost: true` once the person says so. `identity` is a server that isn't the one the Mac knows, which only the person can sort out. Only when `features` has `"checkSshProject"`; without it, add it straight away. Async (worker): a server that is off takes up to ~25s, so arm **~40s** |
| `{ "t": "cloneProject", "name": "<name>", "url": "<git url>", "branch": "<branch>", "destParent": "<abs parent dir>" }` | `{ "t": "cloneProject", "ok": true, "name": "<name>", "services": ["web"] }` / `{ "ok": false, "name": "<name>", "error": "…" }` — `git clone`s `url` (optionally `--branch <branch>`, empty = default branch) into `destParent/<name>` and registers the project, with its services detected from the fresh checkout exactly as `createProject` does (`services` is empty when it got the placeholder). Validates synchronously (bad name / URL / branch / missing-or-unwritable parent fail fast), then the network clone runs on a **worker thread**; the reply arrives **asynchronously** and the friendly clone error (auth, not-found, offline, …) is surfaced in `error`. Emits `projects-changed` on success. Because a clone can be slow, arm a **~120s** timeout, not the usual ~20s |

### Config editing (services, profiles, actions, raw YAML)

Edit a project's config from the phone across its three layers — `project` (the
registry file `~/.lpm/projects/<name>.yml`, or the parent's for a duplicate),
`repo` (`<root>/.lpm.yml`), and `global` (`~/.lpm/global.yml`). Two editing
styles:

- **Raw YAML** (`readConfig`/`saveConfig`) round-trips a layer's **exact text**,
  so **comments are preserved**. `readConfig` is a fast inline read;
  `saveConfig` writes on a worker thread (async reply) through the same routing
  the desktop uses (a duplicate writes to its parent's file; a project-layer
  rename moves the file). `readConfig` for the `repo` layer of an SSH/rootless
  project returns `available:false` (there is no local `.lpm.yml`).
  A missing or blank `repo` layer also carries `setup`: what the project's own
  config would put into it, `{ "yaml", "leftOut": [{ "owner", "names" }] }` (its
  services, actions and profiles; `leftOut` names the variables whose values
  stay behind), or `null` when it has none of them. An older Mac sends no
  `setup`, so the phone offers only an empty file.
- **Structured edits** (`serviceBody`/`actionBody` reads + `saveService`/
  `deleteService`/`saveProfile`/`deleteProfile`/`saveAction`/`deleteAction`
  writes) seed and mutate individual entries through `serde_yaml`. **DATA is
  preserved but comments reflow** — the same accepted tradeoff as `saveJob`. An
  edit lands in the topmost layer that **owns** the entry; a new entry is created
  in the `project` layer. The read verbs are inline; every write verb runs on a
  **worker thread**, replies **asynchronously** via the out-queue, and emits
  `projects-changed` on success. Two sent together can land in either order, so a
  phone sends a write or a `readConfig` that follows a delete only after the
  delete's reply. (Profiles need no read verb — the seed comes from
  `ProjectInfo.profiles` already in the projects push.)

| Request | Reply |
|---|---|
| `{ "t": "readConfig", "project": "<name>", "layer": "project"\|"repo"\|"global" }` | `{ "t": "readConfig", "ok": true, "project": "<name>", "layer": "<layer>", "content": "<raw yaml>", "available": bool }` / `{ "ok": false, "project": "<name>", "layer": "<layer>", "error": "…" }` — the layer's exact text (a missing file reads as `""`, `available:true`). `available:false` (with `content:""`) means the layer doesn't apply here — the `repo` layer of an SSH/rootless project. Inline |
| `{ "t": "saveConfig", "project": "<name>", "layer": "project"\|"repo"\|"global", "content": "<raw yaml>" }` | `{ "t": "saveConfig", "ok": true, "project": "<name>", "layer": "<layer>", "name": "<possibly-renamed>" }` / `{ "ok": false, "project": "<name>", "layer": "<layer>", "name": "<name>", "error": "…" }` — writes the exact text back (**comments preserved**). For the `project` layer, changing the top-level `name:` renames the project and `name` echoes the new project id (blocked while duplicates exist); a duplicate always writes to its parent's file and keeps its own name. `repo`/`global` echo the input project as `name`. Invalid YAML → `error` `"invalid YAML: …"`. Async (worker); emits `projects-changed` |
| `{ "t": "serviceBody", "project": "<name>", "key": "<service>" }` | `{ "t": "serviceBody", "ok": true, "project": "<name>", "key": "<service>", "body": ServiceBody, "source": "project"\|"repo" }` / `{ "ok": false, "project": "<name>", "key": "<service>", "error": "…" }` — the service's stored mapping from the topmost layer that defines it (compact `key: cmd` normalized to `{ "cmd": … }`), to seed the phone's service editor. `source` is which layer it came from. Inline |
| `{ "t": "actionBody", "project": "<name>", "key": "<action>" }` | `{ "t": "actionBody", "ok": true, "project": "<name>", "key": "<action>", "body": ActionBody, "section": "actions"\|"terminals", "source": "project"\|"repo"\|"global" }` / `{ "ok": false, "project": "<name>", "key": "<action>", "error": "…" }` — the action's full stored mapping from the topmost body-bearing layer, searching **both** `actions:` and `terminals:` (scalar shorthand normalized to `{ "cmd": … }`). `key` may be a `parent:child` composite (a nested child, resolved by descending `actions:` submaps). `section` says which section it lives in, `source` which layer. Inline |
| `{ "t": "envSecrets", "project": "<name>", "reqId": "<id>", "values": ["<env value>"…], "ask": false }` | `{ "t": "envSecrets", "project": "<name>", "reqId": "<id>", "ok": true, "stores": { "keychain": "macos"\|"windows"\|"linux", "onePassword": bool }, "states": { "<value>": { "state": "found"\|"missing"\|"locked"\|"noTool"\|"failed"\|"unknown", "message": "…" } } }` — whether what each reference points at is there. An `env` value can name where a secret is kept instead of holding it: `op://<vault>/<item>/[section/]<field>` in 1Password, or `keychain://<name>` in the keychain of the computer the project runs on (`stores.keychain`, "Keychain on this Mac" and the like on the desktop). It's read when the service starts. A value that is no reference isn't in `states`. With `ask` 1Password is asked, which can put its sign-in on the Mac's screen, so send it only when the person taps Check or just picked one; without, one in 1Password nobody read yet is `unknown`. `onePassword` is false until its command line tool is installed. Only when `features` has `"envSecrets"`. Async (worker) |
| `{ "t": "envSecretSave", "project": "<name>", "reqId": "<id>", "reference": "keychain://<project>/<KEY>", "secret": "<value>" }` | `{ "t": "envSecretSave", "project": "<name>", "reqId": "<id>", "ok": true, "reference": "<reference>" }` / `{ "ok": false, "error": "…" }` — keeps the value in the Mac's Keychain under that name, over the one kept there before; the config gets only the reference, with `saveService`. No reply ever carries a secret. Async (worker) |
| `{ "t": "onePasswordItems", "project": "<name>", "reqId": "<id>" }` | `{ "t": "onePasswordItems", "project": "<name>", "reqId": "<id>", "ok": true, "items": [{ "id", "title", "vault", "vaultId" }…] }` / `{ "ok": false, "error": "…" }` — the items to pick from, by title. Async (worker) |
| `{ "t": "onePasswordFields", "project": "<name>", "reqId": "<id>", "item": "<id>", "vault": "<vaultId>" }` | `{ "t": "onePasswordFields", "project": "<name>", "reqId": "<id>", "ok": true, "item": "<id>", "fields": [{ "label", "section", "reference", "secret": bool }…] }` / `{ "ok": false, "error": "…" }` — the filled-in fields of one, never their values; `reference` is what goes in `env`, `secret` is true for one 1Password conceals. Async (worker) |
| `{ "t": "saveService", "project": "<name>", "key": "<service>", "payload": ServiceBody, "previousKey": "<old>"?, "profiles"?: ["<profile>"…] }` | `{ "t": "saveService", "ok": true, "project": "<name>", "key": "<service>" }` / `{ "ok": false, "project": "<name>", "key": "<service>", "error": "…" }` — creates or edits `services.<key>`. `payload` carries the managed fields (`cmd` required; optional `cwd`, `port`, `portConflict`, `env`, `dependsOn`) — a field the payload **omits** is removed from the entry, so a cleared value doesn't linger, while user-authored fields outside that set survive. `restart` is the exception: it's written when sent and left as it is when omitted. A compact `key: cmd` entry is promoted to a mapping before patching. With `previousKey` ≠ `key` the service is renamed: the map key moves in its owning layer and **every** reference (each `profiles:` list, other services' `dependsOn`/`depends_on`) is rewritten across all layers. A new key is created in the `project` layer. `profiles` (only when `features` has `"serviceProfiles"`) names every profile the service is in once saved: it's added at the end of those that lack it and taken out of the others, each in its owning layer; omitted, the profiles stay as they are. The phone offers it as “Starts with” in a project that has profiles, a new service starting in the one Start runs. Async (worker); comments reflow; emits `projects-changed` |
| `{ "t": "deleteService", "project": "<name>", "key": "<service>" }` | `{ "t": "deleteService", "ok": true, "project": "<name>", "key": "<service>" }` / `{ "ok": false, "project": "<name>", "key": "<service>", "error": "…" }` — stops the service when it runs (`"startCheckService"`), then deletes `services.<key>` from its owning layer and strips every reference to it (profile lists + other services' `dependsOn`/`depends_on`) across all layers, dropping an emptied `services:` map. Async (worker); comments reflow; emits `projects-changed` |
| `{ "t": "saveProfile", "project": "<name>", "name": "<profile>", "services": ["<service>"…], "previousName": "<old>"? }` | `{ "t": "saveProfile", "ok": true, "project": "<name>", "name": "<profile>" }` / `{ "ok": false, "project": "<name>", "name": "<profile>", "error": "…" }` — sets `profiles.<name>` to the given service list. With `previousName` ≠ `name` the profile is renamed in its owning layer first. A new profile is created in the `project` layer. Async (worker); comments reflow; emits `projects-changed` |
| `{ "t": "deleteProfile", "project": "<name>", "name": "<profile>" }` | `{ "t": "deleteProfile", "ok": true, "project": "<name>", "name": "<profile>" }` / `{ "ok": false, "project": "<name>", "name": "<profile>", "error": "…" }` — deletes `profiles.<name>` from its owning layer, dropping an emptied `profiles:` map. Async (worker); comments reflow; emits `projects-changed` |
| `{ "t": "saveAction", "project": "<name>", "key": "<action>", "payload": ActionBody, "previousKey": "<old>"?, "section": "actions"\|"terminals"? }` | `{ "t": "saveAction", "ok": true, "project": "<name>", "key": "<action>" }` / `{ "ok": false, "project": "<name>", "key": "<action>", "error": "…" }` — creates or edits an action. The existing body is read first and **merged**: the payload's managed fields (`label`, `emoji`, `shortcut`, `cmd`, `cwd`, `type`, `reuse`, `confirm`, `port`, `portConflict`, `display`, `layer`, `actions`, `position`) replace those on the entry, while **unmanaged** fields (`env`, `inputs`, hand-authored keys) ride along untouched — so `payload` is the full managed mapping the form built (omit a managed field to clear it). The edit lands in the entry's existing section + layer; a new entry is created under `section` (default `actions`) in the `project` layer. With `previousKey` ≠ `key` the entry is renamed, preserving its section. A **new** key containing `:` is rejected (composite names address an existing nested child, edited through its parent's payload). Async (worker); comments reflow; emits `projects-changed` |
| `{ "t": "deleteAction", "project": "<name>", "key": "<action>" }` | `{ "t": "deleteAction", "ok": true, "project": "<name>", "key": "<action>" }` / `{ "ok": false, "project": "<name>", "key": "<action>", "error": "…" }` — deletes the action from the topmost layer/section that has it (`actions:` then `terminals:`), dropping an emptied section. Async (worker); comments reflow; emits `projects-changed` |

### Agent mentions

The composer's @ menu also offers the project's other agent tabs (each `terminals`
entry with a `cli`, other than the composer's own; none for an SSH project). Picking
one replaces the typed "@fragment" with this text, built on the phone from the tab
and worded exactly as the desktop's `agentMentions.ts` writes it, plus a space:

```
"NAME" (AGENT agent in lpm tab ID: lpm status shows what it's doing, and lpm when-done ID "<prompt>" sends you <prompt> once it finishes its turn)
```

`NAME` is the tab's name with each `"` turned into `'`, its whitespace runs into
one space, and at most 200 characters (the agent's name when that leaves nothing).
`AGENT` is what the desktop calls the CLI: `claude` → Claude Code, `codex` → Codex,
`gemini` → Gemini, `opencode` → OpenCode, anything else as written. `ID` is the
tab's `id`, with a paired computer's `peer-<slug>-` marker taken off, so it is the
id that tab's own lpm knows. The desktop shows the text as a chip named after the
tab. The agent reading it runs `lpm when-done ID "<what to do then>"`, which puts
that prompt in its own tab's Send later until the named tab's agent finishes its
turn. Each row's name is toned by what that tab's agent is doing, exactly as the tab's
own row is (read from the project's `statusEntries`: the working sweep, the needs-you
pulse, red for a problem, blue once done, violet while paused; plain when it reports
nothing), so a busy agent stands out. No new request: everything comes from
`terminals` and `statusEntries`.

### Composer draft sync

The terminal composer's **active-input text** is mirrored between the desktop and
every paired phone, keyed by terminal `termId`, so a prompt typed on one surface
appears on the other. Only the active input tab's plain text syncs — multiple
prepared prompts (the tab strip) stay device-local, and attachments/images do not
sync (a literal `[Image #N]` token, if present, rides along as text; its Mac-local
file does not).

- **Mac is the source of truth.** Both directions funnel through the Mac hub: the
  desktop composer pushes via a Tauri command, the phone via the `composerDraft`
  request above. Each write stores the text keyed by `termId` and stamps it with a
  **globally monotonic `rev`**, then the Mac broadcasts `{ "t": "composerDraft",
  id, text, rev, origin }` to all clients and emits an internal event so the
  desktop composer applies phone-typed drafts. `origin` is `"mac"` or the sending
  phone's `deviceId`.
- **Last-writer-wins, with guards.** A receiver drops a frame whose `rev` is ≤ the
  last it applied for that terminal (stale), and drops a frame whose `origin` is
  its own identity (echo of its own push). It also **yields to the local typist**:
  if the input is focused and was edited within the last ~1.5s, an inbound draft is
  dropped so remote text can't yank the field out from under active typing.
- **Debounced, fire-and-forget.** Both sides debounce the push (~250ms trailing)
  and send it best-effort (no ack). Sending a message flushes the resulting cleared
  draft immediately. Empty text **clears** the stored draft on the Mac.
- **A prompt that is a to-do.** `todo` is the id of the to-do the desktop put in the
  prompt box (`todoRun` with `"where": "tab"`). The Mac keeps it on the draft while a
  phone rewords it, and drops it once the text is blank or the desktop lets it go, so a
  frame without it means the prompt is no to-do. The phone never sends it back: it says
  the prompt was sent with `todoRun` (see To-dos).
- **Restore on open/reconnect.** A tab that opens on a prompt kept from before lpm was
  relaunched has it stored at once. The stored draft rides the `seed` (the `draft`
  field), present only when non-empty, and is applied **only into an empty input**
  so reconnecting never clobbers a prompt in progress. The `rev` reset that a clear
  would imply is avoided by the global counter — a re-typed draft always outranks a
  prior clear.

### Sidebar folder ops

The read-only `sidebar` message returns `{ order, groups, pins }`. `pins` (only when
`features` has `"projectPins"`) is the Mac's pinned projects in pinned order — the
desktop's settings `pinnedProjects`, kept per machine. A pin can name a project that
isn't listed (removed, or on a machine that is away); it keeps its place and shows
again when the project does, so the phone shows only the pins it has a project for,
as a **Pinned** section above the list. A pinned project stays in its place below as
well: a pin is a way back, not a move. A project archived on the desktop (settings
`archivedProjects`, kept per machine), and every copy of it, is left out of the
project list until it's unarchived; `order`, folders and pins keep its name, so it
comes back where it was. Archiving or unarchiving emits `projects-changed`. The four folder
`sidebar*` mutations write both `~/.lpm/groups.json` (the folder defs) and the
settings `sidebarOrder` + flattened `projectOrder`, replicating the desktop's
`applySidebarLayout` — the exact same helpers the duplicate flow's
`group_copies_into_folder` uses. After each write the desktop's `projects-changed`
is emitted (so the Mac's own window and other phones refresh) and the reply
carries the **updated** `order` + `groups` inline, so the requesting phone
re-renders without a follow-up `sidebar` round-trip. All four are local config ops
and work with the Mac's main window closed. A folder is matched by the **id** its
`ProjectFolder` carries, since two folders can share a name. Without an id, as an older
phone sends it, the folder is matched by name (exact, then case-insensitive), and an
older Mac reads only the name, so the phone sends both. Moving a project to a folder
that doesn't exist creates it under that name.

### Dictation

The composer's mic on a machine whose `features` has `"dictation"`: the phone records
and this machine's VoiceToText transcribes, with the model picked there, as it does
for the desktop's mic. It works the same relayed, on the machine the phone is talking
to. Without the feature (Linux, Windows, no VoiceToText, an older copy of it, an older
lpm) the phone uses its own recognizer and sends nothing.

```json
{ "t": "dictateStart", "id": "<uuid>", "hint": "talk" }
{ "t": "dictateAudio", "id": "<uuid>", "pcm": "<base64>" }
{ "t": "dictateStop", "id": "<uuid>" }
{ "t": "dictateCancel", "id": "<uuid>" }
```

`id` names the take and is minted by the phone. `hint` is optional and has the machine tell
VoiceToText the names the take is likely to hold (its projects, open agent tabs, actions and
services) so a model that takes a hint spells them right: `"talk"` on a take for the
[Talk](#talk) sheet, `"project:<name>"` on one for a prompt or a note of that project, whose own
names and branch then come first. Leave it out anywhere else. A machine that predates either
ignores it.
`pcm` is base64 of 16-bit little-endian
mono samples at 16 kHz, a tenth of a second to a frame. The phone starts sending as soon
as the mic opens: the machine holds the audio while it launches VoiceToText and loads
its model, which can take a minute or more the first time. All four are live-only,
never queued for a reconnect: one take at a time per connection, and it ends with the
connection, which cancels it.

So the phone keeps a take's audio until its words are in. When the link drops it goes on
recording, and once it is `ready` again it sends the whole take as a new one: `dictateStart`
with a new `id`, then on `started` every piece from the first (as fast as the link takes
them, a couple of seconds' worth queued at a time so pings still get through), then
`dictateStop` if the user has stopped. A phone's `dictateStart` ends a take the same phone
left on another connection, and waits for VoiceToText to be free of it.
A machine that predates that holds the old take until it gives the dead connection up, 90
seconds at most, and answers `busy` meanwhile: the phone tries again every few seconds. If
the link isn't back 30 seconds after Stop, or the machine reports an error other than nothing
said, the phone offers to send the take again rather than record it again.

The take's progress comes back as VoiceToText's own events, with `t` and `id` added:

```json
{ "t": "dictation", "id": "<uuid>", "event": "state", "state": "preparing", "progress": 0.4, "message": "…" }
{ "t": "dictation", "id": "<uuid>", "event": "started", "model": { "name": "Parakeet TDT v3", "live": false } }
{ "t": "dictation", "id": "<uuid>", "event": "partial", "text": "run the" }
{ "t": "dictation", "id": "<uuid>", "event": "transcript", "text": "Run the tests.", "duration": 2.4 }
{ "t": "dictation", "id": "<uuid>", "event": "error", "code": "busy", "message": "VoiceToText is already recording." }
```

`partial` comes from live models only and replaces the last one. A take ends with one
`transcript` or `error`. `message` is a sentence to show as is. `code` is one of
VoiceToText's (`too_short` and `no_speech` mean nothing was said), or `unavailable`
(VoiceToText can't be reached, or needs updating) or `disconnected` (it quit mid-take).
Past `dictateStop` the machine is silent while it transcribes, which takes minutes for a
long take on a slow model, so the phone should wait that long before giving up.

### Talk

The Talk button, on a machine whose `features` has `"talk"`: the phone hears or takes one
sentence ("fix the latest GitHub issue assigned to me in a separate duplicate in
glimpse"), the machine turns it into a plan, the phone shows the plan and, once it is
approved, the machine runs it. The phone records with its own dictation (the
[Dictation](#dictation) requests where the machine has VoiceToText, its own recognizer
where not) or takes typed text; either way `talkPlan` gets the words as text.

A plan is one of these kinds: a new agent with a task (`"agent"`), a prompt for an agent
already open in a tab (`"send"`), services started, stopped or restarted and actions
run, in order (`"steps"`), a to-do saved for later (`"todo"`), or two to four of those
from one sentence, run in order (`"parts"`). An agent plan or a send plan may also run
later: a new agent later or on a schedule is saved as an automation of its project, and
a send plan waits in the tab's Send later list. A sentence that asks what's going on
("what's running?", "is the checkout agent done?") is answered instead, with nothing to
approve. `can` on `talkPlan` names what the phone shows besides an agent started now —
`"send"`, `"steps"`, `"when"`, `"todo"`, `"parts"` (plans of several), `"answer"`
(answers), `"model"` (a new agent's model and effort level) and `"day"` (the day a to-do
comes up) — and the machine plans nothing else for it: a phone that predates `can` gets
only agent plans that run at once, and a sentence asking for more is answered
`unsupported`. A machine that predates `can` ignores it and plans that one kind; one
that predates a name ignores that name.

`focus` on `talkPlan` says what the phone has open: the project's `name` and, when it
shows an agent's tab, that tab's `tabKey`. "Here", "this project" and "this agent" in the
sentence mean those. Both may be `""`, and a machine that predates `focus` ignores it.

Only when `features` has `"talkChange"`: `current` on `talkPlan` is the plan the phone
shows (whole, as the phone would send it to `talkRun`), and `text` is a change to it
("make it a worktree", "use Codex", "and restart the api too"). The reply is the whole
plan as changed — a plan of several when the change asks for something more and `can`
has `"parts"` — and the phone shows it in place of the old one, which it keeps until the
reply comes, so a failed change leaves the old plan to approve. Without the feature,
don't offer to change a plan by saying so.

| Request | Reply |
|---|---|
| `{ "t": "talkPlan", "reqId": "<id>", "text": "<the sentence>", "can": ["send", "steps", "when", "todo", "parts", "answer", "model", "day"], "focus"?: { "project": "<name>", "tab": "<tab key>" }, "current"?: TalkPlan }` | `{ "t": "talkPlan", "reqId": "<id>", "ok": true, "plan": TalkPlan, "candidates": ["<project>"…], "tabs": [TalkTab…] }` / `{ "t": "talkPlan", "reqId": "<id>", "ok": true, "answer": TalkAnswer }` (only when `can` has `"answer"`) / `{ "t": "talkPlan", "reqId": "<id>", "ok": false, "error": "…", "unsupported": bool }` — asks the machine's AI CLI (the one set in Settings, with its small model) to sort the sentence into a plan; nothing runs. It takes several seconds, so the phone shows that it is working and may wait up to two minutes. `unsupported: true` means the sentence asks for something a plan can't do, and `error` says so in a sentence to show as is; without it `error` is a failure to show and offer again. `tabs` (only when `can` has `"send"`) lists the agents' tabs open on the machine, which a send plan's tab may be changed to. Async (worker) |
| `{ "t": "talkRun", "reqId": "<id>", "plan": TalkPlan }` | `{ "t": "talkRun", "reqId": "<id>", "ok": true }` / `{ "t": "talkRun", "reqId": "<id>", "ok": false, "error": "…" }` — relay; the machine's main window runs the plan exactly as its own Approve does. An agent plan with `where` `"copy"` or `"worktree"` makes one copy of `project` (a worktree for `"worktree"`) with the desktop's duplicate defaults and `label` as its name, then opens `agent` in a new tab there with `prompt`; with `"here"` it opens that tab in `project` itself; with `when` `"at"` it saves an automation of `project` instead, which runs `agent` with `prompt` at `at` (once, or on `repeat`'s days at that time), in a fresh copy or worktree each time when `where` asks for one. A send plan puts `prompt` in Send later for `tab`: sent at once, once the agent finishes its turn (`"done"`) or at `at`, never typed into a question the agent is asking. A steps plan runs each step in order, as the project's own buttons do. `ok: true` means it has started: a copy arrives on the projects list, a tab on `terminals`, an automation on the automations list. Refused when the window is closed, `project`, `tab`, a service or an action isn't there, `agent` isn't one the machine offers, `prompt` is blank or a one-time `at` has passed |

**TalkPlan**: `{ "kind": "agent" | "send" | "steps" | "todo" | "parts", "project": "<name>", "where": "copy" | "worktree" | "here", "agent": "<agent id>", "prompt": "<text>", "label": "<text>", "tab": "<tab key>", "when": "now" | "done" | "at", "at": <epoch ms>, "repeat": "" | "daily" | "weekdays" | "weekly", "steps": [TalkStep…], "todo"?: "<to-do id>", "model"?: "<model>", "effort"?: "<level>", "nextOn"?: "YYYY-MM-DD", "parts"?: [TalkPlan…], "candidates"?: ["<project>"…] }`; the optional fields are left out when empty. A machine that predates the kinds sends only the first six fields; read a missing `kind` as `"agent"` and a missing `when` as `"now"`. A phone whose `can` has `"todo"` may also get `"kind": "todo"`, a to-do saved for later in `project` ("" for the Inbox) with `label` as its title and `prompt` as the rest, and an agent plan whose `"todo": "<to-do id>"` runs that saved to-do (it shows Running until its agent finishes); a phone that doesn't name `"todo"` never gets either. lpm Link doesn't name it yet; it lists and runs saved to-dos through [To-dos](#to-dos).

A plan of several (`"kind": "parts"`, only when `can` has `"parts"`) holds two to four
plans in `parts`, each a TalkPlan of any other kind, run in order on Approve; its other
fields keep their defaults. An agent part that names no project carries the projects it
could mean in its own `candidates` (the reply's `candidates` stay `[]`), and the phone
asks which before it lets the plan run. The phone may change each part as it may change
a plan of that kind, and drop a part; a plan left with one part is sent as that part.
`talkRun` checks every part and runs them in order, a steps part one step at a time; a
part that fails stops the run there, and the Mac shows why.

With `"model"` in `can`, an agent plan may carry `model` (a `value` from the agent's
`models` in `agentOptions`, `""` for its default) and `effort` (one of that model's
`efforts`, `""` for its default), when the sentence named them; the phone shows and may
change them, and `talkRun` refuses ones the agent doesn't offer. A timed agent plan's
automation keeps them. With `"day"`, a to-do plan may carry `nextOn` (`YYYY-MM-DD`, a day
after today) — saved as the to-do's `nextOn` (see [To-dos](#to-dos)); `talkRun` refuses one
that isn't a day. A phone that doesn't name these never gets the fields.

**TalkAnswer**: `{ "title": "<one sentence>", "lines": ["<detail>"…], "say": "<the words to read aloud>" }`
— made on the Mac from what it knows right now: services running (a project's, or every
project's), what its open agents are doing (working, waiting for you, done), and the
to-do list (needs review, running, up next). Show `title` with `lines` under it and
offer to ask something else; read `say` aloud when the question was spoken.

**TalkStep**: `{ "do": "start" | "stop" | "restart" | "action", "project": "<name>", "services": ["<service>"…], "action": "<action name>", "label": "<the action's button label>", "cmd"?: "<the command the action runs, as its config has it>", "page"?: true }`. Empty `services` means every service the project has. `cmd` and `page` (the action opens a page in place of a command) are for showing under the action, and a machine that predates them sends neither.

**TalkTab**: `{ "key": "<tab key>", "project": "<name>", "label": "<the tab's name>", "agent": "<agent id>" }`. `key` is the tab's `tabKey` on `terminals`.

An agent plan: `project` is a project's `name` from the projects list, or `""` when the
sentence named none the machine could match for sure. Then `candidates` lists the names
it could mean (often two, sometimes none) and the phone asks which before it lets the
plan run. `agent` is an `id` from `agentOptions`: the one the sentence named, else the
machine's default. `prompt` is the task in the speaker's words, without the part that
says where or when to run it; the machine doesn't solve or look anything up. `label` is
a short name for the copy and `""` for `"here"`. Its `when` is `"now"` or `"at"`, and
only it repeats.

A send plan: `tab` is a key from `tabs`, `project` and `agent` are that tab's, and its
`when` is `"now"`, `"done"` or `"at"`, never repeating. A steps plan: `steps` holds at
least one step, each naming a project, its services and its actions as the projects
list does; the other fields keep their defaults.

The phone may change an agent plan's `project`, `where`, `agent`, `prompt`, `when`, `at`
and `repeat`; a send plan's `tab` (with its `project` and `agent`), `when`, `at` and
`prompt`; and a steps plan's `do` for a service step, or drop a step. It sends the whole
plan back. A `where` changed to `"copy"` or `"worktree"` may keep an empty `label`; the
copy then gets the machine's default name. It never sends a plan nobody approved.

### To-dos

Only when `features` has `"todos"`. Work written down to hand an agent later, the desktop's
To-dos page: the Mac keeps one list for all its projects (`~/.lpm/todos.json`), and every
phone sees the same one. A to-do is in a project, or in the Inbox (`project` `""`) until one
is picked. Its text is the whole prompt; the first line is its title. Run opens the agent
in a new tab of the project (or of a duplicate or worktree made for it) with the to-do as
its first prompt, exactly as the desktop's Run does: it shows `running` until that agent
finishes its turn, then `review` until someone ticks it. A request's `reqId`, when it has
one, comes back on its reply, which a link also hearing the list's pushes tells apart by it
(the share sheet's To-do adds one with `todoAdd`).

A to-do can wait for a day (`nextOn`), only when `features` has `"todosNextOn"`: until that
day it sits at the end of Later, soonest first, and never in Up next; when the day comes the
Mac moves it to the top of the list, empties `nextOn` and sets `cameUp` to that day. Show a
waiting one's day where its age would be, and "Today" on a waiting one whose `cameUp` is
today (it stays set while the to-do runs or is done). The Mac
keeps the order and its own clock decides the day, so a phone only reads `nextOn`: never work
out from the phone's date whether one is due. Sending today or a day that has passed moves it
to the top at once, sending any `nextOn` empties `cameUp` first, and one that isn't a
`YYYY-MM-DD` day is refused with `"<day>" isn't a day.` Running a to-do early empties `nextOn`; ticking it
keeps it.

A `running` to-do whose tab's agent reports `Waiting` (`statusEntries`, `paneID` the tab in
its `tab`) goes under Needs your answer, above everything else, until the agent goes on; it
reads "<Agent> needs you" with a bell in place of the spinner, and opened, says to
answer in the tab. Deleting offers Undo for 5 seconds, or until the app leaves the screen:
the phone hides the to-do at once and sends `todoRemove` only after that, so there is nothing
to put back.

| Request | Reply |
|---|---|
| `{ "t": "todos" }` | `{ "t": "todos", "rev": N, "items": [Todo…], "ok": true }` |
| `{ "t": "todoAdd", "project": "<name>"\|"", "text": "<prompt>", "nextOn"?: "YYYY-MM-DD", "pictures"?: [{ "hash": "…", "mimeType": "image/…" }] }` | the same frame, with the new one in `items`; `{ …, "ok": false, "error": "…" }` when the text is blank or over 20,000 characters. A new one goes just below Up next: after the first three waiting without a `nextOn` overall and after its project's first three, or last in a shorter list. One with a `nextOn` goes to the end, by its day. `pictures` are attachments of one of the project's notes, for a note saved as a to-do: the Mac puts them under `text` as the to-do's images, and refuses the to-do when one can't be read. An older Mac keeps the words alone |
| `{ "t": "todoUpdate", "id": "<id>", "text"?: "…", "project"?: "…", "status"?: "todo"\|"done", "nextOn"?: "YYYY-MM-DD"\|"" }` | the same frame — changes what's given; `nextOn` `""` is any day. A phone only ticks a to-do (`done`) or puts it back (`todo`); `running` and `review` are the Mac's to set |
| `{ "t": "todoMove", "id": "<id>", "before"?: "<id>", "after"?: "<id>" }` | the same frame — puts it just before `before`, else just after `after`, else last |
| `{ "t": "todoRemove", "id": "<id>" }` | the same frame, without it |
| `{ "t": "todoRun", "id": "<id>", "agent": "<agent id>", "where": "here"\|"copy"\|"worktree" }` | the same frame; `ok: true` means the main window has started it, and the to-do arrives as `running` with the next push. `agent` is an `id` from `agentOptions`. Refused when the main window is closed, the to-do isn't waiting or has no project, or the agent isn't offered |
| `{ "t": "todoRun", "id": "<id>", "agent": "<agent>", "tab": "<termId>" }` | the same frame — only when `features` has `"todoRunInTab"`. The phone has already sent the to-do's text to that tab's agent, as its composer sends a prompt; the Mac marks it `running` on that tab (`tab` becomes `<project>\|<termId>`; one that waited in that tab's prompt box keeps its `tab`) and it shows Running until the agent finishes, as one started from a desktop chat does. `agent` is the tab's agent (`claude`, `codex`, …). Refused when the to-do isn't waiting or has no project; the main window needn't be open |
| `{ "t": "todoRun", "id": "<id>", "where": "tab", "tab": "<termId>", "send"?: bool }` | the same frame — only when `features` has `"todoRunOpenTab"`: an older Mac reads `tab` as the form above and marks the to-do running unsent. The desktop's "Send to an open tab": the main window puts the to-do in that tab's prompt box as a prepared prompt, and the to-do stays `todo` with `tab` set to `<project>\|<termId>` until someone reads it there and sends it. With `"send": true` the Mac sends it to the tab's agent at once and it arrives `running`. `tab` is the id of an open tab of the to-do's project that runs an agent (a `cli` in `terminals`, not `agentEnded`); the Mac also takes the tab's name, for `lpm todo run --tab`, and refuses one several tabs share. Refused when the main window is closed, the to-do isn't waiting or has no project, or no such agent tab is open (`No agent tab called "<tab>" is open in <project>.`) |
| `{ "t": "todoResult", "id": "<id>" }` | `{ "t": "todoResult", "id": "<id>", "ok": true, "project": "<name>"\|"", "tab": "<termId>"\|"", "answer"?: "<markdown>", "changes"?: { "files": N, "added": N, "removed": N, "run": bool, "uncommitted": bool }\|null }` / `{ …, "ok": false, "error": "…" }` when the to-do is gone — only when `features` has `"todoResult"`: what the run of a to-do to review left, as the desktop's card tells it. `project` is where it ran, a copy's name for a run in one, and `""` once that's gone, with nothing else then; when it isn't the to-do's own project, say "Ran in <its name>". `tab` is the open tab its agent is in now, `""` when it's closed: leave Open Tab out. `answer` is the agent's last answer in that run, whole, left out when there's none. `changes` counts the run's own files (`run: true`), or every uncommitted one when lpm can't tell them apart; it's missing or null for a folder without Git and for a project on another computer. `uncommitted` says whether there's anything to open in Review Changes. Ask again when the to-do changes and when its sheet comes back on screen. Async (worker) |
| *(server push)* | `{ "t": "todos", "rev": N, "items": [Todo…] }` — the whole list, to every phone, after any change from the Mac or any phone. Drop a frame whose `rev` is lower than the list shown |

**Todo**: `{ "id": "<id>", "project": "<name>"\|"", "text": "<prompt>", "status": "todo"\|"running"\|"review"\|"done", "agent": "<agent id it last ran with>", "tab": "<project>\|<tab id>", "createdAt": ms, "updatedAt": ms, "runAt": ms, "doneAt": ms, "ended": "finished"\|"stopped"\|"error", "endedAt": ms, "workedMs": N, "rank": N, "nextOn": "YYYY-MM-DD"\|"", "cameUp": "YYYY-MM-DD"\|"" }`. A Mac that predates days leaves out the last two. `ended` is how the last run went: `stopped` when its tab was closed or it was interrupted before the agent was done, `error` when the agent hit a problem. A `review` one reads "<Agent> finished", "<Agent> stopped" or "<Agent> hit a problem" by it, and opened, says so with when (`endedAt`) and how long its agent was at it (`workedMs`); read a missing `ended` as `finished`. One without a project is given one with `todoUpdate` before it can run. Show them as the desktop does: Needs your answer (`running`, and its tab's agent reports `Waiting`), Needs your review (`review`), Running (the other `running` ones), each latest change first, then the waiting ones (`todo`) by `rank` (lowest first; among equal ranks the newest first), the first three without a `nextOn` as Up next and the rest as Later. A done one is kept for 30 days: list the last seven days' under "Done this week", ending with "Show <n> from earlier" for the rest, "Done earlier". `tab` is set while it runs and waits for review: the project it opened in (a copy's name for a run in a duplicate) and the tab's id, split at the last `|`. A `todo` one with a `tab` waits unsent in that tab's prompt box (`todoRun` with `"where": "tab"`): show "Waiting in a tab" where its age would be, and in its sheet "Waiting in <tab's name>, unsent. Send it there to run it." with Open Tab. Its text reaches that tab's composer as the tab's draft, which names it (`todo` on `composerDraft` and on `seed`'s `draft`). Keep that id with the prompt as it's reworded, and drop it once the prompt is blank. When the phone's composer sends that prompt, send `todoRun` with `agent` and `tab` right after, so it shows Running there, unless the to-do is no longer `todo`; not for one queued for later or given as an answer. The Mac drops `tab` when the prompt is cleared or its tab closes.

### Queued prompts

Only when `features` has `"queuedPrompts"`. A prompt sent with Send when done (the
Send button's menu, offered while the tab's agent is at work) waits on the Mac and goes
in once the agent is done, as one sent with the desktop composer's Send when done does
(it's a Send later prompt of the "when done" kind). The
main window types it in, so nothing goes in while it's closed. Each tab's queue shows
in a tray above its composer, as on the desktop: "N queued for when <tab> is done" (the
Mac holds them while the agent asks, and after a turn that failed, so say that instead
from the tab's agent state: "N queued · Waiting for your answer in <tab>", "N queued ·
Paused · <tab> hit a problem · Send now sends it anyway"; and once the agent has quit,
which is when a prompt with an `agent` waits in a tab with no `cli` or with `agentEnded`,
"N queued · Waiting for <tab> to start"). Stopping the agent (Esc, Ctrl+C or a Stop button,
on the Mac or here) pauses its tab's queue: items then carry `"paused": true`, the heading
is "N queued · Paused · You stopped <tab>" with a Resume button (`queuedResume`), and
nothing goes in until then, even after another turn; one queued meanwhile waits with them.
Dragging prompts into another order on the Mac changes their `at`, which is the order
they're listed in and go out in. On each prompt there are Edit (take
it off and put its text back in the field, keeping its `at` and `todo` until the field is
cleared, for the next `queuePrompt`), Remove, and Send now, which types it into
the turn at work the way a prompt sent to the terminal does.
Send itself always types into the terminal, so a prompt sent mid-turn goes to the agent
the way one typed there does.

A prompt written for an agent while the Mac is away is kept on the phone, across a
relaunch, and sent with `queuePrompt` once the Mac answers, over the live link or one of
its own, in the background too. (In a tab still on screen, within two minutes, it's typed
into the terminal as Send does.) After a week it stops waiting. One the Mac refuses is
sent again once `terminals` has had the Mac bring the project's tabs back; refused then
too, it stays in its tab as not sent, or goes to the project's Drafts (`historySaveDraft`)
when the tab is gone. A shell command, a message to an agent that starts with "!"
included, still waits two minutes at most and only in memory: run late, it could do harm.

| Request | Reply |
|---|---|
| `{ "t": "queued" }` | `{ "t": "queued", "rev": N, "items": [QueuedPrompt…], "ok": true }` |
| `{ "t": "queuePrompt", "project": "<name>", "terminalId": "<id>", "text": "<prompt>", "tabKey"?: "<tab key>", "id"?: "<the phone's own id>", "at"?: ms, "todo"?: "<to-do id>", "draft"?: "<msgId>", "reqId"?: <any> }` | the same frame, with it last in `items`, or in its old place when Edit took it off and `at` is what it had; `todo` is the to-do the prompt is, which shows Running once it goes in; `draft` is the saved draft it was opened from, which leaves Drafts once it goes in; and `reqId` when one was sent; a tab that a restart gave another terminal is found by `tabKey`, and a prompt sent again with the same `id` (its answer was lost with the link) is taken once; `{ …, "ok": false, "error": "…", "terminalId": "<id>", "text": "<prompt>" }` when the tab isn't open on the Mac or doesn't run an agent, the text is blank, or another copy of lpm on the Mac is the one sending scheduled prompts. Put a refused prompt's `text` back in that terminal's field |
| `{ "t": "queuedResume", "tabKey": "<tab key>" }` | the same frame, with that tab's prompts no longer `paused`. Only a Mac that sends `paused` answers it |
| `{ "t": "queuedSendNow", "id": "<id>" }` | the same frame — it goes into the tab now and leaves the list once typed in |
| `{ "t": "queuedRemove", "id": "<id>" }` | the same frame, without it |
| *(server push)* | `{ "t": "queued", "rev": N, "items": [QueuedPrompt…] }` — the whole list, to every phone, after any change from the Mac or any phone. Drop a frame whose `rev` is lower than the list shown |

**QueuedPrompt**: `{ "id": "<id>", "project": "<name>", "tabKey": "<tab key>", "text": "<prompt>", "agent": "<cli>"\|"", "at": ms, "todo"?: "<to-do id>", "paused"?: true }`, oldest first (by `at`). `agent` is the one it was written for, empty for a shell's prompt and absent from an older Mac. `tabKey` is the tab's lasting key, the `tabKey` of its entry in `terminals`, so a prompt stays with its tab across a restart.

### Machines this Mac connects to

The Linux servers and other Macs this Mac is connected to (desktop: + above
your projects → Server or Another computer), so the phone can add them without
a QR per machine. For each one the phone doesn't have, it asks for a pairing offer and redeems the code with a
normal [`pair`](#handshake-first-frame-required-within-20s) directly against that
machine. The machine is then an ordinary saved machine that the phone reaches on
its own, with this Mac asleep. A machine the phone hasn't added can still be
opened through this Mac with a `relay` connection.

| Request | Reply |
|---|---|
| `{ "t": "machines" }` | `{ "t": "machines", "machines": [{ "slug": "<id>", "name": "…", "platform": "linux"\|"macos"\|"", "serverId": "<uuid>"\|"", "state": "ready"\|"offline"\|"update", "projects": [ProjectInfo…] }…] }` — every enabled connection. `name` is what this Mac's sidebar calls it. `serverId` is the one the machine sends phones on `paired`/`ready`, so a phone can skip a machine it already has; empty until this Mac has talked to a build of it that reports one. `state`: `ready` = this Mac is connected and can get a code; `offline` = not connected; `update` = its lpm predates arming a pairing on request. `projects` (only on a connected machine that answered, and only from a Mac that has it) is the machine's own list in the `projects` reply's shape, its names as the machine itself uses them, in the row order this Mac's sidebar shows, each agent's status naming its `tab` when the machine's lpm says what its tabs are called. `relay: true` means the phone can open it through this Mac with a [`relay`](#handshake-first-frame-required-within-20s) connection, without pairing with it (absent on a Mac that predates relaying). The sidebar order holds each machine's slot as a `peer:<slug>` token. `trouble` (only while the machine isn't connected, or its connection is slow or gone quiet) is what is wrong with it; see below. The Mac also pushes this frame unasked, debounced, whenever a machine connects, drops, slows or changes its projects or agent statuses. Async: waits up to 8s on each machine. A Mac that predates this request never replies |
| `{ "t": "machinePair", "slug": "<id>" }` | `{ "t": "machinePair", "slug": "<id>", "ok": true, "code": "…", "hosts": ["…"], "port": N, "fingerprint": "<hex sha256>", "serverId": "<uuid>", "name": "…", "platform": "…" }` / `{ "t": "machinePair", "slug": "<id>", "ok": false, "error": "…" }` — has the machine arm a single-use pairing code (the same one its QR would carry, 10-minute expiry) and turns its phone server on. `hosts` leads with the address this Mac reaches it at (for a server reached over SSH, the SSH hostname), then the machine's own addresses; loopback is never included. `fingerprint` is the machine's certificate, to verify on the pairing connection like a QR's `f=`. Async: waits on the machine for up to 20s |
| `{ "t": "machineStep", "slug": "<id>", "step": "wake"\|"reconnect" }` | no reply: the next `machines` pushes say how it goes. Does what the same button on the desktop does. Only sent when that machine's `trouble` offered the step |

**trouble**: `{ "text": "Not responding", "tone": "error"\|"pending", "step"?: "wake"\|"reconnect"\|"pairAgain"\|"settings" }`.
`text` is the desktop sidebar's few words for it, shown as is. `tone` is `pending`
while the Mac is working on it or the machine is still connected (`Connecting…`,
`Waking it…`, `Slow`, `Updating lpm…`). `step` is the one thing most likely to help, absent when
there is none: `wake` and `reconnect` are buttons that send `machineStep`;
`pairAgain` and `settings` can only be done on the Mac, so the phone says where
and shows no button. Ignore a `step` you don't know.

A machine that isn't connected and has no `trouble` comes from a Mac that predates
it: the phone doesn't list that machine, as before. With `trouble` it stays in the
phone's list with the projects the phone last saw on it, dimmed, not live, and
impossible to open. The Mac never sends those projects. A machine paused on the
Mac isn't in the frame at all, so the phone lists neither it nor its projects.

### Updating lpm

Installs a newer lpm on the Mac, the same install as its own Update button. Only
sent to a Mac whose `paired`/`ready` carried `selfUpdate: true`; anywhere else
each request answers `{ "t": "<request>", "ok": false, "error": "…" }`. All three
run on a worker, so the reply arrives on the out-queue.

| Request | Reply |
|---|---|
| `{ "t": "updateCheck", "force": bool? }` | `{ "t": "updateCheck", "ok": true, "currentVersion": "0.6.10", "latestVersion": "0.6.12", "updateAvail": true, "keepsAgents": true, "phase": "idle", "progress": -1 }` / `{ "t": "updateCheck", "ok": false, "error": "…", "keepsAgents": bool, "phase": …, "progress": … }` — the newest release on the Mac's update channel (Stable, or Beta when the Mac's Settings choose it) and whether this Mac is behind it. The release check is cached on the Mac for an hour, and a change of channel starts it over, so asking on every connect is fine. `force: true` (the phone's **Check for lpm Updates…**) skips that cache and asks GitHub now, refreshing it; a Mac that predates `force` ignores it and answers from the cache. `phase`/`progress` are the install running now, as in `updateProgress` below, and ride a failed check too — a phone that reconnects mid-install sends this to catch up. `keepsAgents: true` says every terminal there runs in lpm's terminal host, so the restart an update ends in leaves the agents in them working and the phone installs without warning that it would stop them; absent (a Mac that predates it) or false, warn as before. `restart` (RestartImpact, below) says what the restart would do right now, so the bar can say whether now is a good time before anyone presses Update; it rides only a reply with `updateAvail: true`, and a Mac that predates it leaves it out, and the phone falls back to `keepsAgents`. `scheduled` is the install waiting for work to finish (`{ "version": "0.6.12", "stable": bool, "waiting": "1 agent in api; 1 action in web" }`, `waiting` empty once nothing holds it), or null. `landed` (UpdateNote, below) is present from when lpm came back from an update until it next restarts, saying what this one did; a Mac from before that rule sends it for ten minutes |
| `{ "t": "updateInstall" }` | Steps arrive as `updateProgress` (below). A finished install restarts lpm, so there is **no** reply: the connection drops, and the next `ready` carries the new `version`. A reply means it stopped short: `{ "t": "updateInstall", "ok": true, "cancelled": true }`, or `{ "t": "updateInstall", "ok": false, "error": "…" }` (already up to date, another install already running, the app can't replace itself where it sits, a failed download…) |
| `{ "t": "updateCancel" }` | `{ "t": "updateCancel", "ok": true, "stopping": bool }` — stops the install while it is still checking or downloading. `stopping` is false once it has started replacing the app (it then runs on to the restart) or when none is running |
| `{ "t": "updateSchedule" }` | `{ "t": "updateSchedule", "ok": true, "scheduled": { "version", "stable", "waiting" } }` / `{ "ok": false, "error": "…" }` — the desktop's **Update when done**, what `lpm update` does: installs the newest release once no agent in a terminal the host doesn't run is mid-turn and no background action is running, then restarts as `updateInstall` does. With nothing to wait for it installs within seconds. Every phone hears of it as `updateScheduled` |
| `{ "t": "updateUnschedule" }` | `{ "t": "updateUnschedule", "ok": true, "cancelled": bool }` — calls off the install waiting to start; `cancelled` is false when none was waiting |

**RestartImpact**: `{ "keeps": N, "stops": [{ "project": "<name>", "name": "<display name>", "agents": N, "terminals": N }…], "waits": [{ "project": "<name>", "name": "<display name>", "action": "<action name>" }…], "hosting": bool }`. `keeps`: agents mid-turn (working or waiting for an answer) in terminals the terminal host runs, which carry on through the restart. `stops`: per project, `agents` mid-turn and `terminals` running another program (an editor, ssh, a test run) in terminals lpm runs itself, which the restart stops. `waits`: background actions running, which run inside lpm and stop with it; show `action` as the label of the project's action of that name when the phone has it. `hosting`: new terminals start in the host, so what stops is in terminals opened before “Keep agents running when lpm quits” was on; false means that setting is off. Show it as the desktop does, the worst first: anything in `stops` → "1 agent would stop · api" ("1 agent and 1 terminal would stop · api", "3 agents would stop · 2 projects") and the button reviews it; else anything in `waits` → "Waits for Run Tests · then installs" ("Waits for 2 actions · then installs") and the button is Update After, which sends `updateSchedule`; else `keeps` > 0 → "Safe now · 3 agents keep running" and Update installs; else no line. The review offers **Update When Done** (`updateSchedule`) when anything in it can finish — an agent in `stops` or an action in `waits` — and **Update Anyway** (`updateInstall`; **Update Now** when nothing is in `stops`).

**UpdateNote**: `{ "from": "0.6.10", "to": "0.6.12", "restart": { "kept": N, "stopped": N, "ended": N, "actions": N }? }`. `restart` is there when lpm on the Mac installed the update itself: `kept` agents carried on, `stopped` agents were stopped mid-task, `ended` other programs ended, `actions` background actions stopped. Say it as "3 agents kept running · 1 agent stopped mid-task · 1 terminal ended · 1 action stopped", leaving out the zeros. The phone tells each update once, by the release it last saw that Mac run: one it watched land that stopped nothing goes away by itself; one that stopped, ended or cut off anything, or that landed while nobody watched from this phone, stays until it's closed, across launches, and a second update before then is told as one, from the first `from`, with what stopped added up. A phone that never saw the Mac run another release says nothing. **What's New** opens `https://github.com/gug007/lpm/releases/tag/v<to>`. Without `landed` the phone says only what it watched, as before.

**`updateProgress`** (pushed to **every** phone, for every install on the Mac —
started by a phone, by someone at the Mac, or by another Mac):
`{ "t": "updateProgress", "phase": "checking"|"downloading"|"installing"|"idle", "progress": N }`.
Always the whole state, never a delta. `progress` is the download's whole percent,
`-1` until known and in every other phase. `idle` means an install stopped short
(cancelled or failed); an install that finished never sends it — lpm restarts
instead. Once `installing` arrives the Mac can't stop it, and the connection
dropping after it is that restart.

### Keep awake

Keeps the Mac from sleeping, the same as its Keep awake menu: while agents work
(any agent on the Mac working, or waiting for an answer unless `countWaiting` is
false, then `tailMinutes` more after the last one finishes), for a set time, or
until turned off. A set time picked while it follows agents goes back to them when it
ends (`agentsAfter`). Whatever the mode, the Mac also stays awake while somebody is in
a tab it shares (`sharing`), and while the switch under Mobile devices in its Settings
holds it (`reach`). Only sent to a Mac whose `features` has `"keepAwake"`.

| Request | Reply |
|---|---|
| `{ "t": "keepAwake" }` | `{ "t": "keepAwake", "state": KeepAwake }` |
| `{ "t": "keepAwakeSet", "mode": "off"\|"agents"\|"timed"\|"always"\|"extend", "minutes": N? }` | `{ "t": "keepAwakeSet", "ok": true, "state": KeepAwake }` / `{ "t": "keepAwakeSet", "ok": false, "error": "…", "state": KeepAwake }`. `minutes` (1–5999) goes with `timed`, and with `"extend"`, which adds them to the set time or the after-agents countdown that is running (an error when neither is) and keeps the mode. The phone picks the mode; how it holds (`tailMinutes`, `screen`, `battery`, `floor`, `countWaiting`) stays with the Mac's Settings |

**`keepAwake`** (pushed to **every** phone whenever it changes — from the Mac, a
phone, a paired Mac, `lpm awake`, or by itself as a set time or the countdown runs
out, the Mac is unplugged or its battery runs low): `{ "t": "keepAwake", "state": KeepAwake }`.
Always the whole state.

### Lock or sleep

Locks the machine's screen or puts it to sleep, now or once nothing works on it any
more. Only sent to a machine whose `features` has `"power"`; the phone offers each
action its `MacPower` says the machine can do (a headless host has no screen to lock).

| Request | Reply |
|---|---|
| `{ "t": "power" }` | `{ "t": "power", "state": MacPower }` |
| `{ "t": "lockScreen" }` | `{ "t": "lockScreen", "ok": true }` once the screen is locked (macOS: as Control-Command-Q does; Linux: `loginctl lock-session`; Windows: `LockWorkStation`) / `{ "t": "lockScreen", "ok": false, "error": "…" }` |
| `{ "t": "sleepNow" }` | `{ "t": "sleepNow", "ok": true }`, then the machine sleeps about 1.5 s later so the reply gets out (macOS: `pmset sleepnow`; Linux: `systemctl suspend`; Windows: `SetSuspendState`), and every phone gets the usual `bye` with `"sleep"` / `{ "t": "sleepNow", "ok": false, "error": "…" }` |
| `{ "t": "sleepWhenIdle", "on": bool }` | `{ "t": "sleepWhenIdle", "ok": true, "state": MacPower }` / `{ "t": "sleepWhenIdle", "ok": false, "error": "…", "state": MacPower }`. `on` (default true) arms Sleep When Agents Finish: once no agent on the machine works or waits for an answer (waiting ones are left out while Keep awake's `countWaiting` is off) and no automation runs, it stays that way for 30 s, and Keep awake's `tailMinutes` after the last agent are over, the machine pushes `"<name> is asleep"` (below) and sleeps 5 s later. Arming with nothing working is refused ("Use Sleep Now instead"); `on: false` cancels it. It lasts until it fires, is cancelled, or lpm quits |

**`power`** (pushed to **every** phone whenever it changes: armed or cancelled from
any phone or the Mac's Keep awake menu, fired, or how many agents and automations work changed, once a phone has
asked): `{ "t": "power", "state": MacPower }`. Always the whole state.

### Disk space

Freeing space on a Mac that is low on it, from the phone. Only sent to a Mac whose
`features` has `"diskClean"`.

| Request | Reply |
|---|---|
| `{ "t": "disk" }` | `{ "t": "disk", "state": MacDisk }`. While the disk is low, this has the Mac add up what could go, unless it did in the last half hour, and push `disk` once it knows. The phone asks after `ready` and when it comes back to the app |
| `{ "t": "diskClean" }` | `{ "t": "diskClean", "ok": true, "state": MacDisk }` once it started / `{ "t": "diskClean", "ok": false, "error": "…", "state": MacDisk }`. Frees what `comesBack` counts: only what the Mac ticks by itself under "Safe to clean" on its Disk space page (build files, old test runs, download caches, simulator pictures). Each is looked at again right before it goes, and stays if something uses it by then, or its owner unticked it. It goes on if the phone leaves |

**`disk`** (pushed to **every** phone when the disk gets low, has room again, and with each
step of a cleanup, once a phone has asked): `{ "t": "disk", "state": MacDisk }`. Always the
whole state.

`MacDisk`:

```jsonc
{
  "low": true,                 // by the rule of the Mac's own warning; false hides the card
  "free": 14200000000,         // bytes; null if it can't tell
  "total": 494000000000,
  "comesBack": {               // null until it is added up
    "bytes": 37200000000,      // 0 when too little is left to be worth it: no button then
    "groups": [{ "name": "Build files", "bytes": 24000000000 }]   // the biggest first
  },
  "cleaning": null,            // { "freed", "of", "name" } while it goes: bytes, and what goes now
  "cleaned": null              // { "freed", "problem" } of the last one a phone started; `problem` or null
}
```

The phone shows a card on top of the projects list while `low` is true: "Studio is low on
disk space", "14.2 GB is free. What comes back by itself makes room for 37.2 GB more." and
**Free 37.2 GB…**, which rests while the Mac is out of reach. That opens a sheet with the
`groups`, which starts the cleanup, then shows how far it is and what it freed.

### Agent tabs and files

What the phone's New Tab sheet, Resume Session list and Files screen read. Each
needs its feature flag: `"agentLaunch"` (`agentOptions`, `newTerminal` with an
`agent`), `"agentSessions"` (`agentSessions`, `resumeSession`), `"chatSearch"`
(`chatSearch`), `"actionPrompt"`
(`runAction` with a `prompt`), `"listDir"` (`listDir`), `"locatePath"`
(`locatePath`). Opening a tab, new or resumed, is the main window's job (the
`runAction` relay), so those answer `ok: false` while it is closed. SSH projects
get no session list and no folder listing: their agents and files are on another
machine.

**Starting an agent.** `newTerminal` with an `agent` runs the project's own
button for it when it has one — a terminal action with no inputs and no prompt
of its own whose command launches that CLI — in a **new** tab with that action's
label, emoji and colour; otherwise the CLI's bare command (`claude`, `codex`,
`gemini`, `opencode`), labelled with the agent's `label`. `model` and `effort`
are pinned as session-only flags, as the desktop's launch picker pins them
(Claude Code and Codex; `""` leaves the agent's own default). `mode`, one of the
agent's `modes`, is pinned the same way, in place of a mode the project's button
names and of a switch that skips every question (`--permission-mode plan` for
Claude Code, `--approval-mode plan` for Gemini). A non-empty
`prompt` is submitted once the agent is ready. An `agent` the Mac doesn't know
opens a plain terminal.

**Run in Terminal.** A fenced block in an agent's answer has Copy, in a header
over it that names its language or, with no language, in its corner (always
shown on the phone, on hover or focus on the desktop). A block in `sh`, `bash`,
`zsh`, `shell`, `console`, `shell-session`, `shellsession` or `terminal` also
offers Run in Terminal, when `features` has `"terminalTyped"`: `newTerminal`
with the block's commands as `typed`, then the new tab opens on the phone as
one from New Tab does. A block that shows a session with `$ ` prompts gives the
lines after the prompts, and the lines that continue one (after a trailing
`\`), without the output between them; any other block gives its text as it is,
trimmed. A block with no language, or a plain-text one (`text`, `txt`, `plain`,
`plaintext`), offers it too when it names no file and reads as commands: it
opens at a `$ ` prompt, or each of its lines, twelve at most, starts with a
known tool or a `./script` and reads as neither a sentence nor output
(`plainCommands.ts`, `PlainCommands.swift` and `PlainCommands.kt` hold the same
rule). The desktop's own Run opens the tab on screen there.

**The New Tab sheet** offers what the desktop's empty project offers: a
terminal, then the project's actions that open an agent — a `terminal` action
whose `cmd` runs one of the `agentOptions` ids as a command word (`claude`,
`/usr/local/bin/codex …`, `codex.exe` on Windows), in `actions` order. A
header split button or menu holding any of them stays one entry, with only
those items: a split leads with the item its button runs (`primary`, or the
item last run from it for `last-used`), a menu with no `primary` and no `cmd`
of its own only opens. Picking one runs the action with `runAction` and the
typed task as its `prompt`, after its inputs and confirmation. A project with
no such action, or a Mac without `"actionPrompt"`, offers the bare agents of
`agentOptions` instead, each with its model, effort and mode, opened with
`newTerminal`. Mode is left out on an SSH project: its agents run on the host,
whose own versions the Mac can't ask.

**Fixing CI** offers the same list, less the agent actions that start on a task
of their own, since the failing checks are the task: an action with a
non-blank `prompt`, or whose `cmd` hands the agent a quoted argument with a
space in it after the agent's command word, not right after a `-` flag and
before any `;`, `&` or `|` (`claude "Review my changes"`, but not
`claude --append-system-prompt "Be brief"`). When that leaves no agent action,
it offers the bare agents.

**Sessions** are the desktop's Resume session list: every conversation Claude
Code and Codex stored for the project's folder, newest first, minus the rows
hidden on the desktop. A row's `title` is the name the person gave its tab, else
the agent's title, else the opening prompt, else the closed tab's label, else
`"Untitled session"`. `preview` (the opening prompt) is `""` when it only restates
the title. Closed tabs with no transcript behind them aren't listed.

| Request | Reply |
|---|---|
| `{ "t": "agentOptions" }` | `{ "t": "agentOptions", "agents": [AgentOption…] }` — the agents a tab can start, in the desktop's order, with the models and levels its launch picker lists (see AgentOption below). `[]` until the Mac's main window has started. Arrives on the out-queue, up to 2 s later the first time, while the Mac reads which modes each CLI takes (`modes`); when that takes longer the list comes without them, and once more with them |
| `{ "t": "agentSessions", "project": "<name>", "search"?: "<text>", "limit"?: N }` | `{ "t": "agentSessions", "project": "<name>", "search": "<as asked>", "limit": N, "ok": true, "sessions": [AgentSession…], "hasMore": bool }` / `{ "t": "agentSessions", "project": "<name>", "search": "<as asked>", "limit": N, "ok": false, "error": "…" }` — one page, newest first. `search` and `limit` echo the request (`""` and 40 when it left them out): replies can land out of order, so drop one whose `search` isn't the query on screen. `search` matches titles and opening prompts on the Mac; `limit` defaults to 40 (clamped 1–500). `hasMore` means older ones exist: ask again with a bigger `limit`. Reading transcripts takes a while, so the reply arrives on the out-queue |
| `{ "t": "chatSearch", "project": "<name>", "query": "<words>" }` | `{ "t": "chatSearch", "project": "<name>", "query": "<as asked>", "ok": true, "chats": [ChatSearchHit…], "searched": N, "more": bool }` / `{ "t": "chatSearch", "project": "<name>", "query": "<as asked>", "ok": false, "error": "…" }` — the project's Claude Code, Codex and OpenCode conversations that say the words in what was asked or answered (case ignored; tool calls and their output aren't searched), newest first, at most 3 places in each and 40 in all. Fewer than 2 characters finds nothing. `searched` is how many conversations were read and `more` means older ones were left unread. Replies can land out of order, so drop one whose `query` isn't the words on screen; a newer `chatSearch` from the phone stops the one before it, which then answers with what it had found. It reads transcripts, so the reply arrives on the out-queue. Each conversation's `session` is its `agentSessions` row, so it resumes and opens like one |
| `{ "t": "resumeSession", "project": "<name>", "provider": "claude"\|"codex"\|"gemini"\|"opencode"\|"cursor", "sessionId": "<id>", "title": "<row title>" }` | `{ "t": "resumeSession", "ok": true }` / `{ "ok": false, "project": "<name>", "error": "Open the lpm app on your Mac to resume a session." }` — relay; continues the conversation in a new tab behind whatever the Mac shows, exactly as picking it in the desktop's Resume session does: the tab history's own resume command and name when the project closed that tab, else `claude --resume <id>` / `codex resume <id>` / `gemini --resume <id>` / `opencode --session <id>` / `cursor-agent --resume <id>` named `title`. A Mac older than the last three ignores them, so the phone sends one only from a row that Mac listed. A conversation already open in a tab (its row's `openIn`) gets no second one — open that tab instead. One whose tab was closed seconds ago, while the Mac still offers Undo, comes back in that tab under its old id, along with any tabs closed together with it. The new terminal appears on a subsequent `terminals` re-request |
| `{ "t": "listDir", "project": "<name>", "dir": "<relative dir>" }` | `{ "t": "listDir", "project": "<name>", "dir": "<dir>", "ok": true, "root": "<abs project root>", "entries": [DirEntry…] }` / `{ …, "ok": false, "error": "…" }` — one folder (`""` = the project root), as the desktop's Files tab lists it: folders first, then names in natural order regardless of case; `.git` and other VCS folders never listed. The path is confined to the project (`..` is refused). A file opens with `fileChunk` at `<dir>/<name>`; `root` joined with that is its absolute path (Copy Path). With `"locatePath"`, `dir` can also be absolute: a folder outside the project, as `locatePath` gave it in `at`, or one under it. Its entries carry no Git marks, and `<dir>/<name>` is already the absolute path. Out-queue |
| `{ "t": "locatePath", "project": "<name>", "path": "<as typed>" }` | `{ "t": "locatePath", "project": "<name>", "path": "<as typed>", "ok": true, "kind": "file"\|"dir"\|"missing", "at": "<abs path>", "rel": "<relative path>"\|null }` / `{ …, "ok": false, "error": "…" }` — where a typed path leads on the machine. `path` is absolute, under the home folder (`~/`), or relative to the project (`./`, `../`); `rel` is its place in the project (`""` is the project's own folder), `null` outside it. `"missing"` covers what nothing can open, such as a socket. Out-queue |

Go to file filters the `mentions` index. A query that starts with `~/` or `../`, or with
`/` or `./` and goes on from there, is also sent to `locatePath`, after a short pause,
and its answer gets a row above the matches: a file opens with `fileChunk` at `rel`, or
at `at` outside the project; a folder is pushed with `listDir` at `rel`, or at `at`
outside the project, where its row says "Outside the project". `"missing"` adds no row,
since the matches may still hold what was meant (`/api` finds the `api` folder). Without
the feature a path is a query like any other. An SSH project is refused, as `listDir`
refuses it.

### An agent's conversation

Only when `features` has `"agentConversation"`. An agent tab's conversation as a list
— what the person asked, what the agent said, and one line for each thing it did —
which the phone's terminal screen shows in place of the terminal (More → View →
Conversation). The Mac reads it from the transcript Claude Code, Codex or OpenCode
keeps, so it holds the whole conversation and not what the terminal still has on
screen. As with `answers`, the phone names the terminal and never a session, and it
offers the view only for a local `claude` or `codex` tab, or an `opencode` one listed
with `canContinueIn` (OpenCode 2 reports its session; OpenCode 1 doesn't, and a Mac that
predates it lists none); a tab whose agent hasn't started a conversation yet, or that
the Mac knows none for, has an empty one. A forked Codex tab's starts at the fork: its
rollout holds nothing from before it. OpenCode's has no `usage`, and what it asks
(a permission, a question) is answered in the terminal: until then the phone holds a
message back, as Enter would pick the highlighted answer. A prompt to `opencode` that ends
in an `@` word goes out with a space after it, or OpenCode's file list takes its Enter.

When `features` has `"conversationAgents"`, `conversationWatch`, `conversationUnwatch`,
`conversationKept`, `conversationPage`, `conversationDetail` and `conversationImage` take an optional
`"agent": "<entry id>"`: the id of a subagent's call in the tab's conversation (one
whose entry carries `agent`). The request is then about that subagent's own
conversation, read from the transcript Claude Code writes for it
(<session>/subagents/) or the session OpenCode gives it, and the replies and
`conversation` frames carry the same `agent`. Its first entry is the prompt Claude gave it, with `origin.via` `"claude"` (no
`origin` from OpenCode);
a message a person sent it while it worked shows as a prompt of its own. A watch with
`agent` is separate from the tab's: the phone keeps both while an agent's chat shows
over the tab's. Until the Mac finds that transcript the list is empty, and it keeps
looking while the watch lasts. Only Claude Code and OpenCode tabs have one. The phone
can't send an agent a message directly: Claude Code has no way in for one typed at the prompt, so the phone sends
the tab a prompt asking Claude to pass it on with SendMessage, word for word, as the
desktop does. OpenCode has no such tool, so a message sent there goes to the tab's own
agent as written.

| Request | Reply |
|---|---|
| `{ "t": "conversationWatch", "id": "<termId>", "project": "<name>", "limit"?: N }` | Pushes `conversation` frames: the newest `limit` entries at once (80 when left out, clamped 1–200, fewer when they come to more than about 512 KiB; the newest always goes out), then what changes, checked every 500 ms — nothing while the conversation is quiet. Watching the same terminal again starts over with a whole list. The watch belongs to the connection: it ends on `conversationUnwatch` or when the socket closes, so the phone sends it again after a reconnect |
| `{ "t": "conversationUnwatch", "id": "<termId>" }` | — (no reply) |
| `{ "t": "conversationKept", "id": "<termId>", "from": "<entry id>", "before": "<entry id>", "marks": ["<v>"…] }` | — (no reply) — what the phone holds from before its watch's list, so that is kept current too: `from` is the first entry it holds, `before` the one the list starts at, `marks` the `v` of each entry from `from` up to, not including, `before`. The next `conversation` frame (`reset: false`) has those of them that changed since, if any, and from then on the watch's list starts at `from`. Ignored when `before` isn't where the watch's list starts, or `from` is no longer in the conversation. See below |
| `{ "t": "conversationPage", "id": "<termId>", "project": "<name>", "before": "<entry id>", "until"?: "<entry id>", "limit"?: N, "reqId": <any> }` | `{ "t": "conversationPage", "id": "<termId>", "ok": true, "items": [ConversationItem…], "more": bool, "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — the entries before `before`, oldest first; `more` is whether there are still earlier ones. With `until` it goes back to that entry and 20 before it instead of `limit`, as many as fit in about 512 KiB: ask again from the first entry it brings until `until` is among them. Its entries say all that a frame's do, and leave out the turns the person went back over. Refused once `before` or `until` is no longer in the conversation. Worker thread |
| `{ "t": "conversationPin", "id": "<termId>", "project": "<name>", "item": "<entry id>", "at"?: N, "text": "…", "reqId": <any> }` | `{ "t": "conversationPin", "id": "<termId>", "ok": true, "pins": [ConversationPin…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — pins a `"prompt"` or `"text"` entry, for every device: `at` is the entry's and `text` all of the message's words, which the Mac makes the pin's `label` and `preview` from. A reply written in pieces is pinned by its last entry, with every piece's words. 50 a conversation at most. Only when `features` has `"conversationPins"`. Worker thread |
| `{ "t": "conversationUnpin", "id": "<termId>", "project": "<name>", "item": "<entry id>", "reqId": <any> }` | `{ "t": "conversationUnpin", "id": "<termId>", "ok": true, "pins": [ConversationPin…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` |
| `{ "t": "answerVideo", "id": "<termId>", "project": "<name>", "item": "<entry id>", "depth": "idea"\|"steps"\|"code", "quality"?: "low"\|"normal"\|"high", "reqId": <any> }` | `{ "t": "answerVideo", "id": "<termId>", "ok": true, "videos": [AnswerVideo…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — has the Mac make a video explaining the answer in entry `item`, in place of the one it has (stopped or failed, a finished one is back): the main idea, step by step, or through the code. Without `quality` it's the Mac's default one (`videoQuality` in `projects`). It's made in the background, so the reply has it at `"making"` and `conversation` frames carry what changes. A reply written in pieces goes by its last entry. Only when `features` has `"answerVideos"`. Worker thread |
| `{ "t": "answerVideoRemake", "id": "<termId>", "project": "<name>", "video": "<video id>", "quality": "low"\|"normal"\|"high", "reqId": <any> }` | `{ "t": "answerVideoRemake", "id": "<termId>", "ok": true, "videos": [AnswerVideo…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — has the Mac make a `"ready"` video again at another quality, with the script and the voice it has. The new one, `"making"` under an id of its own, takes its place; stopped or failed, the finished one is back. Only for a video that has a `quality`. Worker thread |
| `{ "t": "answerVideoRemove", "id": "<termId>", "video": "<video id>", "reqId": <any> }` | `{ "t": "answerVideoRemove", "id": "<termId>", "ok": true, "videos": [AnswerVideo…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — takes a video away, stopping one still being made (the finished one it was to replace is back), or puts away an `unfinished` one by its `id`. The finished file stays on the Mac |
| `{ "t": "conversationDetail", "id": "<termId>", "project": "<name>", "item": "<entry id>", "whole"?: true, "reqId": <any> }` | `{ "t": "conversationDetail", "id": "<termId>", "ok": true, "item": "<entry id>", "parts": [ConversationPart…], "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — what one tool call was given and what came back, read when its line is opened. `parts` is empty when the line says it all. A call still running has its input alone, so ask again once its `state` changes. For a `"prompt"` entry with `cut` it is one part, all the prompt says. `whole` asks for every part uncut, for Load All and Copy on a part that says `earlier` or `later`, and for a step's Copy Command, which copies the `"Command"` part; a Mac that predates it ignores it and says neither. Worker thread |
| `{ "t": "conversationImage", "id": "<termId>", "project": "<name>", "item": "<entry id>", "index": N, "reqId": <any> }` | `{ "t": "conversationImage", "id": "<termId>", "ok": true, "mime": "image/png"\|"image/jpeg"\|…, "data": "<base64>", "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — picture `index` (from 0, below the prompt's `images`) of a `"prompt"` entry, so the list's frames never carry them. It comes as it was pasted, not scaled down: one over 2 MB is refused with "Too large to show here.", so draw it at the size the row needs. Claude Code keeps it in its transcript and Codex in a file it saved, which can be gone ("The image is no longer on this Mac."). Refused once `item` is no longer in the conversation. Only when `features` has `"conversationImages"`. Worker thread |

**`conversation` frames**: `{ "t": "conversation", "id": "<termId>", "agent"?: "<entry id>", "project": "<name>", "ok": true, "reset": bool, "items": [ConversationItem…], "more"?: bool, "usage"?: ConversationUsage, "held"?: ConversationHeld, "mode"?: ConversationMode, "pins"?: [ConversationPin…], "videos"?: [AnswerVideo…], "videosOff"?: "…", "agentVideos"?: [AgentVideo…] }`,
or `{ …, "ok": false, "error": "…" }` when it can't be read. With `reset: true` the
list is the conversation's newest entries, and `more` says whether earlier ones
exist: it comes first, and again when the list isn't the same one further on (`/clear`
started another session, or the person went back to an earlier prompt). Entries the
phone holds from before the first of them stay when that first one is among them,
so a reconnect keeps what was scrolled back to. With `reset: false`, `items` are
entries that changed or are new: replace those whose `id` the phone has, append the
rest in order.

A watch follows its own list alone: from the first entry of its `reset: true` frame on.
What the phone holds from before that, scrolled back to with `conversationPage` or kept
through a `reset: true` frame, can still change (an agent finishes, a turn is undone), so
the phone says so with `conversationKept`, once each time its list's first entry isn't
the one the watch starts at: right after a page was put before the list, and after a
`reset: true` frame that left earlier entries in place. From then on the watch starts at
`from`. Entries carry `v` for this, and a Mac that predates it sends none: tell it nothing.

A prompt sent from the phone shows under the list until the agent writes it down. Each
prompt entry that's new puts away the waiting one with its words (a failed one only when
none on its way has them); else, when it comes after an entry the phone already had (or in
a list that was empty), the oldest one still on its way, and never a failed one. Words are
compared without the paths of attached pictures, which the agent lifts out, with any run
of spaces as one, and with `! cmd` as `!cmd`.

**ConversationUsage**: `{ "used": N, "window": N, "left": N, "cost"?: N }` — how full the
agent's context window is after its newest reply: `used` tokens of a `window`, and the
whole percent `left` (Codex's own way: the 12,000 tokens it always holds count for
neither). `cost` is what the session has cost in US dollars, which only Claude Code's
status line says, so only while the Mac reads it (the plan limits setting is on). The
window is what the transcript or status line says, else Claude's 200,000, or 1,000,000
for a `[1m]` model. Every `reset: true` frame and every frame whose entries changed
carries it; it also comes alone, as `"reset": false, "items": []`, when it changed with
no entry changing (a status line read after the transcript went quiet). Keep the last
one a frame carried. Left out until the conversation has a reply that says it, and by a
Mac that predates it. The composer shows it beside the model: a ring with "70%", amber
under 20%, that opens a card: "Context", "N% left", a bar, "61k of 200k tokens used",
"This session" and the cost when there is one, the plan's weekly use from `limits`
("Claude plan, this week" · "N% used") when the phone has it, read for the tab's own
`claudeAccount` or `codexAccount` (the freshest reading only when the Terminal names
none), and "Claude compacts the
conversation on its own when context runs low." (Codex by name for Codex). The newest
compacted notice ends in "N% left now", which opens the same card.

**ConversationPin**: `{ "id": "<entry id>", "at"?: N, "label": "…", "preview"?: "…" }` — a
message the person pinned, oldest first: how it starts and goes on, without its Markdown.
The computer keeps them with the session, so every device shows the same ones. Every
`reset: true` frame carries them, `[]` when there are none, and so does the first frame
after they change, with no entry needing to; keep the last ones a frame carried. A Mac
that can't keep them never sends any, nor does an agent's own conversation (`agent`), and
the phone then offers no Pin. While there are pins a bar across the top of the chat, in
place of the line with the current prompt, shows the last one that starts above the top
of the screen, or the last of all when none does: a tick for each, `label` over `preview`
(its day and time without one), "2 of 3", and a list of them all to go to or unpin.
Going to one brings its message to the top, tinted for a moment: an entry the phone
doesn't have is paged back to with `until`, and one folded into a finished turn's work has
the work opened. Pin and Unpin are first in a prompt's menu and in More under a reply, or a
button beside it once Customize Footer switches it on.

**AnswerVideo**: `{ "id": "…", "item": "<entry id>", "depth": "idea"|"steps"|"code",
"quality"?: "low"|"normal"|"high",
"stage": "making"|"ready"|"failed", "step": 0–3, "startedAt": N,
"now"?: { "label": "…", "percent"?: 0–100, "endsAt"?: N }, "title"?: "…", "still"?: "…",
"error"?: "…", "unfinished"?: { "id": "…", "why": "…" },
"media"?: { "path": "…", "kind": "video", "version"?: N, "made": true, "duration"?: N,
"poster"?: "…", "chapters"?: [{ "at": N, "title": "…" }] }, "lines"?: [{ "at": N, "text":
"…" }] }` — a video explaining one answer, one at most for each. `step` is what it's on:
writing the script, recording the voice, drawing the scenes, putting it together; a
`"failed"` one keeps the step it stopped at, and `error` says why when that's known. `now`
is what one being made is doing, to show in place of the step's name: `percent` is how far
that step is (100 once it's done, which isn't shown as a number), and `endsAt`, in epoch
ms, when the video will be ready, which only the last step knows; the phone counts it down
itself. It's left out while the script is written, and by a Mac that can't tell, whose
current step then shows half full. `still` is a picture of one on its way, or the last one
of a stopped one, read with `fileChunk`; there's none before its scenes are drawn, nor from
an older Mac. A
`"ready"` one has `media`, whose file and `poster` are read with `fileChunk`, and `lines`,
what it says and from which second. One with `unfinished` is back after a newer one that was
to take its place failed: under it, say that the new video didn't finish, and `why`, with a
Dismiss that sends `answerVideoRemove` with the `id` in it. It's left out once dismissed or
made again, and by a Mac that predates it. The computer keeps them with the session, so every
device shows the same ones: every `reset: true` frame carries them, `[]` when there are
none, or `videosOff` with the reason when none can be made there, and so does the first
frame after they change; keep the last ones a frame carried until the next `reset: true`.
A Mac that predates them sends neither, nor does an agent's own conversation (`agent`), and
the phone then offers no video. The button sits in the row under a reply, dimmed with
`videosOff` (a tap says why): it asks how far the video goes, turns into how far along it
is, and goes once there's one to play. Under the row is the player, the same size
throughout: `still` under the step, its share and "2 min left" with Stop, then the `poster`
with Play, whose tap opens the player with its lines and chapters, or `still` under a warning
sign with why it stopped, Try Again and Dismiss. Beside a finished one's title are Make It
Sharper, for one in Low quality, and Video Options. The phone keeps where each video was
left: its poster then says "0:31 left" over a bar, and Play goes on from there. The Mac's notification that one is ready, or stopped,
opens its tab (`"target": "tellWhen"`).

**AgentVideo**: `{ "id": "…", "title": "…", "stage": "making"|"ready"|"failed",
"step": 0–3, "startedAt": N, "runAt": N, "now"?: { "label": "…", "percent"?: 0–100,
"endsAt"?: N }, "quality"?: "low"|"normal"|"high", "still"?: "…", "error"?: "…",
"media"?: … }` — a video the chat's own agent makes with explaincast, because it was asked
for in the chat. `step`, `now`, `error` and `media` are as an AnswerVideo's; `now.label`
ends in "again" when the video was finished before and is being made anew. `still` is a
picture of it so far, read with `fileChunk`, and `runAt`, in epoch ms, when the making of
it last began. A `reset: true` frame carries them when there are any, and so does the
first frame after they change, `[]` once there are none; keep the last ones a frame
carried until the next `reset: true`, and take one without them for none. An agent's own
conversation (`agent`) never has them. They sit in the chat rather than under one reply:
at the end of all that came of the last prompt sent by `runAt`, above the next one, as a
player the size of a video in a reply. It shows `still`, a ring with the percent where Play
will be, what it's doing with the time left (or how long since the prompt), and the four
steps' bars, then the finished video. A `"ready"` one goes from there once a reply to that
prompt has its file in `media`, a `"failed"` one once the person sends another prompt. Stop
and Try Again are sent to the agent as a message, since it is the one making it. A reader
further up when one gets ready finds "Video ready" on the button back to the end, which
goes to it.

A `"prompt"` entry that starts with `/explaincast` or `$explaincast` is drawn as what the
video is about under "Video", or "Video · High quality" when it has `--quality high`, never
as the command. Copy and Edit still take the prompt as it was sent.

**ConversationHeld**: what holds Claude Code up now, which its transcript doesn't say, so
the Mac reads it off the tab's screen (`agent_screen_held.rs`, the twin of the desktop's
`agentHeld.ts`). Every frame carries it while it lasts, and a frame without it (other than
an `ok: false` one) says it's over, so keep only the newest frame's. It also comes alone,
as `"reset": false, "items": []`.
- `{ "kind": "retry", "reason": "…", "secs": N, "attempt": N, "of": N }` — a request
  failed and goes out again in `secs`, counted from when the frame came in; after `of`
  tries the turn stops. A new frame comes with each try, not each second. It stands in for
  the Working line: "Retrying in 8s · attempt 5 of 10" ("now" once the time is up), with
  `reason` under it.
- `{ "kind": "limit", "when": "at 4am" }` — the turn stopped at the plan's limit and Claude
  goes on by itself `when` it resets ("shortly" once it has). The `error` notice under the
  last entry then draws as a blue card, "Claude will continue by itself at 4am", with Don't
  Continue (Esc, an `in` frame, which is how Claude's own screen cancels it) and Show
  Terminal; on a tab that can move, Don't Continue goes beside Continue on <account> and
  Other Account.
- `{ "kind": "compact" }` — Claude is summing up the conversation to free up context, by
  itself or for a typed /compact. The Working line then reads "Compacting" with "the
  conversation to free up context" after it, and keeps the turn's time.

Only for Claude Code, and left out by a Mac that predates it.

**ConversationItem**: `{ "id": "…", "v"?: "…", "at"?: N, "kind": … }`, oldest first, where
`at` is when the transcript says the entry was written, in epoch ms — for a `"tool"` when it
was called, which stays as it finishes — left out when it gives no time (and by a Mac that
predates it). `v` is the Mac's mark of what the entry says, which changes with it: keep it as
it came and send it back only in `conversationKept`. Left out by a Mac that predates that.
And one of:

- `"kind": "prompt"`, `"text"`, `"cut"?: true`, `"images"?: N`, `"turn"?: TurnStats` — what
  the person asked, as they typed it (a slash command as `/name args`); `images` counts what
  was pasted with it. One over 8,000 characters comes as its start, ending in "…", with
  `cut`: `conversationDetail` has all of it, which Show More, Copy, Edit and Resend and a
  rewind ask for first, and hand over nothing when it can't be read. A Mac that predates
  `cut` cuts it without saying so. `turn` is `{ "model"?: "claude-fable-5-2", "effort"?: "high",
  "tokens"?: TokenUsage, "fast"?: true }`: the model and level that answered it, as the
  transcript names them, and the tokens its replies used, added up as the turn goes (the
  prompt is sent again as they grow; a subagent's own tokens aren't in it). `fast` is a
  Claude turn on fast mode. **TokenUsage** is the `stats` one: `{ "inputTokens",
  "cachedInputTokens", "cacheCreationInputTokens", "cacheCreation1hInputTokens",
  "cacheReadInputTokens", "outputTokens", "reasoningTokens", "totalTokens" }`. Left out
  until a reply says them, and by a Mac that predates it. While the agent works, the
  working line ends with what the newest turn's entry has written so far, as the
  terminal counts it: "Working · 1m 21s · ↓ 7.1k tokens", from its `outputTokens`, left
  off while that's 0 or missing. `"origin"?: { "via": "phone"|"automation"|"later"|"dictated"|"claude",
  "name"?: "<text>" }` says where a prompt lpm typed in came from: sent from lpm Link, by
  an automation (`name` is its label), by Send later (`name` is `"done"`, `"limit"` or
  `"time"`: when the agent was done, after a usage limit reset, at a time) or dictated in
  the desktop's composer. The Mac remembers it for 30 days and marks the first matching
  prompt the agent writes down within 2 hours; it is left out for a prompt typed in the
  terminal, and by a Mac that predates it. A phone shows it before the prompt's time,
  as the desktop does ("lpm Link", "Automation · nightly", "Sent when done", "Sent after
  the limit reset", "Sent later", "Dictated"). In a subagent's own conversation (asked for
  with `agent`), `"claude"` marks what Claude asked it or sent it while it worked, shown as
  "From Claude"; what a person sent it carries none. `"checkpoint"?: "<id>"` is lpm's copy
  of the files from as the prompt's turn started, which [undoing the turn](#undoing-an-agents-turn)
  names: on a prompt of a turn that changed files in a Git repository, saved before the
  agent first edited or ran anything. Left out when lpm has none, once the turn has been
  undone, and by a Mac that predates it. `"undoneFiles"?: ["<path>"…]` are the files of the
  turn undone one by one or with the whole turn, as its `"edit"` entries name them: each row
  on the turn's list of changed files then says "Undone".
- `"kind": "text"`, `"text"`, `"media"?: [{ "path", "kind": "image"\|"video"\|"audio",
  "version"?: N, "made"?: true, "gone"?: true, "width"?: N, "height"?: N, "duration"?: N, "poster"?,
  "captions"? }…]` — what the agent said, as markdown, and the pictures, videos and sounds it names that are files on
  the Mac, in the order it names them (at most 8): a path on a line of its own or in a
  sentence, absolute, `~/…` or relative to the project. `made` marks what lpm made — an image `lpm generate` saved, a video or a
  sound — which shows large under the words; anything else (a screenshot the agent took)
  shows small after it. `width` and `height` are an image's pixels, `duration` a video's or,
  where its file says, a sound's seconds, `poster` the still explaincast keeps beside its video, and
  `captions` its words as a WebVTT file, which the phone doesn't show yet. `gone` marks a
  sound lpm made that is no longer at its path: show its name and say so. A phone that predates
  `"audio"` skips those. `version` is when the
  file was last written, in epoch ms: keep a picture, or a video's poster, by its path and
  `version` together, since the agent often writes a new one at the same path. Of a path
  named twice in one reply, show the newest `version`. A Mac that predates it leaves it
  out. The phone fetches each file, and the poster, with `fileChunk`. `media` is left out
  when it names none, and by a Mac that predates it.
- `"kind": "tool"`, `"what": "read"\|"search"\|"edit"\|"run"\|"other"\|"think"`, `"verb"`,
  `"past"?`, `"subject"?`, `"code"?: true`, `"path"?`, `"added"?: N`, `"removed"?: N`,
  `"note"?`, `"link"?`, `"state": "running"\|"done"\|"failed"` — one thing the agent did, worded by the Mac
  to read as a line: "Edited" "CheckoutForm.tsx" +42 −18, "Ran" "npm test" · "exit 1".
  `verb` follows the state ("Running", then "Ran"). `code` sets `subject` in the
  monospaced font; `path` is the file to open. A finished `"run"` says in `note` how it
  ended: how its tests went when it printed the summary vitest, jest, cargo test, pytest
  or mocha end with — "23 passed", "2 failed, 21 passed", "23 passed, 1 skipped": failed
  first, none of what counted 0, cargo's test binaries added up, ignored, pending and
  todo as skipped, a pytest error as failed — else "exit N · <the last line it printed>"
  ("exit 1 · no such file", plain "exit N" when it printed nothing) for one that failed
  with a known exit code. Any other failed call's note is the last line of its error. A
  failed step stays one line until it's opened: its mark is a red cross and its note says
  why, as grey as any other note, with no red behind it. A call has "denied",
  "stopped" or "in the background" instead when that is what happened, and "denied · <what
  you said>" when it was refused with a note. A call still `running` in a
  conversation whose agent isn't working was never finished: draw it as stopped, worded
  with `past` — what `verb` becomes once the call is over ("Ran"), sent only while it
  runs — and "stopped" after its note: "Ran" "npm test" · "stopped". A Mac that
  predates `past` leaves it out: keep `verb`. Each line's mark says how it went by its
  shape as well as its colour, and to a screen reader by name: a spinner while it runs
  ("Running"), a green check ("Done"), a red cross ("Failed"), a grey dash ("Stopped").
  A command that took at least
  10 seconds ends its line with how long, "1m 12s": from `"took": N`, in seconds, on a
  `"run"` that is over: left out for a quicker one, one that was denied, stopped or sent to
  the background, and any other call. A `"run"` still `running` counts from `"began": N`,
  epoch ms, in place of its `at` when it has one: Claude Code writes down when it starts a
  command, so one that waited for a yes, or for the calls before it, counts from zero then.
  A Mac that predates them leaves both out.
  The agent's own question (`verb` "Asking") still `running` in the turn the agent is on
  gets no line: its card and the Working line say it. The line comes with the answer.
  A to-do update (Claude Code's TodoWrite, TaskCreate, TaskUpdate) carries
  `"todos": [{ "text": "…", "state": "pending"|"active"|"done" }…]`, the whole list
  as that call left it. A subagent's call (Claude Code's Agent and Task, Codex's
  started agents) carries `"agent": { "kind"?: "Explore", "took"?: N, "steps"?: N,
  "report"?: "…" }`: what kind of agent it is, and once it's back how many seconds it
  took, how many steps it took, and the start of its report as markdown (about 600
  characters). A Mac that predates them leaves both out. While a Claude Code subagent
  works, its `agent` carries `steps`, how many it has taken so far, and `"now": "…"`,
  the newest of them worded as a step's line ("Searching retry", "Read webhooks.mdx"),
  read from the transcript Claude writes for it (<session>/subagents/) and sent again
  as they change; `now` goes once it's back. The card then shows how long it has been
  at it, from its `at`, its steps and `now` in the monospaced font. A Mac that
  predates them, a Claude that writes no such transcript and other agents leave them
  out: the card says "Running". `"tokens": N` is how big its context is, what its
  newest turn read and wrote (Claude Code's own count): read from that transcript while
  it works, and from Claude Code's totals once it's back; a Mac that predates it and
  other agents leave it out. `"ended": true` says its own transcript is over
  before the session heard back from it, so it no longer counts as at work; with it,
  `"quiet": true` when it's over only because it went quiet for half an hour in the
  background; both go if it writes again. That one was cut off, as was one still
  `running` in a conversation that isn't live: its card, its line and its chat say
  "Stopped · N steps", and the tally "1 stopped". Its chat says "its
  report went to …" only once its call is `done` and no longer notes `"in the background"`.
  A workflow Claude Code runs (its Workflow tool) is one such call too, of kind
  `"workflow"`: named after the workflow, it comes back at once with `note`
  `"in the background"` and is out until the session hears it ended. While it runs its
  `now` says how many of its agents work and are back and the newest at work ("2
  working, 1 back · map-routes"), read from the run's journal
  (<session>/subagents/workflows/<run>/); it has no `steps` or `tokens`. Its card says
  "Workflow" in place of "… agent", and it has no chat of its own: its card offers no
  Open its chat and its line on the agents' card opens nothing. While any
  subagent of the newest turns is out, the phone pins a card of them over the composer:
  main's line on top ("● main · Waiting on 2 agents", or Claude's own step while it
  works; filled while main's chat shows) with, at its end, "2 working, 1 back" where
  there's room, the time since the first agent was sent and an arrow that folds the card
  to one line (whose chat shows, the tally and a mark per agent). Then a line per agent:
  its mark, what it was asked, its time; where there's room also its kind when it
  differs from the one most of them share, its `now` or "Back · N steps" / "Stopped · N
  steps" / "Failed · note", and its tokens ("176k"). An agent's line opens its own conversation (`agent`
  above); main's, or the open agent's again, goes back to main, and the Working line
  says "Waiting on N agents".
  A Claude Code `"run"` still `running` carries `"tail": ["…"]`, up to the last three
  lines with something on them that the command has printed so far (escapes taken out,
  a line a progress bar redraws as it was last drawn, each at most 240 characters),
  read from the file Claude writes the output to while the command runs: the entry is
  sent again as they change, and loses `tail` once the command is over. While the
  agent works, the line shows how long the command has run, from its `at`, and under
  it those lines and Open in Terminal. A Mac that predates `tail`, a Windows Mac and
  other agents leave it out: the line and its time still show.
  A Claude Code `"run"` still `running` whose `subject` is what the agent said it's for
  (not the command itself) carries `"command"`: the command on one line, without the
  `cd` it opens with, gone once it's over. Draw it under the line as `⎿ $ <command>`,
  truncated, with Open in Terminal at its end and the `tail` lines under it, the way
  the terminal shows a running command. A Mac that predates it leaves it out: Open in
  Terminal goes under the `tail` lines, as before.
  A `"think"` is what the agent thought before it acted, its `verb` saying for how long
  ("Thought for 31s", or "Thought"): Claude Code's thinking, timed from the record
  before it, and Codex's reasoning, timed from its start to its end. It carries
  `"thinking": "…"`, markdown, when the transcript kept the words (Codex keeps a
  summary). Thoughts back to back are one entry, sent again as it grows, and one that
  kept no words and took under 5 seconds isn't sent. A Mac that predates it sends none.
  A Claude Code or Codex call that makes or changes one of Claude's artifacts (an MCP
  server named for artifacts: its `create_from_type`, `publish_files`, `publish_version`
  and `edit_version`) reads "Creating artifact", then "Created artifact", or "Updating
  artifact", then "Updated artifact" when it names an artifact's `slug`. Its `subject` is
  the artifact's title once the Mac has read it, and once it's done it carries
  `"link": "https://…"`, the artifact's page. A refused one reads "Tried to create
  artifact" or "Tried to update artifact", with no `link`. A step with a `link` ends
  with an Open pill after its chevron, a control of its own, that opens the page in the
  browser (Safari, a Custom Tab), and its menu adds Copy Link. A Mac that predates it
  words the call as any other ("Used" "publish_files" · "claude-artifacts").
  A plan Claude Code put up for approval (its ExitPlanMode, "Proposing a plan", then
  "Proposed a plan") carries `"plan": "…"`, the plan as the markdown the agent wrote (at
  most 20,000 characters). It draws as a card of its own rather than a step's line,
  kept out of a finished turn's fold under its prompt: "Proposed plan", where it stands
  ("Waiting for your approval" while `running` and the agent is at work, "Approved"
  once `done`, otherwise "Not approved"), the plan's first lines with Show All past
  six, Copy Plan, and Open Plan, which shows it whole full screen. Once it stops
  waiting it folds to a line, "Plan", its title (its first words), "N steps" when its
  steps are one numbered list, and where it stands, that opens to the whole plan with
  Copy Plan and Open Plan. A Mac that predates it leaves `plan` out: the step stays a
  line.
- `"kind": "notice"`, `"text"`, `"notice": "error"|"interrupted"|"compacted"|"warning"|"background"`,
  `"resumed"?: true`, `"turn"?: TurnStats` — what happened to the conversation itself ("Interrupted", "Conversation compacted", an API
  error, or a `warning` the CLI gave in place of an answer, such as "Unknown command:
  /x" after a slash command it doesn't have). A `background` notice says work the agent
  sent to the background ended while it waited ("Background command "Run the tests"
  completed (exit code 0)"): the agent takes it up on its own, so the notice starts a
  turn as a prompt does — the turn before it keeps its reply, and the work after it
  folds under it, with the turn's `turn` as on a prompt (left out by a Mac that predates
  it) — and draws as a plain centred line. A Mac that predates `notice` leaves it
  out: read "Interrupted" and "Conversation compacted" by their words. A warning, or a
  kind the phone doesn't know, draws as a plain centred line. A failed request draws as a card, a stop as
  "You stopped Claude after 1m 4s" (from its prompt's `at`); under the last entry, with
  the agent idle, they offer Try Again or Continue, which send `continue`. A failed
  request whose text reads as a usage limit ("You've hit your weekly limit · resets 5am"),
  on a tab that can move (`tabAccount`, `canSwitchAccount`, an account beyond the main
  login), puts "Continue on <account>" in place of Try Again (kept when no account has
  room), then "Other Account" with the tab menu's accounts, and stands in for the limit
  bar: the account is the `limitStop`'s `offer`, else the signed-in one other than
  `claudeAccount` with the lowest worst live `limits` window under 100%, one with no
  reading after those. A pick sends `switchTerminalAccount` alone; the Mac says
  "Continue where you left off." itself. `resumed` on an `error` says Claude waited the
  plan's limit out and went on by itself: it draws as the `held` limit's card, with "Claude
  went on by itself once the limit reset" and no buttons. A turn that ends on an
  `interrupted` notice says how long it took only there, not again in its footer.
- `"kind": "teammate"`, `"messages": [TeammateMessage…]`, `"turn"?: TurnStats` — what other
  Claude Code sessions on the agent's team sent it, delivered together (one or more,
  oldest first). It wakes the agent, so a turn starts here as at a prompt, and `turn`
  is that turn's, as on a prompt. **TeammateMessage** is `{ "from": "ios-port",
  "color"?: "blue", "summary"?: "…", "state": "message"|"finished"|"failed"|"idle",
  "text"?: "…" }`: `from` the sender's name on the team, `color` the one Claude gave it
  (`blue`, `green`, `yellow`, `purple`, `orange`, `cyan`, `pink` or `red`; draw any
  other as blue), `summary` the sender's own line on what it's about. `state` is
  `message` for something it wrote, `finished` when its turn is over and it reports how
  it went, `failed` when it stopped on an error, `idle` when its turn is over with
  nothing to say; read one you don't know as `message`. `text` is markdown: what it
  wrote, its report, or why it stopped. A Mac that predates it sends none, and a phone
  that predates it skips the entry.

The list draws as the desktop's Conversation view does (`src/conversation/rows.ts`):

- Neighbouring calls share one card, a line each with a hairline between. In it, a
  run of two or more neighbouring `"read"` and `"search"` calls folds into one line —
  "Read 3 files", "Searched twice", "Read 2 files, searched once" — that opens to the
  calls; a run still going says "Reading…" or "Searching…" through its last call.
  Two or more `"run"` calls that are over fold the same way, "Ran 6 commands". A failed
  call in a run adds "· 1 failed" to its line (and one put right "· 1 retried", muted),
  muted too when another call of its turn worked after it, and in red when none did: the
  one to look at. A thought and a to-do update don't count as work. The run's mark is a
  red cross only when every call in it failed: else it says how the rest went. A finished
  turn's "Worked" line tells failure the same way, and lists no failed step under it.
- In a finished turn's folded work, two or more `"edit"` calls back to back that
  didn't fail are one line, a green check, "Edited 3 files" (files counted by `path`)
  and their lines +24 −2 added up, that opens to the edits. The turn the agent is on
  shows each edit on its own.
- A `"think"` draws quieter than a call: a muted line with a head mark where the dot
  goes, opening to its words, or not opening when it has none. Between reads and
  searches it joins their run without counting in its line, and it's never one of a
  turn's steps. While it's the newest entry and the agent works, the working line says
  "Thinking".
- In the turn the agent is working on, its newest `"edit"` with a `path` that didn't
  fail shows its diff under its line: the `"diff"` part of its `conversationDetail`
  (or the "Contents" of a new file), its first 6 lines with Show All, and Open Diff for
  the review at that file.
- An opened `"edit"` with a `path` draws its `"diff"` part (or "Contents" of a new file)
  as one card under a header, and leaves out its "File" part and Open File: the file's
  name, its folder in grey, cut at the start when long, +N −M from the line, Open and a
  Copy Path button. In a diff, unchanged lines away from a change fold into
  "⋯ 6 unchanged lines" that opens in place: one stays on each side of a change, and a
  run of fewer than 2 to fold stays as it is. A removed line and the line that took its
  place (the nth removed and the nth added of one block) mark the words that changed:
  what's left after their common start and end, in words, spaces and single marks,
  tinted darker; nothing when they share neither end.
- A call with `agent` is a card of its own: its subject, "Explore agent · 3m 5s ·
  31 steps", and the first lines of its report. Two or more of them back to back (no
  other entry, day divider or "New" line between) are one card: a header, "3 agents ·
  2 running" (", 1 failed", ", 1 stopped" after it; "· all done" when none),
  then a line each with a hairline between: its mark, its subject, "· Explore", then
  "· " and `now` in the monospaced font while it works, else "· 31 steps", a failed
  one's note, and its time on the right. A line opens to its report.
- A call with `todos` never draws as a line. A finished turn shows its last one as
  a checklist where it happened; the turn the agent is working on shows its newest
  under the list, above the working line, until the turn ends.
- A finished turn (one with a prompt after it, or the last once the agent isn't
  working) folds its work behind one line, "Worked 4m 12s", then a part a kind of
  step, each after its icon with a gap between and no dots: "1 agent", "read 3",
  "searched 1", "edited 5", "ran 2", and "N more" for other calls, a kind left out when
  none. It opens to it: everything from after its prompt
  to its last `"text"`, or to its last call when it has none, when that holds a call
  and more than one entry. A subagent counts as an agent, not as what kind of call it
  is; `"edit"` counts files by `path`. The time worked is then left off the turn's end.
- A finished turn's reply ends in a muted line beside its actions, from its prompt's
  `turn` and the reply's `at`: the model's name ("Fable 5.2"), the level ("High"), the
  tokens written ("18k tokens"), what the turn would cost at API prices ("$0.42",
  priced as `stats` prices tokens), and when the reply came ("8:05 PM"); each left out
  when unknown.
- A day divider where the date changes, and a gap ("2 hours later") above a prompt
  sent over an hour after the entry before it on the same day.
- A `"teammate"` entry opens a turn as a prompt does, but it's no one's prompt: it
  draws on the left with the agent's entries, with no Edit or Rewind. One message is a
  card: the sender's name in its `color` after a people icon, a tag for how its turn
  went ("Finished" with a check in green, "Stopped" with a cross in red, "Idle" in
  grey, none for a message), the time and Copy on the right; then `summary` in bold;
  then `text` as markdown, folded to its first 3 lines as plain words when longer than
  280 characters or more than one line, with Show All under it. A failed one is
  outlined in red, its `text` in red and never folded. An `idle` one with no `text` is
  a quiet centered line instead: a dot in its color, "ios-port went idle · 8:05 PM".
  Two or more are one card: "3 teammate messages" and the time, then a line each with
  a hairline between, its dot, its name in its color, a check or cross for
  `finished` or `failed`, and its `summary` (else its `text`) as plain words cut to
  the line; a line opens to the whole `text` and Copy.

**ConversationPart**: `{ "label"?: "Command", "style": "code"\|"diff"\|"markdown", "text": "…" }`.
Text over about 6,000 characters is cut with `…`: an output keeps its end, everything
else its start. A cut part carries `"earlier": N` or `"later": N`, how many characters
aren't there, before what's kept or after it. A line on that side says "28,900 earlier
characters aren't shown" ("… more characters aren't shown" after it) with Load All, which
asks for the entry again with `whole`; the part's Copy takes the whole text either way. A
Mac that predates them leaves both out. A `"diff"` is unified-diff lines without file headers.

### Seen and archived agents

Only when `features` has `"agentArchive"`. A finished agent (`Done` or `Error`) has
three states, the desktop sidebar's and the phone's alike:

- **New** — in `statusEntries`, as before: drawn in its state's color, notifies.
- **Seen** — in `seenEntries`, with `seenAt`: opened on the Mac or marked read. Drawn muted
  (gray name, gray mark, time kept) in its place among the project's agents. It notifies
  nothing and counts for nothing; only the agent list shows it.
- **Archived** — in neither list. The tab stays open and the agent keeps running.

Opening an agent's terminal on the phone sends nothing, so it stays *new* here and on
the Mac for whoever carries on there. While the agent is *new*, its last reply's line
and the terminal's "…" menu offer **Mark as Read**, which sends `clearStatus`; the Mac
turns that into *seen* while its **Keep finished agents until archived** setting is on
(`keepFinishedAgents` in `projects`, on by default; read as off when a Mac too old to
send it leaves it out). While it's off, `clearStatus` removes a finished agent as
before, `markStatusSeen` archives, and the phone offers no Mark as Seen. Once marked,
the line reads "Read" with an Undo, which is `markStatusUnread` and left out where the
Mac didn't keep the agent, until the screen closes or the conversation goes on. The
agent's next report on that tab (a new turn) drops its seen entry, so a tab never holds
both. Closing the tab drops it too. The Mac archives a seen entry by itself once it has
been seen longer than its **Archive seen agents automatically** setting, and archives
every seen entry when the setting is switched off.

The phone lists a project's seen agents with its others, one row per terminal like
the rest (a seen entry on a terminal that also has a `statusEntries` entry is not
listed). When a project has more seen rows than `seenAgentsShown` (from `projects`,
5 on the Mac by default, 3 when it's left out), the most recently seen ones show and the rest fold into one
“N more seen” line that expands in place.

A row that is `Done` or `Error`, new or seen, can be archived (`archiveStatus`, with
every key the row stands for); a `Running` or `Waiting` row can't. A new row can be
marked seen from the list (`markStatusSeen`) and a seen one marked unread
(`markStatusUnread`). The phone holds an archive back for 5 seconds behind an Undo,
hiding the row meanwhile, and sends `archiveStatus` only once that passes.

The phone's **Messages** (More → Messages) lists each finished agent with what it
said, and opens its terminal: the answer comes from `answers` (`limit: 1`, the same ask
that keeps a tab's last answer for while the Mac is away) or a finish's push. Unread
there is *new* here and read is *seen*: its Mark as Read is `markStatusSeen` and its
Mark as Unread `markStatusUnread`, with the row's keys, so the Mac and the project show
the same. A `Waiting` agent isn't listed: its question
shows, and is answered, under its project.

### Session memory

Per-project work-session logs (`~/.lpm/memory/<owner>/<session>.md`), co-written
by the desktop Memory tab and by agent CLIs through the lpm-memory skill. A
duplicate reads and writes its **original's** folder, so `dir` is echoed on the
list reply and the phone derives the owner from its last path segment — never
assume the folder is named after the project. Unavailable for SSH projects
(`"Session memory isn't available for SSH projects."`); fine for peer projects,
which are evaluated on the Mac that owns them. All of them run on a worker.

Unlike the desktop pane, which inlines every session's full text in one call, the
list carries a **truncated preview** (first 1200 characters) and `memorySession`
fetches one document in full — a phone on cellular should not pull every log to
render a list.

| Request | Reply |
|---|---|
| `{ "t": "memory", "project": "<name>" }` | `{ "t": "memory", "project": "<name>", "ok": true, "exists": bool, "dir": "<abs owner dir>", "sessions": [MemorySession…] }` / `{ "ok": false, "error": "…" }` — lists the owner folder, newest first (`updatedAt` DESC, then `name` ASC). `exists:false` with a filled `dir` means the folder simply isn't there yet, which is the empty state, **not** an error. Each session's `content` is the preview, not the document. Async (worker) |
| `{ "t": "memorySession", "project": "<name>", "name": "<slug>" }` | `{ "t": "memorySession", "project": "<name>", "name": "<slug>", "ok": true, "title": "…", "path": "<abs>", "updatedAt": N, "size": N, "content": "<full markdown>" }` / `{ "ok": false, "error": "This session was removed." }` — one document in full, fields flattened onto the reply. A doc over 1 MiB comes back with `content` replaced by a placeholder sentence while `size` still reports the true byte count. Async (worker) |
| `{ "t": "memorySearch", "project": "<name>", "query": "…", "reqId": <any>? }` | `{ "t": "memorySearch", "project": "<name>", "query": "…", "ok": true, "hits": [{ "name": "<slug>", "line": "…" }…] }` / `{ "ok": false, "error": "…" }` — only when `features` has `"memorySearch"`. The sessions the desktop Memory page finds for `query`, in the list's order: every word, whatever its case, is somewhere in the title, the slug or the **whole** text, which the phone only has a preview of. `line` is the line that has the words the title doesn't, up to 200 characters (`""` when the title has them all); show it under the row unless the row's title and goal already say it. An older Mac has only the previews to search. Async (worker) |
| `{ "t": "memorySave", "project": "<name>", "name": "<slug>", "content": "…", "baseline": "…"?, "reqId": <any>? }` | `{ "t": "memorySave", "project": "<name>", "name": "<slug>", "ok": true }` / `{ "ok": false, "error": "…" }` — compare-and-swap: with `baseline` the write lands only if the file still reads exactly like that, otherwise it fails with the bare literal `"modified"` (**not** a sentence — the phone reads the session again, keeps the edit over it and says who saved it). Omit `baseline` to overwrite unconditionally, which is what the create path does. A missing file matches only an **empty** baseline. Slugs must match `^[a-z0-9][a-z0-9-]{0,63}$` — the slug becomes a filename. Async (worker) |
| `{ "t": "memoryDelete", "project": "<name>", "name": "<slug>" }` | `{ "t": "memoryDelete", "project": "<name>", "name": "<slug>", "ok": true }` / `{ "ok": false, "error": "…" }` — takes no baseline (the user is discarding the whole session) and an already-missing file is success. Async (worker) |

### Action popups

Only when `features` has `"actionPopup"`. An action whose `ActionInfo` carries `popup` has a card the desktop shows when the pointer rests on its button, and the phone opens on a long press. The Mac builds the page and runs its `data` command; the phone only renders what comes back.

| Request | Reply |
|---|---|
| `{ "t": "actionPopup", "project": "<name>", "action": "<action id>", "fresh": bool? }` | `{ "t": "actionPopup", "project": "<name>", "action": "<action id>", "ok": true, "popup": PopupContent }` / `{ "ok": false, "error": "…" }` when the project or action doesn't exist. Without `fresh`, the last result comes back at once when there is one, with `stale: true` once it's older than the config's `cache` (30 s by default): show it, then ask again with `fresh: true`, which runs the commands (two asks at once share one run). Async (worker): a command may take up to 15 seconds |

`PopupContent`: `{ refresh, html?, files?, data, text?, dataError?, error?, failed?, updatedAt, stale?, refreshError? }`.

- The card's look comes from `ActionInfo.popup`: `title` is the config's `title`, empty when unset, so head the card with the action's label then, and `height` is the page's height in points.
- `html` is the whole page. Absent when the page couldn't be made; `error` then says why (a missing file, a command that failed or took longer than 15 seconds, a page over 1.5 MB, a format this Mac can't show). Show `error` in its place.
- `failed` is there with `error` when the page's own command or file is why: `{ source, command, ended, said }`, `source` being the command's line (`command: true`) or the file's path, `ended` how the command ended ("exited with 1", empty for a file) and `said` its stderr or what's wrong with the file. A mini app shows it in place of `error`, as the desktop's tab does: "<title> couldn't load", the source and what it said to select and copy, the project's Fix with … rows (a new tab whose agent is told both), Try again (asks with `fresh: true`) and Copy error. A popup keeps `error`. A Mac that predates it leaves it out.
- `files` is there when the page was read from a file on the Mac (not one a command printed or the config holds, and never an SSH project's): the token the page's folder is lent under, so its own files (scripts, styles, pictures, sounds) load from beside it as they do on the desktop. Fetch one with [`fileChunk`](#requests-phone--desktop-and-their-replies) and `page` set to it. Use the latest reply's: a refresh that keeps the page may bring a new one. A Mac that predates it leaves it out.
- `data` is the JSON the `data` command printed, or `null`. `text` is that output as printed when it isn't JSON. `dataError` says why the command failed; the page still loads and reads it as `lpm.error`.
- `refresh` is seconds between refreshes while the card is open, `0` for only when it opens. Each refresh asks again without `fresh` (so it follows `cache`, asking with `fresh: true` when the answer is `stale`) and, when `updatedAt` moved, hands the new `data`/`text`/`dataError` to the page through `window.__lpmPush({ data, text, error })`, without reloading it. The sheet's Refresh button asks with `fresh: true`.
- `updatedAt` is when the page and data were made, in Unix milliseconds; show it as "just now" / "3m ago" beside the title. `refreshError` says why the last run failed while the last good result is shown: show it in place of the `dataError` line as "Couldn't refresh: …".

Rendering: load `html` under a base URL the app answers itself — iOS `lpm-page://page/` (a `WKURLSchemeHandler`; always, as WebKit tells a page with no base nothing about its own errors), Android `https://lpm-page.localhost/` (`shouldInterceptRequest`; only when it has `files`, with no base URL otherwise). A relative URL in the page (`stories/one.mp3`) then resolves under it, and the app fetches the file whole with `fileChunk` and `page`, the path being the URL's path without its leading `/`, percent-decoded. It answers `200` with the type its extension names (`text/*` and JavaScript as UTF-8) and `Cache-Control: no-store`, or `404` when the Mac can't send it, so the page's `fetch` reads `ok` and `status` as on the desktop. Media plays without a tap of its own, as on the desktop, so a sound the page loads after a tap starts when it arrives. A tapped link into the page's own files is dropped, as any link that isn't `http`/`https` is. Before the page's scripts run, inject `mobile/shared/web/popup/bootstrap.js` with `__LPM_POPUP_PAYLOAD__` replaced by `{ data, text, error: dataError, theme: { mode: "dark"|"light", colors: { bg, surface, text, muted, border, accent, green, red, amber } }, project, action, view }` as JSON, where `view` is `"popup"` for a card (the default when absent) and `"tab"` for an [action's mini app](#action-mini-apps). It defines `window.lpm` (`data`, `text`, `error`, `theme`, `project`, `action`, `view`, `onData(fn)`, `open(url)`, `run(action, inputs)`, `refresh()`), `window.__lpmPush`, `window.__lpmReply`, and `--lpm-<color>` CSS variables. `lpm.open(url)` calls `window.open(url, "_blank")` for an `http`/`https` address: open it in the browser, as a link. Keep the page on its first load (open `http`/`https` links in the browser instead), and let a script error stay inside it.

The page's one bridge to the app is what it asks for. `bootstrap.js` posts it to a script message handler named `lpm` (iOS: `webkit.messageHandlers.lpm.postMessage(message)`) or, on Android, to a web message listener named `lpmAndroid` (`lpmAndroid.postMessage(JSON.stringify(message))`). Take messages from the page's main frame only, never a frame inside it:

- `{ lpmRefresh: true }`: ask again with `fresh: true`, as the Refresh button does.
- `{ lpmRun: { id, action, inputs } }`: run the project's action as a tap on its button would, then call `window.__lpmReply({ id, ok, output, error, canceled })` in the page. `action` names it as the desktop finds it: its id (`parent:child` for a nested one), then a nested action's own name, then either in any case, then its label; none matching replies `error: "There's no action \"<name>\" in this project."`. `inputs` are string values by input key: a value for every input, each one the input takes (a required one not blank, a radio one among its options), skips the inputs sheet; otherwise the sheet opens with the given ones filled in. `confirm` still asks. Turning the sheet or the confirmation down replies `canceled: true`. An action with `app` opens that app and replies `ok`. A terminal or command action is sent as `runAction` with `confirmed: true` and replies `ok` at once; from a mini app, the terminal it opens closes the sheet and shows, as the desktop switches to its tab. Any other action runs as `runActionBackground` with its output sheet, as a tap shows it, and replies once `actionBgOutput` says it ended: `ok` is `success`, `output` the run's text without its color codes (the newest 256 KB), `error` its error, and a run that was stopped (`error: "cancelled"`) replies `canceled: true` instead. A page runs one action at a time: a second `lpmRun` before the first replies gets `error: "This page's last run hasn't finished."`. Drop a reply whose page has gone or reloaded.

### Action mini apps

Only when `features` has `"actionApp"`. An action whose `ActionInfo` carries `app` (its `type` is then `"app"`) runs no command: on the desktop a click opens its page in a tab of its own, and on the phone a tap opens it in a full-height sheet. The page is made like a popup's, by the Mac, and the phone renders it the same way with `view: "tab"` in the payload, so one page can draw a small card and a full view. An action may have both: the tap opens the mini app and a long press still opens the popup.

| Request | Reply |
|---|---|
| `{ "t": "actionApp", "project": "<name>", "action": "<action id>", "fresh": bool? }` | `{ "t": "actionApp", "project": "<name>", "action": "<action id>", "ok": true, "app": PopupContent }` / `{ "ok": false, "error": "…" }` when the project or action doesn't exist, or the action has neither a mini app nor a popup. `fresh`, `stale`, `refresh`, `updatedAt`, `refreshError` and the 15 seconds a command may take all mean what they do for [`actionPopup`](#action-popups), and the mini app keeps a result of its own, apart from the popup's. Async (worker) |

- `ActionInfo.app` is `{ format, title?, problem? }`: head the screen with `title`, else the action's label; show `problem` in place of the page; a `format` the client doesn't know reads as "needs a newer lpm Link". A mini app has no size: it fills the sheet under its bar.
- The bar holds the title, how old the data is, Refresh (asks with `fresh: true`) and Done, as the popup's sheet does.
- Never send `runAction` for an action with `app`: there is no command to run. A Mac without `"actionApp"` never sends `app`.
- Its page runs the project's actions with `lpm.run` as a popup's does (see [Action popups](#action-popups)), presenting the inputs sheet, the confirmation and a background run's output over the mini app.
- A config's `app: true` (or `type: app` with no `app`) shows the popup's page: the Mac resolves that, and `actionApp` answers with the popup's page and data.

- What goes wrong on its page is counted in the bar beside Done, there only once something has: uncaught errors, promises nobody caught, `console.error` and failed requests. A tap lists them, crashes first, each opening to its whole text and stack, over Fix with … rows that start an agent on all of them, or on the one that's open. Clear empties the list, and a page loaded anew starts it over. The app gets them from `mobile/shared/web/popup/page-errors.js`, put in ahead of `bootstrap.js` with its three `__LPM_ERRORS_*__` tokens filled in, which posts `{ "lpmPageErrors": { page, errors, more } }` to a handler named `lpmPageErrors` on iOS and to `lpmAndroid` on Android. None of it reaches the Mac but what an agent is asked to fix.

### Run after

Only when `features` has `"runAfter"`. An action can wait to run once something else happens, as its right-click menu's Run after › offers on the desktop: CI passing on the checked-out branch, an agent at work in one of the project's tabs finishing, or another of its actions running in the background ending. The Mac keeps the list and its main window watches for each event, then runs the action as a click would, with the input values given when it was armed; when the event can't happen any more (a check fails, the run fails or is stopped, the agent's tab closes or it stops on a problem, the checkout moves to another branch, checks still run after 6 hours) it doesn't run, and the desktop says why. One wait per action; a new one takes its place. Waits last as long as lpm runs.

| Request | Reply |
|---|---|
| `{ "t": "runAfterList" }` | `{ "t": "runAfter", "waits": [RunAfterWait] }`. Async (worker) |
| `{ "t": "runAfterOptions", "project": "<name>", "action": "<action id>" }` | `{ "t": "runAfterOptions", "project": "<name>", "action": "<action id>", "ok": true, "options": [RunAfterOption] }` — what the action can wait for right now, CI first, then agents at work, then other actions running. Empty when there's nothing to wait for: say "Nothing is running to wait for". Async (worker): CI is asked of GitHub |
| `{ "t": "runAfterArm", ...RunAfterWait }` | `{ "t": "runAfterArm", "project": "<name>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — arms it: `project`, `action`, `actionLabel`, `inputValues`, and the option's `on`, `target`, `label`, `chip`, `now`. Ask the action's inputs first (its confirmation isn't asked: arming is the decision). Async (worker) |
| `{ "t": "runAfterCancel", "project": "<name>", "action": "<action id>" }` | `{ "t": "runAfterCancel", "project": "<name>", "ok": true }` — ends the wait without running anything. Run Now is this, then `runAction` / `runActionBackground` with the wait's `inputValues`. Async (worker) |
| *(server push)* | `{ "t": "runAfter", "waits": [RunAfterWait] }` — every wait the Mac holds, to every phone, whenever one is armed, changes how it stands (`now`) or ends, wherever it was armed |

`RunAfterOption`: `{ on, target, label, chip, now, disabled?, action? }`. `on` is `"ciPassed"`, `"agentFinished"` or `"actionFinished"`; `target` is the branch, the agent's terminal id, or the background run's `runId`. `label` reads as the menu row ("CI passes on main", "Claude finishes in Fix the login", "deploy finishes"), `chip` as what the action's button wears while it waits ("after CI", "after Claude"), `now` as the row's trailing state ("4 running", "1 failed", "passed", "working", "needs you", "running"). `disabled` (CI that already passed on this commit) shows the row greyed. On an `actionFinished` option `action` names the action that runs: word the row and chip with that action's label (emoji, then the label up to its first " · ") in place of the name.

`RunAfterWait`: a `RunAfterOption` without `disabled`, plus `{ project, action, actionLabel, inputValues, armedAt, state }`: `armedAt` in Unix milliseconds, `state` the Mac's own notes (ignore it). While an action has a wait, its button wears `chip`, a tap opens its menu rather than running it, and the menu starts with "Runs after <label>" over `now`, then Run Now, Wait for Something Else… and Don't Run.

### lpm skills

Prompts the user saved and runs by typing `/name` in a terminal's composer, kept
as Agent Skills so every agent reads them itself. The wire keeps the `lpmCommand`
names, so older apps keep working. Two lists: **global** ones in the Mac's
`~/.agents/skills/`, and the project's own in `.agents/skills/` inside the
project (on the host, for an SSH project), committed with its code. Each is
`<name>/SKILL.md`, with `metadata.lpm-created: "true"`: those roots hold skills
from elsewhere too, which lpm doesn't list and refuses to overwrite. A `folder`
is not a place on disk: the Mac keeps it apart from the skill, in
`~/.lpm/skill-layout/`, so sorting a list never changes a repo. Names are lowercase
letters, numbers and single hyphens, and unique within a list. When both lists
have a name, `/name` runs the **project's**. Only when `features` has
`"lpmCommands"`; every verb runs on a worker and echoes `reqId`.

The lists also carry `folds`, which folders the desktop tree shows closed. Phones
page through folders, so they have no use for it.

Each list also carries `others`: the skills in its places that weren't made in
lpm, each `{ name, description, preview, agents, path }`, sorted by name.
`preview` is the instructions, cut with `…` only past 16,000 characters, `agents` the CLIs that read it
(`claude`, `codex`, `gemini`, `opencode`), `folder` the folder of the list it is
filed in, or null, and `atRoot` true for one kept with the list's skills in no folder
instead of in the Other skills group. Their files can't be edited through these
verbs. A Mac on an older lpm sends no `others`.

When `features` has `"lpmOtherSkills"`, `lpmCommandOtherFolder` files one in a
folder (a new name creates the folder; the Mac keeps the place and its file stays
as it was). With a null folder, `root: true` puts it with the skills in no folder,
and without `root` it goes back to the Other skills group. And `lpmCommandConvert` with `toLpm: true` makes it
an lpm skill, `false` makes an lpm skill an other skill, in its folder either way.
It stays in its list; a skill behind someone's link can't be converted.

Each of those also carries `shared` and `linked`. `linked` is true for one read
through a link to a folder somewhere else, such as a clone: it can't be converted,
so the phone doesn't offer that. `shared` is true for a global one the person
shares with their other computers, and only the global list has them.

When `features` has `"lpmSkillUpdates"`, the global list's other skills can be
shared and updated from their source. `lpmSkillShare` turns sharing on or off; the
Mac keeps the choice in lpm's own list, not in the skill's file, so an update that
replaces the folder keeps it shared, and every computer's copy stays when sharing
stops. `lpmSkillUpdates` says where each one came from: `kind` `"skills"` for one
`npx skills add` installed, with `label` the repository (`owner/repo`), or `"git"`
for one linked in from a clone, with `label` the clone's folder (`~/code/skills`).
`updateAvailable` says its source has a newer version, and `problem` why the source
couldn't be asked. The Mac asks the sources at most once an hour, unless `force`; a
reply without a check yet has `checkedAt: null`. A skill without a source isn't
listed. `lpmSkillUpdate` gets the newest version of the named ones with the source's
own tool (`npx skills update`, or `git pull --ff-only` in the clone), which can take
a few minutes, and says which were `updated` and which `failed` with the sentence to
show; a failed one is left as it was. Send the names whose `updateAvailable` is true
for Update all. The new files reach the person's other computers by config sync.

A folder's name in `folders`, in a command's or other skill's `folder` and in every
verb is its whole path: `Work/Reviews` sits inside `Work`. `folders` names every
level, each folder right before the ones inside it. The phone shows a level at a
time: the top-level folders on the Skills screen, and a folder's page lists the
folders directly inside it, with its own name (the part after the last `/`) as the
title, and a row's count takes in the folders inside it. When `features` has
`"lpmNestedFolders"` a phone offers New folder on a folder's page; a Mac without it
refuses a `/` in a name, and an older phone shows each level as a folder of its own.

The phone shows them in its `/` menu (they arrive in the `slash` reply) and on a
Skills screen per project with the same two lists and folders. The menu orders
its rows like the desktop's, whoever made them. A lone `/` leads with up to five
rows with `recentRuns`, most first, then the latest `lastRunAt`, then the name,
under a Most used heading; every other row follows A–Z under `All <count>`, and
with nothing run there are no headings. A typed fragment keeps the rows it
matches, best first: the whole name, the start of it, the start of a word in it,
the start of the folder, inside the name, inside the description; equal matches
go by `recentRuns`, then the name. Each row is tagged with its folder's last
level, else `This project` (`scope: "project"` or `source: "project"`) or `Global`
(`scope: "global"` or `source: "user"`); `source: "builtin"` has no tag. When
`features` has `"lpmCommandUsed"`, a sent message that opens with a row that isn't
an lpm skill is counted with `lpmCommandUsed`; `lpmCommandExpand` counts a skill.
Picking one in the menu works like the
desktop: it goes in as `/name `, like the agent's own commands, to send or add
arguments to; mid-message, the `text` of `lpmCommandExpand` with the terminal's
`cli` takes the fragment's place. Sending `/name args` (the whole message) runs
it. To run one, send `lpmCommandExpand` with the terminal's `cli`
and submit the `text` it returns as the message, exactly like a typed prompt;
with `missing` not empty, put `text` in the input instead so the user fills the
`{{…}}` left in it. With `cli`, an agent that starts skills itself gets its own
call in `text` (`/name args` for Claude Code, `$name args` for Codex), so it runs
as a skill; a prompt with `{{branch}}`, `{{project}}` or `{{dir}}`, a name both
lists hold, or a skill that agent can't reach comes back as the prompt. Without
`cli` it is always the prompt, which is what an older phone gets.

| Request | Reply |
|---|---|
| `{ "t": "lpmCommands", "project": "<name>", "reqId": <any>? }` | `{ "t": "lpmCommands", "project": "<name>", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` — both lists. `project: ""` (or a terminal outside a project) gets `lists.project: null` |
| `{ "t": "lpmCommandSave", "project": "<name>", "command": { "scope": "global"\|"project", "folder": "<folder>"\|null, "name": "…", "description": "…", "body": "…", "keepOutOfGit": true\|false?, "agentsCanUse": true\|false? }, "previous": { "scope", "folder", "name" }\|null }` | `{ "t": "lpmCommandSave", "project": "<name>", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "<sentence to show>" }` — creates the command, or with `previous` edits it: a new name, folder or list renames or moves its file. A folder that doesn't exist is created. `keepOutOfGit` is for a project's list in a repo (`inRepo`): `true` keeps the skill out of Git, staging the removal of a committed one for the user to commit, and `false` lets Git see it again; left out, the skill stays as it is. `agentsCanUse` (only when `features` has `"lpmSkillAgentUse"`) says whether agents may start the skill on their own, when a task fits its description, or only a typed `/name` does; left out, the skill stays as it is, and a new one is off. Refused: a name not matching `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`, an empty body, a prompt too long to save, a name the list already has |
| `{ "t": "lpmCommandDelete", "project": "<name>", "target": { "scope", "folder", "name" } }` | `{ "t": "lpmCommandDelete", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` — deletes the file; a file already gone is success |
| `{ "t": "lpmCommandUsed", "project": "<name>", "name": "<command>" }` | No reply. Counts a sent `/` command that isn't an lpm skill, for the menu's `recentRuns`; a `lpmCommandsChanged` push follows. Sent only when `features` has `"lpmCommandUsed"` |
| `{ "t": "lpmCommandFolder", "project": "<name>", "op": "create"\|"rename"\|"delete", "scope": "global"\|"project", "name": "<folder>", "newName": "<folder>"? }` | `{ "t": "lpmCommandFolder", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` — a folder is the path to it, `Parent/Child` for one inside another (see below), each level trimmed and not starting with a dot or holding any of `\:*?"<>\|`. Creating one creates the folders it sits inside. `rename` takes the whole new path, so it also moves a folder, and what's inside goes with it; a folder can't move into itself or onto one that exists. `delete` keeps what the folder holds: its commands and folders move up a level (to No folder from the top level), a folder landing on one of the same name joining it |
| `{ "t": "lpmCommandOtherFolder", "project": "<name>", "scope": "global"\|"project", "name": "<skill>", "folder": "<folder>"\|null, "root"?: true }` | `{ "t": "lpmCommandOtherFolder", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "lpmCommandConvert", "project": "<name>", "scope": "global"\|"project", "name": "<skill>", "toLpm": true\|false }` | `{ "t": "lpmCommandConvert", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "lpmSkillShare", "project": "<name>", "name": "<skill>", "shared": true\|false }` | `{ "t": "lpmSkillShare", "ok": true, "lists": LpmCommandLists }` / `{ "ok": false, "error": "…" }` — global list only. Sent only when `features` has `"lpmSkillUpdates"` |
| `{ "t": "lpmSkillUpdates", "project": "<name>", "force": true\|false? }` | `{ "t": "lpmSkillUpdates", "ok": true, "updates": { "sources": [{ "name": "<skill>", "kind": "skills"\|"git", "label": "<owner/repo or folder>", "updateAvailable": true\|false, "problem": "<sentence>"? }], "checkedAt": <unix ms>\|null } }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "lpmSkillChanges", "project": "<name>", "name": "<skill>" }` | `{ "t": "lpmSkillChanges", "ok": true, "changes": { "diff": "<unified diff>"\|null, "others": ["<file>"…], "url": "<https address>"\|null, "problem": "<sentence>"\|null } }` / `{ "ok": false, "error": "…" }` — what `lpmSkillUpdate` would change, read from the skill's source with nothing updated: the lines of SKILL.md (`""` when they stay the same, `null` when the source couldn't be read), the names of the skill's other files that differ, its page at the source, and why the source couldn't be read, or read again. Sent only when `features` has `"lpmSkillChanges"`, for a skill whose `updateAvailable` is true. It can take a while |
| `{ "t": "lpmSkillUpdate", "project": "<name>", "names": ["<skill>", …] }` | `{ "t": "lpmSkillUpdate", "ok": true, "updated": ["<skill>"…], "failed": [{ "name": "<skill>", "error": "<sentence to show>" }…], "updates": { … as lpmSkillUpdates } }` / `{ "ok": false, "error": "…" }` — a `lpmCommandsChanged` push follows |
| `{ "t": "lpmCommandExpand", "project": "<name>", "name": "<command>", "args": "<the words after it>", "cli": "<the terminal's agent>"? }` | `{ "t": "lpmCommandExpand", "ok": true, "text": "<what to send>", "missing": ["<variable>"…] }` / `{ "ok": false, "error": "…" }` — the prompt with `{{branch}}`, `{{project}}` and `{{dir}}` (the folder holding the command's file, on the computer its agent runs on; `missing` for a global command in an SSH project) filled in by the Mac, each other `{{name}}` taking a word of `args` in order (the last taking the rest), `$ARGUMENTS` taking all of them, and `args` appended on a new paragraph when the prompt has nowhere to put them. `missing` names the variables still left as `{{name}}` in `text`. It counts as a run of the skill (`runs`, `lastRunAt`) |

A change from the desktop, another phone or a paired Mac pushes
`lpmCommandsChanged`; refetch `lpmCommands` (and the `slash` list next time
the menu opens). So does a run, from anywhere, since it changes the skill's
`runs`: `""` for a global skill.

### MCP servers

The MCP servers Claude Code and Codex start, read from and written to the agents'
own files on the Mac, the same as the desktop's Skills tab → MCP servers. Only
when `features` has `"mcpServers"`; every verb runs on a worker and echoes `reqId`.
A server is a **row** keyed `"<group>:<name>"`: `group` `"project"` (the project's
`.mcp.json` and `.codex/config.toml`, or "just for me" in Claude Code's own file
for that folder) or `"global"` (every project: `~/.claude.json` in every Claude
Code account, `~/.codex/config.toml`). A row merges the agents that define that
name there; `sources` says which files. SSH projects aren't supported yet: the
list comes back with `unsupported` set and no rows.

A value written in a file (an env value or header) **never** leaves the Mac. The
list carries only the names (`envKeys`, `headerKeys`); the form sends a written one
as `value: null, hidden: true`, and a save sends it back as `value: null` with
`was` naming its key in the file, which means "keep it". `fromShell` is a value the
agent reads from its own environment (`${NAME}` in the file).

Switching: Claude Code switches a server **per project** (in this project only);
Codex only **everywhere** (its `enabled`). A row's `on`/`switchable`/`everywhere`
describe its switch: `everywhere: true` means the switch changes every project.
In a row whose switch is per project and that also runs in Codex everywhere
(`agents[].everywhere`), Codex is switched from the row's menu with `agent:
"codex"`. With no project open, Claude Code servers can't be switched.

```
McpServerList = { hasProject: bool, unsupported: "<sentence>"|null,
  servers: [McpServerRow], errors: ["<sentence>"…],
  claudeTrusted: bool, codexTrusted: bool }
McpServerRow = { key, name, group: "project"|"global",
  transport: "stdio"|"http"|"sse"|null, detail: "<command line or URL>",
  envKeys: [..], headerKeys: [..], on, switchable, everywhere,
  agents: [{ agent: "claude"|"codex", on, everywhere, scope: "user"|"local"|"project" }],
  sources: [{ id: "<agent>:<scope>:<account>", agent, scope, account, path, on, fingerprint }],
  problem: { kind, text, turnedDown?, program? }|null, editable }
McpServerForm = { key, name, group, private, transport, command, args: [..], url,
  env: [McpFormEntry], headers: [McpFormEntry], agents: ["claude"|"codex"…],
  base: { "<source id>": "<fingerprint>" }, json: "<{ mcpServers: … }, values as ${NAME}>" }
McpFormEntry = { key, value: "<text>"|null, fromShell: "<VAR>"|null, hidden: bool }
McpServerInput = { name, previous: "<row key>"|null, group, private, transport,
  command, args, url, env: [McpEntryInput], headers: [McpEntryInput],
  agents: [..], base: { … as the form's } }
McpEntryInput = { key, value: "<text>"|null, fromShell: "<VAR>"|null, was: "<key>"|null }
```

`problem.kind` is one of `unreadable` (lpm can't edit it; `editable: false`),
`missing` (the program it runs, in `program`, isn't on the Mac: label the row
"<program> not found", without its folder, and show `text` at the top of the form),
`twice`, `approval` (Claude Code hasn't allowed this project server yet, or was told no when
`turnedDown` is `true`: switching it on allows it), `trust` (Codex reads the project's file only once the folder is
trusted in Codex; both are said at the top of the form, `approval` with an Allow button that
sends `mcpServerEnabled` and leaves the form as it is), `differs` (`text` names the Claude Code accounts and Codex
that have it another way; a save writes over each, so say so in the form),
`accounts` (only some Claude Code accounts have it; a save with nothing changed
adds it to the rest, so Save is on), `shadowed`, `secret`; show `text`.
`detail` is the command line for `stdio`, else the URL. Codex can't take `sse`, a
"just for me" server, or a shell variable under another name than its key; the
Mac refuses those with a sentence.

An agent reads its servers as it starts. After a switch, a save or a removal, the phone looks
for the agents it reaches among the `terminals` of the project (or of every project, for a
global server or a switch with `everywhere`), and offers to restart them:
`restartTerminal` with `running` for each.

| Request | Reply |
|---|---|
| `{ "t": "mcpServers", "project": "<name>"\|"", "reqId": <any>? }` | `{ "t": "mcpServers", "project", "ok": true, "servers": McpServerList }` / `{ "ok": false, "error": "…" }` — `project: ""` lists the global ones only (`hasProject: false`) |
| `{ "t": "mcpServer", "project", "key": "<row key>" }` | `{ "t": "mcpServer", "ok": true, "form": McpServerForm }` / `{ "ok": false, "error": "…" }` |
| `{ "t": "mcpServerSave", "project", "server": McpServerInput }` | `{ "t": "mcpServerSave", "ok": true, "servers": McpServerList }` / `{ "ok": false, "error": "<sentence to show>" }` — creates it (`previous: null`) or replaces the row `previous` names, renaming or moving it; dropping an agent removes it from that agent's file. `error: "modified"` means a file changed since the form was read (`base`): refetch the form and say so. A new Claude Code project server is allowed in Claude Code at once |
| `{ "t": "mcpServerRemove", "project", "key", "base": { … }? }` | `{ "t": "mcpServerRemove", "ok": true, "servers": McpServerList }` / `{ "ok": false, "error": "…" }` — from every file in `sources`; with `base` (each source's `fingerprint`), `"modified"` as above |
| `{ "t": "mcpServerEnabled", "project", "key", "on": true\|false, "agent": "codex"\|null? }` | `{ "t": "mcpServerEnabled", "ok": true, "servers": McpServerList }` / `{ "ok": false, "error": "…" }` — the row's switch; `agent` switches only that agent's (Codex: every project) |

A change from the desktop, another phone or a paired Mac pushes
`{ "t": "mcpServersChanged", "project": "<name>"|"" }`; refetch the list on screen
whatever the project, since a global server shows in every project.

### Notes

Per-project encrypted notebook — a SQLCipher database plus an AES-GCM blob store
under `~/.lpm/notes/<project>/`, both keyed by the Mac's Keychain vault key. The
Mac decrypts and serves plaintext over this (pinned, per-device-token) link; the
bytes never leave it in the clear. A copy of a project reads and writes its
original's notebook, so the phone says whose it is, as Memory does. Notes deliberately do
**not** sync between paired Macs — a copied `notes.db` would be undecryptable on the other Mac.

The first call for a project opens the database (a Keychain round-trip, plus
migrations on a legacy file), so every verb runs on a worker. There is **no**
change event for notes: unlike memory, nothing pushes, and a phone refetches.

Message ordering is seq-based and newest-first; page by passing the oldest id you
hold as `beforeId` (`""` for the first page). Chat and message timestamps are unix
**milliseconds** — note this differs from session memory's `updatedAt`, which is
**seconds**.

| Request | Reply |
|---|---|
| `{ "t": "notesChats", "project": "<name>" }` | `{ "t": "notesChats", "project": "<name>", "ok": true, "chats": [NoteChat…] }` / `{ "ok": false, "error": "…" }` — every chat, pinned ones first, then most recently updated first within each group. A project with no chat yet (its notes never opened on the desktop, a new copy) gets the "General" chat the desktop seeds on first open, made by this request, so a share or a note from the phone always has a chat to go to. Async (worker) |
| `{ "t": "notesCreateChat", "project": "<name>", "title": "…" }` | `{ "t": "notesCreateChat", "project": "<name>", "ok": true, "chat": NoteChat }` / `{ "ok": false, "error": "…" }` — a chat titled `New chat`, as the phone sends one made without a name, takes the first words of its first note, so refetch the chats after adding to it. Async (worker) |
| `{ "t": "notesRenameChat", "project": "<name>", "chatId": "<id>", "title": "…" }` | `{ "t": "notesRenameChat", "project": "<name>", "chatId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — Async (worker) |
| `{ "t": "notesPinChat", "project": "<name>", "chatId": "<id>", "pinned": bool }` | `{ "t": "notesPinChat", "project": "<name>", "chatId": "<id>", "pinned": bool, "ok": true }` / `{ "ok": false, "error": "…" }` — the desktop's **Pin to top** / **Unpin** on a chat: a pinned chat stays above the others however recently they were written to. `pinned` is echoed. Pinning leaves `updatedAt` alone. Only when `features` has `"notesPin"`. Async (worker) |
| `{ "t": "notesDeleteChat", "project": "<name>", "chatId": "<id>" }` | `{ "t": "notesDeleteChat", "project": "<name>", "chatId": "<id>", "ok": true }` / `{ "ok": false, "error": "…" }` — deletes the chat, its messages, and any blobs they alone referenced, then sweeps pre-existing orphans. Async (worker) |
| `{ "t": "notesMessages", "project": "<name>", "chatId": "<id>", "limit": N, "beforeId": "<id>"\|"" }` | `{ "t": "notesMessages", "project": "<name>", "chatId": "<id>", "beforeId": "…", "ok": true, "messages": [NoteMessage…] }` / `{ "ok": false, "error": "…" }` — one page, newest first; `limit` defaults to 50. A short page means the history is exhausted. `beforeId` is echoed so a page landing out of order can be dropped. Async (worker) |
| `{ "t": "notesAddMessage", "project": "<name>", "chatId": "<id>", "text": "…", "attachments": [NoteAttachmentInput…], "reqId": <any>? }` | `{ "t": "notesAddMessage", "project": "<name>", "chatId": "<id>", "ok": true, "message": NoteMessage }` / `{ "ok": false, "error": "…" }` — attachment bytes ride inline as base64 and are capped at **8MiB each** on this link (the desktop's own drop limit is 100MB); over that the reply is `"That file is too large to send from your phone. Add it from your Mac instead."` and nothing is written. The cap is set by the frame, not the disk — base64 inflates by 4/3 and the desktop refuses to read a WebSocket frame over 16MiB, and a frame over that drops the whole connection. So the phone keeps each `notesAddMessage` to at most 10 MiB of file bytes in all: a note whose attachments come to more goes as several, one after another, the first carrying the text and the rest only files, each sent once the last is accepted. The composer keeps the text and the attachments until the reply for the part that carried them says `ok`; a failure, a timeout or a dropped link leaves them there with the error ("The connection dropped before your Mac confirmed this note. Check the chat before sending it again." for a drop). Sending to a deleted chat is rejected before any blob is stored. Async (worker) |
| `{ "t": "notesEditMessage", "project": "<name>", "id": "<messageId>", "text": "…" }` | `{ "t": "notesEditMessage", "project": "<name>", "id": "<messageId>", "ok": true }` / `{ "ok": false, "error": "…" }` — stamps `editedAt`. Async (worker) |
| `{ "t": "notesDeleteMessage", "project": "<name>", "id": "<messageId>" }` | `{ "t": "notesDeleteMessage", "project": "<name>", "id": "<messageId>", "ok": true }` / `{ "ok": false, "error": "…" }` — Async (worker) |
| `{ "t": "notesSearch", "project": "<name>", "query": "…", "limit": N }` | `{ "t": "notesSearch", "project": "<name>", "query": "…", "ok": true, "hits": [NoteSearchHit…] }` / `{ "ok": false, "error": "…" }` — the messages with every word of `query` in their text or in the name of an attached file, newest first, `limit` default 50. `query` is echoed so a stale reply from a superseded keystroke can be dropped. Async (worker) |
| `{ "t": "notesMentions", "project": "<name>", "query": "…", "limit": N, "reqId": "…" }` | `{ "t": "notesMentions", "project": "<name>", "query": "…", "reqId": "…", "ok": true, "notes": [{ "id", "chatTitle", "ts", "text" }…] }` / `{ "ok": false, "error": "…" }` — for the composer's "@" list: the newest notes for an empty `query`, else those whose text has every word of it, newest first, each with its whole text. Notes that hold only files are left out, and so are notes past 512 KB in all. A picked note goes in the prompt as `Project note:` over the text in a fence longer than any inside it, which a sent prompt shows as a Note chip. Only when `features` has `"notesMentions"`. Async (worker) |
| `{ "t": "notesSearchOthers", "project": "<name>", "query": "…", "limit": N }` | `{ "t": "notesSearchOthers", "project": "<name>", "query": "…", "ok": true, "hits": [NoteSearchHit…] }` / `{ "ok": false, "error": "…" }` — the same in the notes of the Mac's other projects, each hit with the `project` it is in. Sent beside `notesSearch` and shown under its results as "In other projects"; only when `features` has `"notesSearchOthers"`. Async (worker) |
| `{ "t": "notesAttachment", "project": "<name>", "hash": "<sha256 hex>", "reqId": <any>? }` | `{ "t": "notesAttachment", "project": "<name>", "hash": "<sha256 hex>", "ok": true, "data": "<base64>" }` / `{ "ok": false, "error": "…" }` — one attachment's bytes. Over 8MiB the reply is `"This attachment is too large to open on your phone. Open it on your Mac instead."`; the phone knows each attachment's `size` from its message, so it should not ask in the first place. Async (worker) |

### Sharing from other apps

The phone's share sheet ("Send to lpm") hands a link, text or up to five images
to a project without opening the app, and adds no requests of its own. Each
share opens a short connection of its own to the Mac: `auth` (with the saved
credential and the pinned certificate, as any connection), then one request at a
time, then it hangs up. On iOS that's a share extension, which can't run the
app's client and so speaks just these frames itself; on Android it's an activity
in the app, which dials through the app's client (and built-in Tailscale). For a **new agent tab** it sends each image as an `upload` (`id`
`"share"`, `mime` `image/jpeg`, `name` `shared-N.jpg`, resized to fit 2048
points) and then `newTerminal` with the chosen `agent` and a `prompt` made of
the note, the shared text and links, and the uploaded paths, a paragraph each;
for **Notes** it sends `notesChats` and adds one `notesAddMessage` to the most
recently updated chat, with the images as attachments (more than 10 MiB of
images go as further notes after it, as the Notes composer sends them). Only Macs the phone
reaches itself are offered, never one opened through another Mac, and only
local projects: an SSH project's agents can't read a path on the Mac. When no
address answers, the share waits on the phone and the app sends it the next
time it reaches that Mac, then says so with a local notification. An `ok:
false` reply (for example `newTerminal` while the Mac's main window is closed)
is shown as is. A waiting share the Mac turns down stays on the phone, marked
with why, and its notification has **Retry**, which puts it back in line; it
isn't sent again by itself, and goes after a week.

### Limit reminders

A reminder that a usage limit has reset, set from the desktop's Usage page or a
phone's Usage screen. The Mac keeps the list (`~/.lpm/limit-reminders.json`) and the
clock: when the window's reset has passed (plus 30 seconds), it shows a banner on the
Mac, pushes the `usage` notification to the phones (above), and drops the reminder.
One reminder per limit and window; setting one again replaces it. Only when
`features` has `"limitReminders"`.

| Request | Reply |
|---|---|
| `{ "t": "limitReminders" }` | `{ "t": "limitReminders", "ok": true, "reminders": [LimitReminder…] }` |
| `{ "t": "setLimitReminder", "limit": "claude:<account>"\|"codex"\|"codex:<account>", "window": "fiveHour"\|"weekly", "resetsAt": <unix SECONDS>, "name": "<what the row is called>" }` | the same frame with the new list, or `"ok": false, "error": "…"` and the unchanged list — a window that has already reset, or an unknown window. `limit` is the key of the `limits` map; `resetsAt` is the window's `resetsAt` as the `limits` frame gave it; `name` is the title the banner and notification show. |
| `{ "t": "clearLimitReminder", "limit": "…", "window": "…" }` | the same frame with the new list (clearing one that isn't set is not an error) |

**LimitReminder**: `{ "limit": "claude:work", "window": "fiveHour", "resetsAt": 1793300000, "name": "Work" }`.
The Mac pushes the same `limitReminders` frame to every connected phone whenever the
list changes (see Server-initiated pushes).

### Tell me when it finishes

The phone asks to hear, once, when the command running in a plain terminal ends, or an
action running in the background: how it went when that is known, and how long it took.
Only when `features` has `"tellWhen"`. A `relay` connection's `ready` never has it: that
machine can't push to the phone.

| Request | Reply |
|---|---|
| `{ "t": "tellWhen", "project": "<name>", "terminal": "<termId>", "run": "<run>" }` | `{ "t": "tellWhen", "ok": true, "terminal": "<termId>" }`, then `tellWhens`. `run` is the one `terminalRun` named, so the Mac waits on that command and not the next. With `"over": true, "body": "…"` the command had ended by the time this arrived: nothing waits, and `body` says how it went. `"ok": false, "error": "…"` when the Mac knows nothing of it anymore |
| `{ "t": "tellWhen", "project": "<name>", "runId": "<uuid>", "label": "<the button's label>" }` | The same for a background run (`runActionBackground`), with `runId` in place of `terminal`. `label` is what the news calls it |
| `{ "t": "tellWhenCancel", "terminal": "<termId>" }` or `{ …, "runId": "<uuid>" }` | `{ "t": "tellWhenCancel", "ok": true }`, then `tellWhens` |
| `{ "t": "tellWhenList" }` | `tellWhens`, after any news this phone couldn't be told, as `tellWhenDone` frames. Send it after every `ready` |
| *(server push)* | `{ "t": "terminalRun", "id": "<termId>", "run": { "run", "name", "startedAt"? }\|null }` — what runs in a terminal this phone has open: after each `sub`, and when a command starts or ends there. `name` is the program and what it does ("npm test"), cut before the first flag, or `""` when the shell doesn't say; `startedAt` is in Unix milliseconds, absent when the Mac didn't see it start. Never an agent, and never a terminal on another host (an SSH project's) |
| *(server push)* | `{ "t": "tellWhens", "waits": [{ "project", "name", "terminal" or "runId" }…] }` — everything this phone waits on. Replace the list |
| *(server push)* | `{ "t": "tellWhenDone", "project", "terminal" or "runId", "title", "body", "ts", "tab": bool }` — it's over, while this phone shows the app. Show `title` and `body` as given; `tab` says the terminal is still there to open |

The Mac waits once per phone and command, and only the phone that asked hears. With its
app on screen it gets `tellWhenDone`; otherwise the `tellWhen` push, whatever its `notify`
settings, since it asked for this one (its quiet hours still keep it silent). A phone the
Mac can't push to hears it after its next `ready`, for a week. `body` is worded by the Mac:

- "npm test succeeded after 2m 14s.", "npm test failed after 2m 14s: exit code 1.", and
  "npm test was stopped after 12s." for Ctrl-C, a plain kill or a stopped action.
- "npm test finished after 2m 14s." when nothing said how it went: a shell that doesn't
  report its commands (anything but zsh and bash). Without a time when the Mac didn't see
  it start.
- "npm test was stopped after 12s: its tab was closed." A phone that closes the tab or
  stops the action itself isn't told.
- "npm test ended with its terminal." when the shell went with it.
- "lpm closed before npm test finished." when lpm quits or crashes and the command goes
  with it. One in a terminal that outlives lpm is waited on again once lpm is back, and if
  it ended meanwhile the phone hears then, with "It ended while lpm was closed." added.

The waits are in `~/.lpm/tell-when.json`.

### Images and speech

An agent's `lpm generate` asks lpm for an image or an audio file, and lpm asks the
person first when its Settings say so (Settings › Images & speech: every time,
once per project, or never; always when a key is missing or the day's limit would
be passed). The agent waits up to 5 minutes for an answer from the Mac's card or
any phone. Only when `features` has `"generateApproval"`.

| Request | Reply |
|---|---|
| `{ "t": "generateRequests" }` | `{ "t": "generateRequests", "requests": [GenerateRequest…] }`, oldest first. Inline |
| `{ "t": "answerGenerate", "id": "<request id>", "decision": "deny"\|"once"\|"project"\|"raise", "prompt"?: "…", "key"?: "…" }` | `{ "t": "answerGenerate", "id": "<as sent>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — `project` allows this request and every later one from the same project (only when the request's `projectGrant` is true; otherwise it counts as `once`), and has that project's other waiting requests go on too, with their own prompts. `raise` lets the project spend up to the request's `raise` dollars until midnight, this request included (`once` when `raise` is null). Send several answers one after another, each after the reply to the last, with `project` at the end, or it starts a request whose prompt was changed here with the old one. `prompt` is the prompt as the person edited it; the same text or none keeps the agent's. `key` is the key typed for a request whose `needsKey` names a provider: the Mac saves it in its Keychain before the answer goes back (ignored on `deny`). `error` is `"that request is gone"` once someone else answered it or the agent stopped waiting. Runs off the read loop |

**GenerateRequest**: `{ "id": "<uuid>", "kind": "image"|"speech", "agent": "Claude"|"", "project": "<name>"|"", "prompt": "…", "model": "Nano Banana 2.1", "provider": "Google", "details": ["16:9", "2K"], "cost": "about 3¢", "cents": 3.4, "out": "generated/fox.png", "source": { "path": "/Users/me/web/logo.png", "shown": "logo.png", "replaced": bool }|null, "needsKey": "gemini"|"openai"|null, "keyLabel": "Google Gemini", "projectGrant": bool, "overLimit": bool, "raise": 5|null, "today": "Today: 2 images, 7¢ of your $2 limit" }`.
`agent` is empty when lpm couldn't tell which agent asked, and `project` when the
request didn't come from an lpm terminal. `details` are short facts for chips (the
aspect, the size, `"<Voice> voice"` and the format for speech); `cost`, `out` and
`today` are shown as given. With `needsKey` set the card asks for that key first
("Add a Google Gemini key to make this image"), and its yes is "Save and continue".
`source` is the image a request changes ("Claude wants to change an image"): its
picture comes with `fileChunk` by `path`, and `replaced` says the new image is saved
over it. Past the limit (`overLimit`) the yes is "Just this once", with "Allow up to
$5 today" beside it when `raise` holds the next limit. Older Macs send none of
`cents`, `source` and `raise`.

Requests of the same `agent`, `project` and `projectGrant`, with no `needsKey` and not
`overLimit`, share one sheet, as on the Mac's card: every prompt with its file and its
own Edit, the cost of all (the sum of `cents`), and Deny all, Just these 3 and Allow in
the project. The others wait their turn.

The Mac pushes `{ "t": "generateRequests", "requests": [GenerateRequest…] }` to every
connected phone whenever the list changes: a request arrives, is answered (here,
on the Mac or on another phone) or times out. A phone that's away is pushed, when
its registration says it can show one (`notify.generate: true`, which phones from
before this never send), has `notify.waiting` on, and `notify.projects` lets the
project through at the waiting level:
`{ "serverId", "target": "generate", "project", "title", "body", "ts", "key": "generate:<id>" }`
(`title` like "Claude wants to make an image", `body` like "web: A giraffe flying a
plane"): show `title` and `body` as given; a tap opens the app on that Mac, which
shows the request if it still waits.

### Signing in to websites

An agent that finds a site signed out in its project's agent browser runs
`lpm signin <url> --reason "…"`, and lpm signs it back in. The agent never sees a
password: it hears only whether it's signed in. When the project has a saved login
for the site (kept encrypted on the Mac, never on a phone), lpm types it in itself
where no agent is connected: with no card at all when the login is set to Always, otherwise
once the person allows it. Without one, or when they'd rather, the person signs in
themselves on the Mac where the project's agents browse.

A request moves through stages. While it asks (`stage: "asking"`) the person allows
it (when there's a login lpm can type), signs in themselves, or denies it. Allowing
moves it to `"filling"` while lpm types; when the site then asks for a code lpm
can't make, it moves to `"code"` until someone sends one. When the site has nothing
left to type but waits for the person to approve the sign-in (a prompt it sent their
phone, a security key), it moves to `"approving"` until the site lets them in or
someone cancels. Signing in themselves moves it to `"signingIn"` until they press
Done or Cancel. When lpm couldn't sign in, the request goes back to asking with
`note` saying why and `login.canFill` false; when the site refused the password,
`login.wrongPassword` is true too, and the person can save a new one and have lpm try
again. A code the site refuses keeps it at
`"code"`, with `refusedCodes` counting it and `note` saying so, until the third, after
which lpm couldn't sign in. The agent waits up to 5 minutes for an
answer, a code or an approval and 9 more for Done. Only when `features` has `"signinApproval"`.

| Request | Reply |
|---|---|
| `{ "t": "signinRequests" }` | `{ "t": "signinRequests", "requests": [SignInRequest…] }`, oldest first. Inline |
| `{ "t": "answerSignin", "id": "<request id>", "decision": "deny"\|"never"\|"self"\|"allow"\|"password"\|"code"\|"done"\|"cancel", "always": bool, "code": "<code>", "login": "<login id>", "password": "<password>" }` | `{ "t": "answerSignin", "id": "<as sent>", "ok": true }` / `{ …, "ok": false, "error": "…" }` — `deny`, `never`, `self`, `allow` and `password` answer a request that asks; `code` (with `code`), `self` and `cancel` one at `"code"`; `cancel` one at `"filling"` while `canCancel` is true; `self` and `cancel` one at `"approving"`; `done` and `cancel` one being signed in. Any other value counts as `deny`. `always` (**optional**, with `allow`) sets the login to Always for the project. `never` (only when the request's `canNever`) denies it, and from then on every `lpm signin` for that site in the project and its copies, with no card, until someone lifts it on the Mac's Browser & sign-ins page. `login` (**optional**, with `allow` and `password`) is the `id` of another of the request's `accounts`; without it lpm uses `login`. `allow` needs that login's `canFill`. `password` needs its `wrongPassword` and a `password` that isn't empty: the Mac saves it in place of the old one, leaving the login's rule, code and sharing, and tries again. For a login whose `rule` is `"touchId"` the phone confirms with Face ID or the passcode (Android: a strong biometric or the screen lock) before it sends it. `error` is `"that request is gone"` once someone else ended it or the agent stopped waiting, and `"that answer doesn't fit the request any more"` when someone else moved it on. Runs off the read loop |

**SignInRequest**: `{ "id": "<uuid>", "agent": "Codex"|"", "project": "<name>", "site": "console.acme.dev", "url": "https://console.acme.dev/login", "address": "console.acme.dev/login"|"", "reason": "…"|"", "browser": "lpm"|"my-chrome", "stage": "asking"|"filling"|"code"|"approving"|"signingIn", "login": SignInLogin|null, "accounts": [SignInLogin…], "note": "…"|"", "refusedCodes": <n>, "canCancel": bool, "canNever": bool, "machine": "build-box"|"", "signInThere": bool }`.
`agent` is empty when lpm couldn't tell which agent asked, and `reason` when it gave
none. `site` is the address's host, as the card names it. `address` (**optional**, empty
when absent) is the page the agent means to open, to show instead of `url`: without its
scheme, and with "…" for a value in the query or after the `#` that looks like a secret.
`browser` says where the
site opens: `"lpm"` is the project's agent browser, `"my-chrome"` the person's own
Chrome (the lpm extension). `login` is the saved login lpm would use, or null: the one
it last signed an agent in with there, else the project's own first. `accounts`
(**optional**, empty when absent) lists every login the project may use for the site,
that one included, when it has more than one: its own first, then the ones shared with
it. `canNever` (**optional**, false when absent) says the Mac takes `never`.
`note` is why lpm couldn't sign in by itself, like "lpm couldn't sign in by itself:
the site didn't take the password; it may have changed.", or, at `"code"`, that the site
refused the last one: "console.acme.dev didn’t take that code. Type the newest one to try
again.". `refusedCodes` (**optional**, 0 when absent) is how many it has refused.
`canCancel` (**optional**, false when absent) is true at `"filling"` while `cancel` still
stops lpm typing. It goes false once the agent is about to be signed in, and stays false
for a paired server whose lpm is too old to stop.
`machine` (**optional**, empty when absent) names the paired computer whose agent
asks. A server has no screen and keeps no logins: the Mac keeps them and sends the
server the one login to type in. Nobody can sign in on it themselves, so the phone
offers no `self` for it, and with no saved login only `deny`. A paired Mac that this
Mac drives lists its own agents' requests here too, with `signInThere` (**optional**,
false when absent) true: that Mac keeps the logins and types them in itself, and
answers sent here go on to it. The person can sign in themselves only on that Mac,
so the phone offers no `self` for it either; `done` and `cancel` still end one
being signed in there.

**SignInLogin**: `{ "id": "<login id>", "username": "dev@acme.dev", "rule": "ask"|"touchId"|"always"|"self", "code": "none"|"key"|"ask", "shared": bool, "owner": "docs-site"|"", "lastUsed": <unix seconds>, "canFill": bool, "wrongPassword": bool, "sensitive": bool, "keptOn": "Studio"|"", "via": "accounts.google.com"|"" }`.
`rule` is when lpm may use it: ask each time, ask with Touch ID (Face ID on a
phone), always, or never (`"self"`: the person always signs in themselves). `code`
is the second step: none, an authenticator key lpm keeps, or a code the person
types each time. `shared` is a login another project shared with this one: the card
offers no Always for it, and `always` leaves it as it is, since only the project that
saved it decides when agents get it.
`owner` (**optional**) names the project that shares it, and `lastUsed` (**optional**, 0 when
never) is when lpm last signed an agent in to the site with it.
`canFill` is false when lpm keeps no password for it or its try just failed.
`wrongPassword` (**optional**, false when absent) is true when the site just refused its
password and the project may change it: not for one another project shares.
`sensitive` marks email, banking and accounts like it: the card warns before
Always. `keptOn` (**optional**, empty when absent) names the paired Mac that keeps
the login, when it isn't the Mac the phone talks to: the card's source line names it
in place of the Mac. `via` (**optional**, empty when absent) is the site the login
signs in through when it isn't the site asked for: a Google or GitHub login lpm uses
by pressing the app's "Continue with Google". The source line adds "· via
accounts.google.com" after the Mac. lpm links an app to such a login when the person
signs in to it through that site themselves.

The card, on the Mac and the phone, reads "Codex wants to sign in to
console.acme.dev", then the project, the Mac and the browser, then a box with the reason
over "— Codex, to open <address>" (just "— Codex" when `address` is empty or only the
site, "To open <address>" with no reason, and no box with neither), then `note`. With a login lpm can type it shows the username,
"Saved login · <Mac>" (or "Shared login"), "· via <site>" when `via` is set, and
"+ authenticator code" when `code` is `"key"`, a switch "Always allow for <project>" (not for `"touchId"`, with a
warning when `sensitive` and on) and "lpm types the password itself. Codex only
hears “signed in” or “denied”." Its buttons are Approve (`allow`; "Approve with
Face ID" for `"touchId"`, "Approve with screen lock" on Android), "Sign in on <Mac>" (`self`) and Deny; without one,
"Sign in on <Mac>" and Deny. With more than one of `accounts` the username is a menu of
them, each over "<project>’s login" or "Shared by <owner>" and "· used 1d ago"; the one
picked brings its own rule and code, and hides `note`, which is about the one lpm tried.
With `wrongPassword` a "New password" field takes the switch's place, and "Save and try
again" (`password`) Approve's; it asks for Face ID as Approve does. With `canNever` a menu
beside Deny has "Deny this time" and "Never for <site>" over "Lift it any time in Browser
& sign-ins". While filling it shows "lpm is typing the saved login
in", with Cancel (`cancel`) only when `canCancel`; at `"code"` it reads "Enter the
sign-in code", with `note` over it and an orange border once a code was refused, a code
field that starts empty each time `refusedCodes` goes up, "Send to <Mac>" (`code`) and "Sign in on the Mac instead" (`self`); at
`"approving"` it reads "Approve the sign-in" and "console.acme.dev waits for you to
approve the sign-in: the prompt it sent your phone, or your security key. Codex
waits until then.", with "Sign in on <Mac>" (`self`) and Cancel (`cancel`); while
signing in, Done and Cancel. A request swiped away shows again when it moves to
`"code"` or `"approving"`, or its `refusedCodes` goes up. A code goes to the Mac over the end-to-end connection
and is kept nowhere.

The Mac pushes `{ "t": "signinRequests", "requests": [SignInRequest…] }` to every
connected phone whenever the list changes: a request arrives, moves on, is
answered (here, on the Mac or on another phone) or times out. A phone that's
away is pushed, when its registration says it can show one (`notify.signin: true`,
which phones from before this never send), has `notify.waiting` on, and
`notify.projects` lets the project through at the waiting level:
`{ "serverId", "target": "signin", "project", "title", "body", "ts", "key": "signin:<id>" }`
(`title` like "Sign-in needed · console.acme.dev", `body` like "Codex in storefront:
“Publish the 2.4 release notes”"). When the site asks for a code the key is
`"signin:<id>:code"`, `title` "Sign-in code needed · console.acme.dev" and `body`
"Codex in storefront is signing in: type the code console.acme.dev asks for", or `note`
in place of the last part once it refused one. When
the site waits for the person to approve the sign-in the key is
`"signin:<id>:approve"`, `title` "Approve the sign-in · console.acme.dev" and `body`
"Codex in storefront is signing in: console.acme.dev waits for you to approve it". When
lpm signs an agent in with an Always login it says so with key `"signin:<id>:done"`,
`title` "Signed Codex in to console.acme.dev" and `body` "No prompt · storefront's
login is set to Always". Show `title` and `body` as given; a tap opens the app on
that Mac, which shows the request if it still waits.

"Stop everything", for when something looks wrong: the Mac closes every agent
browser, signs every project's agent browser out of every site, and puts every login
set to Always back on "Ask me each time". The person's own Chrome keeps its
sign-ins, and saved logins stay. Only when `features` has `"signinStop"`.

| Request | Reply |
|---|---|
| `{ "t": "stopSignins" }` | `{ "t": "stopSignins", "ok": true, "changed": <n> }` — `changed` is how many logins went from Always back to Ask. Runs off the read loop |

The phone offers it as "Stop Agent Sign-ins…" in the Mac menu, under Lock or Sleep,
and asks first: "Stop agent sign-ins on <Mac>?" with "Closes every agent browser,
signs every project out of all sites and puts every “Always” login back on “Ask me
each time”. Saved logins stay." and a destructive "Stop and Sign Out Everywhere".
Once the Mac answers it says "Every agent browser on <Mac> is closed and signed out
of every site.", adding "<n> “Always” login(s) went back to “Ask me each time”." when
`changed` isn't 0.

### Sharing a tab with someone

The desktop's **Share tab…**: one tab of this machine opened to another person,
who joins from lpm on their computer or from any browser with the link. They see
the tab at this machine's size, only what it shows from then on, and type only
while the host lets them. Everyone who opens the link asks first, and someone on
this machine, a paired computer or a phone lets them in or denies them; up to 3
can wait at once, each for 2 minutes. Shares live in this machine's memory only:
one ends when it is stopped, its tab closes or lpm quits here. One made from the
phone is the same share the desktop shows on the tab, so either can answer people
or stop it. Only when `features` has `"tabShare"`.

| Request | Reply |
|---|---|
| `{ "t": "tabShares" }` | `{ "t": "tabShares", "shares": [TabShare…] }`. Inline |
| `{ "t": "shareTab", "project": "<project as shown>", "id": "<termId>", "label": "<tab as shown>" }` | `{ "t": "shareTab", "id": "<as sent>", "ok": true, "shares": [TabShare…] }` / `{ …, "ok": false, "error": "…" }` — shares the tab, or answers with the share it already has, its label updated. `project` and `label` are what the invite greets with, as the phone names them (`""` for none). `error` is "This tab isn't running." or "Sharing needs someone at this machine to let guests in." Runs off the read loop |
| `{ "t": "shareEdit", "share": "<share id>", "op": "stop"\|"canType"\|"respond"\|"guestCanType"\|"declineAsk"\|"removeGuest"\|"takeKeyboards", "canType": bool?, "request": "<waiting id>"?, "allow": bool?, "guest": "<guest id>"? }` | `{ "t": "shareEdit", "ok": true, "shares": [TabShare…] }` / `{ …, "ok": false, "error": "…" }` — `stop` ends the share for everyone in it and everyone waiting; `canType` sets what people let in from now on may do (those already in keep theirs); `respond` lets in (`allow: true`) or denies the person waiting with id `request`, letting them type as `canType` says, or as the share's `canType` when absent; `guestCanType` lets one guest type or takes it back, answering their ask; `declineAsk` is "Not now" to a guest's ask to type, and they can't ask again for 20 seconds; `removeGuest` ends one guest's place; `takeKeyboards` stops everyone typing. A change to a share or a person that is already gone answers `ok` with the list as it is. Runs off the read loop |

**TabShare**: `{ "id": "<share id>", "terminalId": "<termId>", "project": "storefront"|"", "label": "claude", "canType": bool, "link": "https://lpm.cx/join#…", "qrLink": "https://lpm.cx/join#…"|null, "browser": bool, "guests": [ShareGuest…], "waiting": [ShareWaiting…] }`.
`link` is what the person is sent: lpm.cx's join page, the invite in its fragment,
which a browser never sends to the site. `browser` is true while the link also
opens in a browser, through the share relay; only then is `qrLink` set, a shorter
link with only what the browser's page reads, for a QR code a phone camera opens.
**ShareGuest**: `{ "id", "name", "joinedAt": <ms>, "connected": bool, "canType": bool, "via": "lpm"|"browser", "asked": bool, "typedAt": <ms, 0 for never> }`.
`asked` is true while they asked to type and nobody answered.
**ShareWaiting**: `{ "id", "name", "code": "🦊 🌵 🎈 🚲"|"", "via": "lpm"|"browser" }`.
`code` is four emoji the person asking sees too.

The Mac pushes `{ "t": "tabShares", "shares": [TabShare…] }` to every connected
phone whenever a share changes (made, someone waiting, let in, typing allowed,
connected or gone, stopped), and `{ "t": "shareTyped", "share": "<share id>",
"guest": "<guest id>", "at": <ms> }` at most every 2 seconds per guest while they
type, which updates that guest's `typedAt`.

The phone offers **Share Tab…** in a tab's menu, after Move To. It opens a sheet
titled "Share <tab>", "<project> · from <Mac>" under it, and makes the share if
the tab has none, putting the link on the clipboard. The sheet shows the link
(Copy Link, Share Link…, and Show QR Code while `browser`), "People you let in can"
Watch or Watch and Type (with "They can run commands on <Mac> from this tab. You
can take it back any time." while typing is on), then the people: each one waiting
with their four emoji, Deny and Let In, and each one let in with how they joined,
Watching, Can type or Away, "Typing now" for 5 seconds after `typedAt`, a "Can
type" switch, Remove, and "Asks to type" with Not Now and Let <name> Type. "Take
Every Keyboard Back" shows while anyone can type, and Stop Sharing ends it. The
sheet stays, its button reading Stopping…, until the Mac no longer lists the share,
and closes by itself then, or when the share ends on the Mac. Not connected, it says
the tab is still shared; the phone sends `stop` at the next `ready`, and again at
every `ready` until the share is gone. With the sheet closed, someone waiting or
asking to type comes up as a card over whatever is open, as the desktop's corner
cards do: swiping it away leaves them waiting in the sheet.

A phone that's away is pushed when someone asks to join or to type, when its
registration says it can show one (`notify.share: true`, which phones from before
this never send) and has `notify.waiting` on:
`{ "serverId", "target": "share", "title", "body", "ts", "key": "share:<waiting id>" }`
(`title` like "Sam wants to join claude", `body` like "From a browser ·
storefront. They see 🦊 🌵 🎈 🚲"), or for asking to type the key
`"share:ask:<guest id>"`, `title` "Ana asks to type in claude" and `body` "From lpm
· storefront. Only Ana gets the keyboard, until you take it back." Show `title`
and `body` as given; a tap opens the app on that Mac, which shows the card if they
still wait.

### Waking a sleeping Mac

When the active Mac stops answering (asleep, or not answering on the home network),
the phone offers Wake. It uses what the Mac said in `ready`'s `wake`, and:

1. sends a wake packet — six `0xFF` bytes then the card's 6-byte hardware address
   sixteen times, UDP to ports 9 and 7 — straight to each card's `ip` (an iPhone may
   not broadcast; Android also sends to `broadcast`);
2. opens a TCP connection to each saved home-network address on the Mac's lpm port,
   which a Bonjour Sleep Proxy (an Apple TV or HomePod) answers by waking the Mac;
3. asks every other saved machine that answers and has `"wake"` in `features` to do
   the same on its own network:

| Request | Reply |
|---|---|
| `{ "t": "wake", "targets": [{ "mac", "ip", "broadcast" }…], "port": <lpm port> }` | `{ "t": "wake", "ok": true }` once the packets are on their way (they're sent off the read loop), or `"ok": false, "error": "Nothing to wake."` when no target parses. The machine broadcasts a wake packet to each `broadcast`, to 255.255.255.255 and to each `ip`, then connects to each `ip` on `port`. |

Then the phone keeps reconnecting for a minute. Nothing here needs the sleeping Mac's
cooperation beyond "Wake for network access" being on, which macOS has on by default.

### Opening lpm again

With **Open lpm from your phone** on (+ above your projects → Phone → More options,
macOS only for now), a small login helper runs whether or not lpm is open: the same
binary as the app, started by the launch agent `cx.lpm.link-helper` (`.dev` for a dev
build) as `<app binary> --link-helper`. It listens on **the Mac's lpm port + 10** (8775
by default), on every interface, only while remote control is on, wraps every
connection in the app's own TLS identity (same pinned certificate) and re-reads the
paired devices from `remote.json` on each one. It is reachable over the home network
and over the Tailscale app; Built-in Tailscale stops with lpm, so it can't reach it.

The Mac names the port on `paired` and every `ready` as `"launcher": <port>` while the helper is
on, and `null` while it's off. Remember it per Mac. When a `bye` with `"quit"` left
the phone without lpm, it offers Open lpm and talks to the helper with the usual
client:

1. the usual `auth` → `{ "t": "ready", "serverId", "serverName", "platform",
   "features": ["launchLpm"] }`, or `{ "t": "error", "error": "unauthorized" }`
   (after a second, then the socket closes). Pairing isn't offered there;
2. `{ "t": "launchLpm" }` → `{ "t": "launchLpm", "ok": true, "already": bool }` once
   lpm answers on its own port (`already`: it was running), or `"ok": false,
   "error": "…"` when it couldn't be opened or didn't start within 90 s. The helper
   answers `ping` with `pong` meanwhile and ignores everything else. Then it hangs up.

The phone then reconnects to lpm as usual. A `ready` whose `features` has
`"launchLpm"` is the helper, never lpm: it carries no `launcher`.

### Push notifications (APNs and FCM)

While the app is backgrounded its socket dies, so agent status changes reach the
phone as pushes instead: APNs for iPhones, Firebase Cloud Messaging (FCM) for
Android phones. The desktop sends them via a relay (the lpm website) that holds
the APNs signing key and the FCM service account; notification content is
end-to-end encrypted, so the relay sees only opaque blobs and device tokens.

| Request | Reply |
|---|---|
| `{ "t": "apnsToken", "token": "<hex APNs device token>", "env": "production"\|"sandbox", "key": "<base64 32-byte push key>", "notify": { "waiting": bool, "done": bool, "error": bool, "automationStarted": bool, "automationDone": bool, "automationError": bool, "weeklyRecap": bool, "ci": bool, "disk": bool, "generate": bool, "signin": bool, "count": bool } }` | `{ "t": "apnsToken", "ok": true, "waiting"?: N, "waitingAt"?: <unix millis> }` / `{ "t": "apnsToken", "ok": false, "error": "…" }` — registers (or refreshes) this device's push identity; sent after every successful `auth`, since the token can rotate, and re-sent immediately when the user changes notification preferences. A phone also sends `{ "t": "presence", "active": bool, "hold": true? }` (no reply) when its app leaves or returns to the screen, and `active: false` right after `ready` if a connection comes up while it's away; every new connection starts out counted as on screen unless its `auth` says `active: false`, and older phones that never send it keep today's behavior. `env` is the APNs environment the build's token belongs to (debug builds → `sandbox`, TestFlight/App Store → `production`). `key` is the phone-generated AES-256 push key; the phone keeps **one** push key (Keychain, shared with the notification extension) and registers the same key with every paired Mac, so the extension never has to guess which key decrypts. `notify` selects which agent and automation outcomes this device wants pushed; the desktop filters **before** sealing/sending, so a disabled kind never leaves the Mac. `notify.projects` (**optional**) is `{ "<project name>": "waiting"\|"off" }`: `"waiting"` lets only an agent waiting on the user (and an automation run asking a question) through for that project, `"off"` lets nothing through; a project it doesn't name gets everything the other fields allow, and a duplicate the map doesn't name follows the project it was made from. The phone sends one map to every Mac, so names another Mac doesn't have are ignored. `notify.count` (from a Mac whose `features` has `"iconCount"`) asks for the number on the app's icon, only with `waiting` on: the reply then carries it, and so does every alert about an agent (see **The number on the app icon**). Missing agent fields default to enabled for older phones; missing automation, `weeklyRecap`, `ci`, `disk`, `generate`, `signin` and `count` fields default to disabled. All-false keeps the device registered with notifications off. Everything persists on the device record in `remote.json`. `ok` is **false** for three reasons: the payload failed validation (`error` says which field), the Mac holds no device record for this `deviceId`, or — since every write became a read-modify-write, below — the device is paired but the registration **could not be saved**, e.g. `remote.json` is unreadable or another writer holds the lock too long. In that last case the device stays paired and the socket stays up; only push registration is missing, and the phone's next `auth` re-sends it |
| `{ "t": "pushToken", "platform": "fcm"\|"apns", "token": "<push token>", "env": "production"\|"sandbox", "key": "<base64 32-byte push key>", "notify": { …as apnsToken… } }` | `{ "t": "pushToken", "ok": true }` / `{ "t": "pushToken", "ok": false, "error": "…" }` — the same registration for any push platform, with the same timing, `key`, `notify` defaults, persistence and `ok` semantics as `apnsToken`. Android phones send it with `platform: "fcm"`, their FCM installation ID as `token`, and no `env` (FCM has none; one sent anyway is ignored). `platform: "apns"` takes an APNs token and `env` exactly as `apnsToken` does; iOS keeps sending `apnsToken`, which stays supported. Validation: an `fcm` token is 1–4096 characters of `A–Z a–z 0–9 _ : -`; an `apns` token is ≤200 hex characters with `env` `production` or `sandbox`; `key` must decode to 32 bytes; any other `platform` (or none) fails with `error: "invalid platform"`. A desktop that predates `pushToken` ignores it and never replies, so the phone treats a missing ack as not registered and sends it again on its next `auth` |

**When the desktop pushes.** On an agent status transition to `Waiting`, `Done`,
or `Error` (the same `status-changed` signal that drives the socket push), for
every registered device whose app is **not** on screen, filtered by that
device's `notify` preferences. On screen means a live authed connection that
hasn't reported `presence` `active: false` (that app already sees the change); a
locked or backgrounded phone keeps its socket for minutes, so it says it's away
and still gets the alert. Transitions are deduped
per (project, status key) so a re-reported identical status never re-notifies.
Automation results use the same delivery path and connection exclusion. The
`automationStarted`, `automationDone`, and `automationError` preferences cover
found-work/pending-window, completed, and error/timed-out results respectively.
An automation waiting on the user's answer is pushed with the status
`Waiting for your answer · <question>` when the device has `waiting` or
`automationDone` on. When a press or a few words answer it — one question that
is yes or no, one pick from at most six options of up to 80 characters each, or
words — the alert also carries `"actions": ["answerJob"]` and
`"ask": { "id": "<ask id>", "question": "<question id>", "type": "confirm" |
"choice" | "text", "text": "<the question, cut to 300 characters>", "yes"?,
"no"?, "options"?: ["<label>"…], "other"?: true }` (see
[Answering an automation's question from a notification](#answering-an-automations-question-from-a-notification)).
`weeklyRecap` covers the weekly recap: when the desktop shows Monday's "Your
week in lpm is ready" toast (once a week, Monday to Wednesday, while the recap
is on), it also pushes it to every device with `weeklyRecap` on, through the
same delivery path and connection exclusion. Its plaintext is
`{ "serverId", "target": "recap", "week": "<its Monday, YYYY-MM-DD>", "title", "body", "ts", "key": "recap:<week>" }`:
show `title` and `body` as given, and open the weekly recap on last week when
it's tapped. A phone paired with several Macs gets one from each.
A limit reminder that fires (see [Limit reminders](#limit-reminders)) is pushed to
every device with any notification on, through the same delivery path and
connection exclusion, as
`{ "serverId", "target": "usage", "title", "body", "ts", "key": "reminder:<limit>/<window>" }`:
show `title` and `body` as given, and open the Usage screen when it's tapped.
CI on a commit pushed from this Mac (see `gitChecks`) is pushed to every device
with `ci` on, unless its `notify.projects` level for the project is `"waiting"` or
`"off"`, through the same delivery path and connection exclusion, when that push's
own checks finish failing, and again when a later push makes the branch pass
after a failure:
`{ "serverId", "target": "ci", "project", "projectLabel", "title", "body", "ts", "key": "ci:<project>/<branch>" }`
(`title` like "lpm · main", `body` like "CI failed: Linux host\nfcb454f feat(cli): …"
or "CI passes again\n…"). Show `title` and `body` as given, and open the project
when it's tapped. A newer result for the
branch replaces the last, by `key`. The Mac notices a push from anything on it,
a terminal, an agent or a button, and follows it on GitHub until its checks
finish.
Five minutes before Keep awake lets go by itself (a set time ending, or the
countdown after the last agent, when either was set for longer than that), the
Mac pushes the same way to every device with any notification on:
`{ "serverId", "target": "keepAwake", "title", "body", "ts", "key": "keepAwake" }`
(`title` like "Studio can sleep in 5 min"; `body` counts the agents still working when a
set time ends). Show `title` and `body` as given, and
open that Mac's connection page, where Keep awake is, when it's tapped.

A command or background action this phone asked about (see
[Tell me when it finishes](#tell-me-when-it-finishes)) is pushed to that phone alone when
it ends, if its app isn't on screen:
`{ "serverId", "target": "tellWhen", "project", "projectLabel", "terminalId"?, "title", "body", "ts", "key": "tellWhen:<termId or runId>" }`
(`title` is the project's name, `body` like "npm test failed after 2m 14s: exit code 1.").
Show `title` and `body` as given, grouped with the project's other notifications, and open
the terminal when it's tapped, or the project without a `terminalId`.

When Sleep When Agents Finish fires, the Mac pushes the same way, just before it
sleeps: `{ "serverId", "target": "keepAwake", "title", "body", "ts", "key": "power" }`
(`title` like "Studio is asleep", `body` like "3 agents finished."). If it then fails to
sleep, a second push with the same `key` replaces it ("Couldn't put Studio to sleep").

When a mail account that automations on the Mac start from stops listening, the Mac
pushes once for that failure to every device with `automationError` on:
`{ "serverId", "target": "keepAwake", "title", "body", "ts", "key": "mail:<account id>" }`
(`title` like "Support on Studio stopped listening for mail", `body` like "Gmail no longer
accepts its app password. Triage support mail won't start until you fix it."). Mail
accounts have no page on the phone, so it uses a target every phone already shows as
given and opens on the Mac's connection page.

When automatic cleanup is over and freed something, and once when the Mac's disk is
getting full with automatic cleanup off and a cleanup would help, the Mac pushes the same
way to every device with `disk` on, whatever its own Settings → Notifications say:
`{ "serverId", "target": "keepAwake", "title", "body", "ts", "key": "disk" }`
(`title` like "Freed 12.4 GB on Studio", `body` like "lpm cleaned up build files and
download caches you hadn't used lately. 136 GB is free now."; `title` like "Studio is low
on disk space", `body` like "21 GB is free, and at this pace the disk is full in about 2
weeks. web · target grew most, by 12 GB since Monday. lpm can clean up about 45 GB that
comes back by itself.", without what the Mac can't tell). Both have the same `key`, so what
was freed replaces the warning; what a phone freed (see [Disk space](#disk-space)) comes this
way too, to phones that don't show the app. The warning also has `"low": true`: a tap on it
opens the projects list and the sheet that frees space. One from an older Mac has no `low`,
is known by its `title` ending in "is low on disk space", and shows its own words as a card
on that list without a button, until it is closed. A tap on what was freed opens the Mac's
connection page, as for mail. A connected computer's news
isn't passed on; each Mac the phone is paired with sends its own. Android shows it on the
"Disk space" notification channel.

#### Show on the Mac, open on the phone

A tab moves both ways. The phone's tab menu starts with **Show on <Mac>**
(`revealTerminal`, above), and the desktop's tab menu offers **Open on <phone>** for
every phone paired with the tab's computer that is on screen or can be pushed. The
desktop sends `openTab` over the socket to a phone whose app is on screen, and
otherwise pushes, whatever the phone's `notify` settings, since someone asked for it
just now:
`{ "serverId", "target": "openTab", "project", "projectLabel", "terminalId", "terminal", "title", "body", "ts", "key": "openTab:<termId>" }`
(`title` is the project's name, `body` like "Tap to open “Claude”, sent from Studio.").
Show `title` and `body` as given, even in quiet hours, and open the tab when it's
tapped. On iPhone and iPad the open tab is also offered to Handoff
(`cx.lpm.mobile.tab`, with `serverId`, `project` and `terminalId`), so another device
paired with the same Mac picks it up.

An `Error` alert for a Claude tab that stopped at a usage limit (see LimitStop) carries
`"summary"`: what stopped and where the conversation can go on, e.g. "Main login hit its
weekly limit. Tap to continue on Claude 2." Show it as the body, as for a finish; tapping
opens the terminal, whose bar does the moving.

A `Paused` alert says a turn has sat paused for 15 minutes (see the paused turn under
StatusEntry): `"status": "Paused"` with the agent's own `key`, `terminal` and
`terminalId`, and `"summary"` like "Paused 15m, waiting on: Run the test suite" (several
shells joined with " · "). It goes once per pause, to phones that want agent finishes,
under the agent's collapse id, so its finish replaces it. Show "Agent is paused" with the
status and `summary` as the body; it changes no state the phone keeps for the agent
(widgets, Live Activities), whose entry is still `Running`. When the app reconciles its
notifications, a `Running` entry with `pausedAt` counts as `"Paused"`, so the notice stays
while the pause lasts and goes once the agent finishes or carries on. An app from before
shows the bare status. `"Paused"` is never a status entry's value.

A `Done` alert also carries what the turn left behind, when the Mac knows it:
`"changes": { "files": N, "added": N, "removed": N }` — the project's uncommitted
changes, counted as the terminal header counts them (absent when there are none, or
for an SSH project) — and `"summary": "…"`, the last paragraph of the answer a
Claude session ended this turn with, as one line of at most 200 characters, which is
most often the question the agent waits on (absent for other agents, and when no
answer from this turn is found). Show the counts with the status and `summary` as the
body. Older Macs send neither. With `changes` comes `"files": [{ "path", "added",
"removed" }…]`, the six files changed most (most first; `changes.files` says how many
there are in all), and with `summary` comes `"answer": "…"`, the whole answer as
Markdown. A push holds 4 KB, so the Mac keeps the plaintext under 2,700 bytes by cutting
`answer`: its start, cut at a line or a word (closing a code block it leaves open),
then `…` on a paragraph of its own, then the closing paragraph when that's short; an
answer that can't keep 160 bytes is left out, and then `files` if still too big. A
notification pulled open shows `answer` and `files` (on iOS a notification content
extension for the `reply` category; on Android the expanded text), and `summary` when
there's no `answer`. A `Done` alert offering `reply` shows three buttons:
Reply (typed, as today), Review Changes (opens the project's review screen) and Open
Tab (opens the terminal, as a tap does).

**Payload encryption.** The notification plaintext is JSON:
```
{ "serverId": "<uuid>", "project": "<name>", "projectLabel": "<display name>", "target": "terminal"|"automation", "terminal": "<tab label or automation id>", "terminalId": "<terminal id>", "automationId": "<automation id>", "status": "<agent status or automation outcome>", "ts": <unix millis>, "key": "<status entry key>" }
```
(`terminalId` is present for terminal notifications and `automationId` is present
for automation notifications, allowing a tap to open the exact destination.
`project` is the project's file name — an id for a duplicate — and is what every
match, clear, and deep link keys off; `projectLabel` is the name the Mac's sidebar
shows for it (its label, else a duplicate's inherited parent label, else the
file name) and is what the notification title should display. It is **absent**
on older desktop builds; fall back to `project`.
`terminal` may be empty when the pane label is unknown; `key` identifies the
status entry so a later clear can find this notification. `serverId` is this Mac's
stable identity — the phone scopes notification matching by `(serverId, project,
key)` so a same-named project on another paired Mac isn't confused with this one;
it is **absent** on Macs running an older desktop build, so treat a missing
`serverId` as unscoped.) It is sealed with AES-256-GCM under the device's push
key, encoded as `nonce(12) || ciphertext || tag(16)` in standard base64 —
CryptoKit's `AES.GCM.SealedBox(combined:)` format.

**Withdrawing notifications.** When a pushed status is cleared on the desktop
(tab-click dismiss, pane close, agent moving on), the desktop sends a **silent
background push** to each registered device that may hold something about it —
one it alerted about that entry (every device, for an entry from before the
desktop started), or one linked while the entry was there. A device it alerted
is sent the clear at once, since a silent push sent later could arrive after a
newer alert about the same entry and take it back. A device that only linked
up gets its clears gathered for about 2 s into one push, unless it's alerted
about the entry first (the alert replaces the notification, by
`apns-collapse-id` on iOS and the notification tag on Android). A push is split
into more only when its clears wouldn't fit. Its blob plaintext is:
```
{ "serverId": "<uuid>", "clear": [ { "project": "<name>", "key": "<status entry key>" }… ] }
```
The app wakes briefly, decrypts, and removes the delivered notifications whose
`(serverId, project, key)` match. The top-level `serverId` scopes the clear to
this Mac so a phone paired with several Macs can't remove another Mac's
notifications for a same-named project; it is **absent** on older desktop builds
(treat as unscoped). Clears are sent regardless of `notify` preferences (they
can only remove). Best-effort by design: iOS throttles background pushes and
drops them entirely for force-quit apps, so the phone also **reconciles on
foreground** — after reconnecting and refreshing projects, it prunes delivered
notifications whose status entry no longer exists. Alert pushes also carry an
`apns-collapse-id` derived from `(serverId, project, key)` (sha-256 hex,
truncated to 60 chars), so a status change on the same pane (Waiting → Done)
replaces the displayed notification instead of stacking a new one. The `serverId`
is mixed in so two Macs with same-named projects can't collapse each other's
notifications on a phone paired with both.

**The number on the app icon.** A device registered with `notify.count` (and
`waiting`) shows how many agents wait on the user on its app icon. For it, each
agent alert and each clear also carries, sealed with the rest:
```
{ …, "waiting": N, "waitingAt": <unix millis> }
```
`waiting` is how many tabs on this Mac have an agent at `Waiting` as the push is
sent, leaving out projects the device's `notify.projects` sets to `"off"`, the
global Terminals, which the phone doesn't list, and a Codex approval still held
back for its reviewer. `waitingAt` is when the Mac counted. The phone keeps the last count of each Mac by
`serverId`, ignores one with an older `waitingAt` than it has, and shows their
sum. Every device that was sent a count holds each agent in it, so the clear that
follows one of them being answered, dismissed or closed brings the number down.
An agent that goes from `Waiting` to a status the device doesn't want (`Done`
with `done` off) gets no alert, so its `Waiting` notification is cleared, with
the new count. Quitting lpm or turning its phone server off sends `"waiting": 0`,
with an empty `clear` when nothing else is to go; a Mac going to sleep leaves the
number as it is. While the app shows a Mac live it counts that Mac itself, from
`projects`, and only for a Mac whose `features` has `"iconCount"`: no other would
bring the number down again.

**Relay contract.** The desktop POSTs JSON to the relay
(`https://lpm.cx/api/push` by default; `pushRelay` in `remote.json` overrides,
e.g. for a local `next dev`):
```
{ "token": "<hex device token>", "env": "production"|"sandbox", "blob": "<base64 sealed payload>", "type": "alert"|"background", "collapseId": "<≤64 chars>" }
```
`type` defaults to `alert`. `background` sends a silent push (`content-available:
1`, `apns-push-type: background`, priority 5, no alert/sound) carrying only the
`blob` — used for notification withdrawal. `collapseId` is optional and only
meaningful for alerts; it becomes the `apns-collapse-id` header.
The relay signs an APNs provider JWT with its `.p8` key (env vars
`APNS_KEY` / `APNS_KEY_ID` / `APNS_TEAM_ID` / `APNS_TOPIC`, topic defaulting to
`cx.lpm.mobile`) and forwards to the matching APNs environment as an `alert`
push, priority 10, expiring after ~6h (a stale approval ping is noise):
```
{ "aps": { "alert": { "title": "lpm", "body": "Activity in lpm" }, "sound": "default", "mutable-content": 1 }, "blob": "<base64>" }
```
The `aps.alert` is a deliberately generic fallback: the phone's notification
service extension decrypts `blob` and rewrites the title/body (e.g.
"web-app — agent is waiting"); if decryption fails the generic text shows and
nothing leaks. Relay replies `{ "ok": true }` or
`{ "ok": false, "status": <apns http status>, "reason": "<apns reason>" }`; on
`410`/`Unregistered` the desktop clears that device's stored token so dead
installs stop generating traffic.

**Platforms.** Each device record stores its token's platform as
`push_platform` in `remote.json`: absent for APNs (every record written before
Android phones, and every `apnsToken` registration), `"fcm"` for an FCM token.
The token itself stays in `apns_token`, whichever platform it belongs to, so
existing files need no migration. A registration clears the push identity of
every **other** record holding the same token on the same platform (a stale
pairing of the same install). An older desktop sharing the file keeps the field
but doesn't read it, so it may offer an FCM token to the relay as APNs; the relay
rejects that body and nothing is sent.

For an FCM device the desktop adds `"platform": "fcm"` to the relay body and
leaves out `env`; every other field, and every kind of push (status alerts,
automation alerts, withdrawals), is the same:
```
{ "platform": "fcm", "token": "<FCM registration token>", "blob": "<base64 sealed payload>", "type": "alert"|"background", "collapseId": "<≤64 chars>" }
```
`platform` defaults to `apns`. The relay sends an FCM device a **data-only**
message through the FCM HTTP v1 API (`messages:send`, authorized with an OAuth2
token from a service account: env vars `FCM_PROJECT_ID` / `FCM_CLIENT_EMAIL` /
`FCM_PRIVATE_KEY`), so FCM never shows a notification of its own:
```
{ "message": { "fid": "<installation id>", "data": { "blob": "<base64>", "type": "alert"|"background", "collapseId": "<id>" }, "android": { "priority": "HIGH"|"NORMAL", "ttl": "21600s", "collapse_key": "<id>" } } }
```
The Android app registers with FCM by its Firebase Installation ID (FID, 22 URL-safe
base64 characters, `onRegistered`), which the relay targets with `fid`; a longer
legacy registration token goes in `token` instead.
Alerts go at `HIGH` priority with `collapse_key` set to `collapseId`; withdrawals
(`type: "background"`) at `NORMAL`, without one; both expire after ~6h like an
APNs alert. The phone opens `blob` itself (the same `nonce || ciphertext || tag`
AES-256-GCM box: the first 12 bytes are the GCM IV) and posts the notification —
title and body as the iOS extension writes them, replacing an earlier one with
the same `collapseId` — or, for a `clear`, removes the matching ones, scoped by
`serverId` as on iOS. An FCM `UNREGISTERED` (404) or an `INVALID_ARGUMENT` about
the registration token answers `410` like APNs' `Unregistered`; FCM out of reach
answers `502` with `reason: "fcm unreachable"`. Each platform answers `503` with
`reason: "relay not configured"` while its own credentials are missing, so a
relay can serve one platform without the other.

#### Answering from a notification

Only when `features` has `"answerAgent"`. A terminal alert's plaintext may carry
`"actions"`: the answers the phone may send back without opening the app.
`["allow", "deny", "input"]` on a `Waiting` that is a plain permission prompt of
Claude Code or Codex; `["pick", "input"]` on a `Waiting` for a question form
(AskUserQuestion, a plan to approve); `["reply"]` on any agent's `Done`. An MCP
dialog and another agent's prompt offer none. Absent means none — every other
alert, and every alert from an older Mac. The phone shows them as notification
buttons: **Allow** and **Deny** (both need the phone unlocked; Deny is
destructive) after **Tell Claude…** with a text field when the prompt's no takes
words, one button per choice, the form's text box as a button with a text
field, and **Reply** with a text field; the plain tap still opens the tab. A
phone that knows neither `pick` nor `input` shows no buttons for a question,
and one that doesn't know `input` shows a permission prompt's Allow and Deny.

A `Waiting` alert that offers Allow also carries `"dialog"`: what Allow
approves, read off the terminal's screen (the Mac gives the agent up to 1.5 s to
draw it) — `{ "id": "<AgentDialog id>", "question": "…", "details": ["…"],
"allow": "<label of the highlighted choice>", "allowKey": "<its key>" }`
(`question` cut to 300 characters, each of up to three `details` lines to 200,
`allow` to 120). A command or a change with more lines than that says how many are
missing on a line of its own at the end of `details`: `… 3 more lines`, or `… 1 more
line`. When the Mac can't read a plain choice there (nothing drawn
yet, or the highlighted choice opens a text box or says no, as computer use's
Deny does) the alert carries no `dialog` and no Allow or Deny, so a tap only
opens the tab. The phone shows the question
and its details in the notification, so nobody approves a command they never
saw, and never cuts off or folds away that last line, in the notification, the Live
Activity, the widget or the Watch: with less room it leaves out the lines before it.
An older Mac sends neither and keeps today's Allow and Deny.

**Deny names its question too**: it sends the `dialog`'s `id` whenever the alert or
the item it was pressed on had one, and the Mac presses Esc only while the screen
still shows that dialog. Without `dialog` (an older phone, or an alert with none)
Deny is refused only when the Mac knows which dialog that alert showed and another
one is on the screen now.

**One question behind another.** Sub-agents and the main thread can each ask while a
question is open; Claude Code shows them one after the other. The one that comes up
once another is answered is a wait of its own, with its own `ts` and its own alert,
which takes the place of the first one's (same `collapseId`). A phone hears of each
question once. An answer that carries the first one's `ts` or `dialog` is refused.

When the prompt also has a yes that stops the same question coming back
(Claude Code's "Yes, and don't ask again for …" and "Yes, and always allow
access to …", "Yes, allow all edits during this session", Codex's "Yes, and
don't ask again for commands that start with …"), and it isn't the highlighted
choice already, the `dialog` also has `"always": { "key": "<its key>", "label":
"…" }`: `label` is the choice without its "Yes, and", capitalized ("Don't ask
again for commands that start with `npm test`"), cut to 120 characters. It
names exactly how far the yes goes, so the phone uses it as the button's
title. `actions` stays the same: the phone offers the button wherever it offers
Allow — the notification after Deny, the Live Activity between Deny and Allow,
the Agents widget and the Watch under them — and sends `answerAgent` `always`
with the dialog's `id` and `always.key` as `option`; like Allow it needs the
phone unlocked. Android shows three notification buttons at most, so there it
shows only on an alert without "Tell Claude…", and on the live update in place
of Open. An older Mac never sends `always`, and an alert too long for one push
gives it up before its `details`, whose lines then go from the last one, each
counted in `… N more lines`. That line stays: the alert never offers Allow beside
less than it says.

When the prompt's no takes words (Claude Code's "Tab to amend"), the `dialog`
also has `"inputKey": "<the no's key>"` and `"input": "Tell <agent>"`, and the
alert keeps `input`; otherwise `input` is dropped. The phone puts **Tell
Claude…** (`input` + "…") first, before Allow and Deny, so a Watch's Double
Tap, which presses the first button, opens the text field instead of allowing.
It sends `answerAgent` `input` with the dialog's `id`, `inputKey` as `option`
and the words typed: the Mac picks the no, opens its box and types them, only
while the screen still shows that same dialog.

A `Waiting` alert that offers `pick` carries `"dialog"` too, with the choices
in place of Allow's: `{ "id": "<AgentDialog id>", "question": "…", "details":
["…"], "choices": [{ "key": "1", "label": "…", "description"?: "…" }…],
"inputKey"?: "<key>", "input"?: "<the text box's label>" }` (`question` and
`details` cut as above, each `label` to 80 characters and `description` to
100). `choices` are the options one press answers, at most six; `inputKey`
names the text box an answer can be written in ("Type something.", a plan's
"Tell Claude what to change"), and the alert offers `input` only when there
is one. "Chat about this" is never a button. A form of several questions, a
pick-many question, a list of more than six choices, or nothing drawn within
1.5 s offers neither, so a tap only opens the tab. When the alert is too long
for one push, the choices lose their descriptions first, then `details` its lines
from the last one (counted in `… N more lines`), then the `dialog` goes with its
`actions`. A choice's button sends `answerAgent`
`pick` with the alert's `dialog` id and the choice's `key` as `option`, and
the text box's sends `input` with `inputKey` as `option` and the words typed
(see [Answering a dialog in the app](#answering-a-dialog-in-the-app)): the Mac
types either only while the screen still shows that same question. iOS shows
every choice; Android shows three buttons at most, so a longer question keeps
its text box and as many of its first choices as fit.

| Request | Reply |
|---|---|
| `{ "t": "answerAgent", "project": "<name>", "terminalId": "<id>", "key": "<status key>", "ts": N, "action": "allow"\|"always"\|"deny"\|"reply"\|"pick"\|"input", "text"?: "…", "dialog"?: "<id>", "option"?: "<allowKey, always.key or choice key>", "reqId"?: <any> }` | `{ "t": "answerAgent", "ok": true, "reqId": <any> }` / `{ "t": "answerAgent", "ok": false, "error": "…", "reqId": <any> }` — `project`, `terminalId`, `key` and `ts` are the alert's own. `allow` types Enter and `deny` Esc into the terminal, only while that same report (`key`, `terminalId`, `ts`) is still a plain permission prompt — otherwise `error: "This prompt was already answered."` and nothing is typed. An `allow` from an alert that carried `dialog` sends its `id` as `dialog` and its `allowKey` as `option`, and Enter is typed only while the screen still shows that dialog with that choice highlighted — otherwise `error` is "The question changed. Open the tab to answer it.", "Another choice is highlighted now. Open the tab to answer it." or "The question isn't on the screen any more. Open the tab to answer it." A `deny` sends the same `id` as `dialog`, and Esc is typed only while the screen still shows that dialog, with the first or the last of those errors otherwise; without `dialog` see **Deny names its question too** above. `always` types the key that picks `option`, only while that same report is still a plain permission prompt and the screen still shows the dialog `dialog` names with `option` one of its "don't ask again" yeses — otherwise "This prompt was already answered.", "The question changed. Check it again before answering.", "The question isn't on the screen any more. Open the tab to answer it." or "That choice isn't one the question offers." `reply` types `text` (trimmed; 1–4000 characters) into the agent and submits it, as the desktop composer does: bracketed paste when the program turned it on, then Enter as its own write once the screen is quiet, sent once more if nothing redrew. It's refused while the terminal has an agent `Waiting` or working on it, and once the agent has quit — the tab's shell back at its own prompt, or, where that can't be told (Windows, an SSH tab), the `Done` or `Error` report it answers (`key`, `terminalId`, `ts`) no longer standing — so a late reply never runs as a shell command — and while a panel a command opened is up in the place of Claude's or Codex's input box, which would take it as keys. A draft in that box is set aside, and its shell mode or detailed view is left first. The reply joins the shared prompt history. Runs off the read loop; `error` is a sentence to show the user |

The phone sends it on its live connection to that Mac, or — when the app was
woken in the background by the tap, or is talking to another Mac — on a
short-lived connection of its own, as the push-registration sweep does, then
tells the user how it went with a local notification only when it failed.

**A phone never sends an answer it called failed.** One still waiting for a
connection is withdrawn when its card or notification says it failed, and when the
person gives another answer to the same question. A press in the widget or on the
Watch carries the question that was showing there — its `dialog` id and its `ts`, as
they were when the button was drawn, not as the app knows them now — so one pressed
on a card out of date comes back as a question that changed. A widget or Watch item
the phone builds from an `AgentDialog` (below) rather than an alert's `dialog` shows
`details`, then `… N more lines` where the reply has `more` or `folded` (N is the two
added up), as the Mac does in an alert.

#### Answering an automation's question from a notification

An alert with `"actions": ["answerJob"]` shows its `ask` as buttons: `yes`
and `no` (default "Yes" and "No") for `confirm`, one button per option for
`choice` plus **Something else…** with a text field when `other` is true, and
**Write an answer…** with a text field for `text`. Each needs the phone
unlocked. The notification shows the question's `text` under "<name> — Waiting
for your answer". A press sends
`answerJobQuestion` (see [Requests](#requests-phone--desktop-and-their-replies)) with `askId` = `ask.id` and `answers` =
`{ "<ask.question>": true | false | ["<label>"] | "<words>" }` (words for
`other` go as a one-label list), on the live connection to that Mac or on a
connection of its own. The first answer from any device wins; a refusal
replaces the notification with "Not sent: <error>". Written words are never
sent twice. A form of several questions, a pick of several options, or a
longer list carries no `ask`, so a tap opens the automation; so does every
alert from an older Mac.

#### Answering a dialog in the app

Only when `features` has `"agentDialog"`. A `Waiting` agent often waits on a
choice its CLI draws at the bottom of the terminal: a permission prompt, a plan
to approve, a question form. The Mac reads it off the terminal's screen, as the
desktop sidebar does (`agentDialog.ts`, `agent_dialog.rs`), so the phone can show
the question and its options under the agent's row and answer with one tap.

Claude takes no answer while its own message box holds unsent text ("Send or
clear your message to answer · ctrl+s to stash"). The Mac still sends the dialog,
and on any answer but a `reply` puts the text away first (Ctrl+S); Claude gives it
back with the next message sent. When that doesn't work, nothing is typed and
`error` is "There is unsent text in the terminal. Open the tab to answer."

A question can also be up where the screen doesn't show it: behind Claude's
detailed view or a panel somebody left open. When a phone asks for the dialog of a
`Waiting` agent and none can be read, the Mac presses the key that takes that away,
at most once every 1.5 s and never while somebody used that terminal in the last
10 s, and the reply has the question when it comes up at once. Until then `dialog`
is null, so the phone goes on asking as it does while none is drawn yet.

| Request | Reply |
|---|---|
| `{ "t": "agentDialog", "project": "<name>", "terminalId": "<id>", "start"?: true, "reqId"?: <any> }` | `{ "t": "agentDialog", "project": "<name>", "terminalId": "<id>", "key"?: "<status key>", "ts"?: N, "dialog": AgentDialog\|null, "screen"?: ["…"], "reqId"?: <any> }` — `key` and `ts` name the `Waiting` report on that terminal (absent when nothing waits there); `dialog` is what its screen shows, or null when it shows no choice (a plain prompt, or a dialog not drawn yet). With `dialog: null` while something waits, `screen` is how the screen ends: its last rows that hold words, at most 8, without the rules and box sides drawn around them and their shared indent (`agent_screen_tail.rs`, the desktop's `screenTail.ts`). The chat shows them under its "needs you" line, so a question the app can't read still says what it asks. Absent when the agent's own input box is at the bottom, and from an older Mac. Inline |
| `{ "t": "answerAgent", "project", "terminalId", "key", "ts", "action": "pick", "option": "<key>", "dialog": "<AgentDialog id>", "reqId"?: <any> }` | as `answerAgent` above — types the keys that pick `option` (an option's number, or `submit`'s key) into the terminal, after emptying a box for the person's own words that would go along as a note, except in a pick-many question, only while the same `Waiting` report (`key`, `ts`) stands and the screen still shows the dialog the phone was shown (`dialog` is its `id`); otherwise `error` says why: "This prompt was already answered.", "The question changed. Check it again before answering.", or "The question isn't on the screen any more. Open the tab to answer it." |

`AgentDialog`: `{ "id": "<16 hex>", "question": "…", "details": ["…"], "options": [{ "key": "1", "label": "…", "description": "…", "typed": bool, "checked"?: bool, "chosen"?: true, "selected"?: true, "input"?: true, "text"?: "…", "approves"?: true, "chat"?: true, "amends"?: true }…], "submit"?: Option, "tabs"?: [Tab…], "preview"?: ["…"], "note"?: "…", "more"?: ["…"], "remarks"?: ["…"], "notice"?: true, "folded"?: <int>, "unlisted"?: <int>, "mcpForm"?: McpForm, "place"?: "1 of 3" }` (`submit`, `tabs`, `preview` and `note`, from a Mac with `"agentDialogForm"`: see A question form; `input`, `text`, `approves` and `chat`, from a Mac with `"agentDialogInput"`: see Answering in words; `mcpForm`, from a Mac with `"agentDialogMcpForm"`: see An MCP server's form).
`id` changes when the question, details or options change, a box ticked
included, not when the highlighted option moves. `details` are up to three lines about what is asked
(the command, the file, the reason); `more` is the rest of them, for a card with
room for it (an MCP tool's description under its name, say), absent when there
is none and from an older Mac. `place` is which of the approvals waiting one after another this is, which Claude Code
writes at the end of the dialog's top row: the card says it at the end of its first line
("Claude wants to run a command   1 of 3"). Absent when only one waits and from an older Mac. `folded` is how many rows of the dialog's start the
terminal's screen has no room for, so the phone is missing them: where nothing
shows that terminal, the Mac makes it taller as it answers `agentDialog`, and the
dialog comes whole once redrawn. `unlisted` is how many of its answers are missing
for the same reason, before or after the ones in `options`, whose keys still pick
them: the card says "3 more answers are in the terminal." Absent when none is and
from an older Mac. The chat's card and the one under an agent in
the projects list say what a permission prompt asks in their title ("Claude wants
to run a command", "Claude wants to edit cart.ts") and show `details` and `more`
once, without the lines the title already says: what a command is for, then the
command (after "Bash command" and its description, or from Codex's `$` line on)
in a code box, or an edit's folder and its numbered lines as a diff. Any other
question keeps its own words. One too long for its card scrolls and says how many
lines are still below; an alert or a widget shows `details` alone, and says how
many lines it leaves out. Both cards, the command or the diff drawn, show
`remarks` under it: what Claude says about the call under its last dashed rule, above the
question, such as why a command needs approval or an MCP tool's description,
one line each, wrapped lines joined. Absent when there is none, for a question
form, and from an older Mac. An option that is `typed` ("Type
something.", "Chat about this") doesn't answer by itself; without
`"agentDialogInput"` the phone picks it and then opens the tab. In a pick-many
question each option carries `checked`, and picking one ticks or clears its box
rather than answering; `submit` (label "Submit", or "Next" when another
question follows) is picked like an option to move on. Older Macs send neither.
Beside a preview, picking an option also answers it: the Mac types its number
and Enter. Some of Claude Code's dialogs (computer use asking for an app,
trusting a folder, an approval auto mode couldn't check) draw no numbers: there
`key` is the option's place, counted from 1, and the Mac moves the highlight to it
with the arrow keys and presses Enter. The list of a project's new MCP servers
draws none either: its options carry `checked`, a pick ticks one, and `submit` is
the row that goes on with the ones ticked, under its own words ("Enable
selected"). `notice` is true for what the agent has to say before it goes on
("Claude is in auto mode…"), whose options are the keys its hint names: it isn't
about the call the agent waits on, so the card leaves that step out.

The phone asks for a terminal's dialog when its report turns `Waiting` (and
again, a few times, while none is drawn yet), drops it when the report moves on,
and asks again after a pick fails. While the waiting row or its chat stays on
screen it asks again a second after the terminal draws, or every 3 s where it
doesn't stream the terminal (the project list): a question answered on the Mac,
or the next one asked in the same wait, comes with no report of its own.

##### Before the agent starts

Only when `features` has `"agentDialogStart"`. An agent can ask something before
it starts — Claude Code whether to trust the folder it opens in, or, resuming a
session another account started (a tab moved to another account), whether to copy
it over — and that comes before the hooks that would report it `Waiting`. With `"start": true`,
`agentDialog` reads the screen even when nothing waits on the terminal: `key` and
`ts` are then absent and `dialog` is what the screen shows (never an MCP form),
or null. A `pick`, `input` or `form` answers it with `"start": true` in place of
`key` and `ts`, only while no `Waiting` report stands on the terminal ("The
question changed. Check it again before answering." otherwise) and the screen
still shows the dialog the phone was shown, as any answer; `input` and `form`
also need their own features.

The phone asks with `start` while an agent tab's chat is loaded with nothing
being sent and the agent is neither at work nor waiting, as the desktop's chat
does (`useScreenAsk.ts`): a resumed session can ask about a project's new MCP
server, and a notice can come up after a turn. The Mac answers `dialog: null`
while the agent's own input box is up: a question takes its place, so what reads
like one then is a numbered message being written. The phone asks once as the chat
shows and again a moment after each time the terminal draws or comes back in a
`seed`, and shows the question in place of "No Conversation Yet", or under the
conversation. It stops when the last chat reading the tab leaves the screen, or a
report or a prompt sent takes over. A pick there stays sent until the dialog on
screen changes or goes away: the read's missing `key` doesn't mean the agent
moved on. While it shows, a message from the reply field is held as one sent
while a question waits (see Answering in words), and the key bar offers no
replies: Enter would pick the highlighted answer, which for the folder question
is "No, exit".

##### Beside the message box

Claude Code's sandbox asks whether to let a command reach a site or a folder under the
command's output, with the agent's input box still up. With `"aside": true`, which the
phone always sends, `agentDialog` gives that question too, with `aside: true` on its
`dialog`: whether a `Waiting` report stands (Claude reports it a few seconds after its
turn ends) or, with `start`, none does yet. A `pick` answers it as any read. Messages
still go to the agent while it shows, so the phone neither holds one back nor takes it
for an answer. The Mac leaves such a question out for a phone that doesn't send `aside`,
and a Mac that predates it never sends one.

##### A question form

Only when `features` has `"agentDialogForm"`. When Claude Code asks several
questions at once it draws a form: a tab per question and a last one, Submit,
whose step lists the answers given ("Review your answers") with Submit answers
and Cancel as its options. A question may draw a preview beside its options
(the highlighted option's) and take a note to go with the answer. The Mac reads
all of it into `AgentDialog`:

- `tabs`: `[{ "label": "Layout", "done": bool, "current": bool }…]` — the
  questions in order, then `{ "label": "Submit", "done": true }`. `done` is a
  question answered; `current` the tab on screen (the Mac reads it from the tab
  drawn highlighted; none is current when it couldn't). Absent outside a form,
  and for a form of one single-choice question.
- `preview`: the rows of the preview box beside the options, top first, without
  its border. Absent when the question draws none.
- `note`: the note the question takes with its answer, `""` before one is
  written. Absent when the question takes none (only questions with a preview do).
- On the review step, `question` is its title and `details` are every question
  with its answer, `"<question> → <answer>"`, uncapped.
- An option carries `"chosen": true` when it is the answer its question already
  has (Claude Code ticks it ✔ when you go back to a question).
- The highlighted option (or `submit`) carries `"selected": true`: what Enter
  picks, and the option the preview shows, so a `move` can ring it.

`id` also changes when the current tab or a tab's `done` changes, so a form
action is checked against the tab the phone was showing. A pick in a form
answers the question on screen and moves to the next one; only a pick on the
review step ends the form.

| Request | Reply |
|---|---|
| `{ "t": "answerAgent", "project", "terminalId", "key", "ts", "action": "form", "dialog": "<AgentDialog id>", "form": FormAction, "reqId"?: <any> }` | as a `pick` — types the keys that do `form` into the terminal, only while the same `Waiting` report stands and the screen still shows the dialog the phone was shown. After a `cancel`, an answer written with `input` that Claude puts back in its own input box is taken out of it, so the next message isn't added to it. The same errors as a pick, and "That question isn't one the form has." for a `tab` it can't move to |

`FormAction` is one of:

- `{ "kind": "tab", "to": N }` — move to tab `N` (from 0): the arrow keys from
  the current tab. Refused while no tab is `current`.
- `{ "kind": "step", "by": 1 | -1 }` — the next question (Tab) or the previous (←).
- `{ "kind": "move", "by": 1 | -1 }` — move the highlight down or up (↓/↑), which
  shows that option's preview without answering.
- `{ "kind": "note", "text": "…" }` — make `text` (up to 1000 characters, trimmed,
  newlines read as spaces) the question's note: n, Ctrl+U, the text, then Esc,
  each its own write. `""` clears it. Only where `note` is present. A longer one is
  refused: "That note is too long. Keep it under 1,000 characters."
- `{ "kind": "cancel" }` — Esc: Claude Code declines the whole form.

After a `form` action, or a pick that doesn't end the dialog (a box ticked, a
pick in a form before its review step), the phone asks for the dialog again,
so the card shows the tab, highlight, preview or note now on screen.

##### Answering in words

Only when `features` has `"agentDialogInput"`. Some of Claude Code's answers
are written rather than picked, and the phone writes them in the card as the
desktop does, without opening the tab:

- `"input": true` — a text box: a question's own answer ("Type something.",
  which the card calls "Something else"), a plan's "Tell Claude what to change",
  or a permission prompt's "Yes, and tell Claude what to do next". `text` is
  what the box holds now, typed in the terminal (`""` for nothing); once it
  holds text, `label` stays what the box is for. `typed` is also true, for
  older phones.
- `"approves": true` — on a plan's box: the text can also go with a yes
  ("Approve with this feedback"), Shift+Tab in the terminal.
- `"chat": true` — "Chat about this": picking it (an ordinary `pick`) ends the
  question so you can talk it over, and the phone then moves to the reply field.
  Beside a preview Claude Code draws it without a number: the Mac reads it as
  the option after the last, and a pick reaches it with the arrow keys.
- `"amends": true` — only when `features` also has `"agentDialogAmend"`: on a
  permission prompt whose hint offers "Tab to amend", its first yes and
  its no. Besides picking it plainly, the phone can answer it with words for
  the agent, with the pen joined to that answer, as on the desktop: "Yes, and
  tell Claude what to do next" and "No, and tell Claude what to do differently"
  (the agent's name in place of Claude). That is an `input` naming the option;
  `approve` is refused. A box the person already opened with Tab in the
  terminal comes as `"input": true` instead.

A message sent from the reply field while a question with a text box is on
screen is that box's answer, as on the desktop: the highlighted box, else the
first. With no box, the phone keeps the message and says to answer the
question first, since Enter would pick the highlighted answer. Two messages are
never an answer:

- One typed while the phone showed no question. When one came up since, the message
  goes back to the reply field instead of being sent.
- One written in a helper's chat (a sub-agent's conversation), which is for that
  helper. Claude's own question shows its card over the helper's chat too, and the
  agents list says "Waiting for your answer" on it.

An answer in the person's own words, a note or a text field of an MCP form is at
most 1,000 characters (Unicode code points, trimmed first). A longer one is never
cut: the phone says "That answer is too long. Keep it under 1,000 characters." before
sending, keeps the words and sends nothing, and a Mac that gets one anyway refuses it
with the same `error` and types nothing. An older Mac cut it at 1,000 without a word.

In a form of several questions, words half written stay with their question. Looking
at another tab keeps them, and Send goes back to their own question first (a `form`
`tab`) and answers that one, never the one now on screen. In a pick-many question an
own choice that was typed but not added goes in with Submit: the phone sends the
`input`, then picks `submit` once the dialog shows it ticked. One that was added is
taken back by sending the `input` empty.

| Request | Reply |
|---|---|
| `{ "t": "answerAgent", "project", "terminalId", "key", "ts", "action": "input", "option": "<key>", "dialog": "<AgentDialog id>", "text": "…", "approve"?: bool, "reqId"?: <any> }` | as a `pick` — writes `text` (each line trimmed, empty lines left out, up to 1000 characters, and refused past that; several lines go in as one paste and stay lines) into the box `option` names and sends it: the arrow keys to the box, Ctrl+U until it is empty, the text, then Enter, or Shift+Tab with `approve` (only on a box that `approves`); on an option that `amends`, the arrow keys to it, Tab, the text, then Enter; in a pick-many question the text ticks the box and waits for Submit, with no Enter. Each is its own write, and Enter waits until the box shows the text, 1.5 s at most, as an agent that is busy would miss it: the reply can take about 2 s longer then. The same errors as a pick, and "That choice takes no text.", "That answer can't approve anything." or "Write an answer first." (an empty `text`, allowed only in a pick-many question, where it clears the box) |

A pick made while the highlight is in a text box (a number would be typed into
it) or on the numberless "Chat about this" is typed as the arrow keys and Enter;
a note typed while "Chat about this" is highlighted first moves up off it. The
Mac sends a note's Esc in the same write as the text before it, since an Esc
written alone is what stops the agent. After an `input` that doesn't end the
dialog (a pick-many box, a form before its review step), the phone asks for
the dialog again.

##### An MCP server's form

Only when `features` has `"agentDialogMcpForm"`. An MCP server can ask for
input (an elicitation): Claude Code draws its message, a field per thing it
asks, one highlighted, and Accept and Decline under them — or no fields, only
the question, or a link it asks to open. The Mac reads it as the desktop does
(`agent_dialog_mcp.rs`, the desktop's `agentDialogMcpForm.ts`) into a dialog
with no options, `question` the server's message, and `mcpForm`:

`McpForm`: `{ "server": "<name>", "message": "…", "fields": [Field…], "above": N, "below": N, "button"?: "accept" | "decline", "url"?: ["…"] }`

- `fields`: the fields on screen, top first:
  `{ "label": "Size", "required": bool, "value": "…", "cut"?: true, "current": bool, "kind"?: "text" | "list" | "toggle", "choices"?: [{ "label", "picked": bool, "current": bool }…], "choicesAbove"?: N, "choicesBelow"?: N, "many"?: true, "description"?: "…", "error"?: "…" }`.
  `value` is `""` while it holds nothing; `kind` is said only on the current
  field: written words, a list to pick from (`choices` while it's open, any
  number picked when `many`), or a yes/no. `choicesAbove` and `choicesBelow` are
  the choices of a longer list scrolled out of sight, absent when there are none
  and from an older Mac. `description` is what the server says the field is for,
  `error` what the form says is wrong with it. The terminal shows only a part of a
  long text; one a phone wrote comes whole (`remote/mcp_text.rs`). One written in the
  terminal comes as its start and "…", with `cut` (absent when whole and from an older
  Mac): the phone says "Too long to show in full. Write it again to change it.", starts
  its text field out empty, sends nothing while it stays so, and offers Clear (a `text`
  of `""`).
- `above` / `below`: fields scrolled out of sight.
- `button`: the button highlighted, when no field is.
- `url`: the link the server asks to open, whole, in place of fields (an older Mac
  sends the rows it's drawn over); Accept opens it in the Mac's browser.

`id` covers the server, the message, the link and each field's label and
error, not what is filled in, so a form stays the same dialog while the phone
fills it in. With a form, the reply also carries `screen`, so a phone that
predates it still shows what it asks.

| Request | Reply |
|---|---|
| `{ "t": "answerAgent", "project", "terminalId", "key", "ts", "action": "mcpForm", "dialog": "<AgentDialog id>", "mcpForm": McpFormAction, "reqId"?: <any> }` | as a `pick` — types the keys that do the action into the terminal, 200 ms apart, only while the same `Waiting` report stands and the screen still shows the form the phone was shown; the same errors as a pick, and "The form changed on screen. Look again." for an action the form can't take now |

`McpFormAction` is one of:

- `{ "kind": "field", "to": N }` — move to field `N` (from 0; -1 is the one
  hidden above, the field count the one hidden below): ↑/↓, after ← off an open
  list or off Decline.
- `{ "kind": "text", "text": "…" }` — on a `text` field: Backspace over all it
  holds, then `text`, or only what `text` adds to the end of a `value` that isn't
  `cut` (up to 1000 characters, newlines read as spaces, control
  keys dropped; a longer one is refused).
- `{ "kind": "open" }` / `{ "kind": "close" }` — open a `list` field (→) or close
  it (←).
- `{ "kind": "choose", "to": N }` — in an open list, move to choice `N` and press
  Space: picks it, or ticks or clears it when `many`.
- `{ "kind": "more", "by": 1 | -1 }` — in an open list with `choicesBelow` or
  `choicesAbove`: the arrow keys to its next or previous page.
- `{ "kind": "toggle", "to": "Yes" | "No" }` — on a `toggle` field: Space until
  it says so (not set → Yes → No → Yes).
- `{ "kind": "unset" }` — Backspace on a `list` or `toggle` field.
- `{ "kind": "accept" }` / `{ "kind": "decline" }` — ↓ past the last field (and →
  for Decline), then Enter: sends the form, or turns it down.

After every action but Accept and Decline the phone asks for the dialog again,
so the card shows the form as it is now; a text field being written isn't sent
until the phone moves on.

#### Rewinding a Claude Code tab

Only when `features` has `"rewindAgent"`. The phone can take a Claude Code tab
back to before one of its prompts, as the desktop's "Rewind to here" does. The
Mac drives the agent's own `/rewind` the way a person would, reading each step
off the screen (`agent_rewind.rs`, `rewindScreen.ts`), so the agent's memory and
its file checkpoints go back together.

| Request | Reply |
|---|---|
| `{ "t": "rewindAgent", "project": "<name>", "terminalId": "<id>", "item": "<conversation entry id>", "prompt": "…", "skip": N, "restore": "both"\|"conversation", "stop"?: true, "reqId"?: <any> }` | `{ "t": "rewindAgent", "ok": true, "reqId": <any> }` / `{ "t": "rewindAgent", "ok": false, "error": "…", "reqId": <any> }` — `prompt` is the conversation prompt's text; Claude's list shows its first line. `skip` is how many later prompts read the same, passed on the way up the list. `both` restores the files from Claude's checkpoints as well as the conversation. Refused unless the tab runs Claude Code between turns (not working, not `Waiting`), or with `stop`: then a turn in progress is stopped first, as Esc does, and the Mac waits for it to end (an older Mac ignores `stop` and refuses). A prompt Claude handed back into its input as it stopped is cleared first; when that is `prompt` itself (`skip` 0), Claude has already let go of it and the Mac replies `ok` without a `/rewind`. Once Claude has gone back, the Mac clears the prompt it put back in the agent's input, and the phone puts it in its own composer instead. Runs off the read loop and can take several seconds, over a minute on a busy Mac: the phone waits 90 seconds, 110 with `stop`, as one it gave up on would still go ahead; `error` is a sentence to show the user |

Claude writes nothing to its transcript when it goes back, so once it has, the
Mac's conversation for that session stops short of `item` (a reset `conversation`
frame to every watch) until the next prompt sent from there, and leaves those turns
out from then on, in frames and pages alike. The Mac keeps where it went back to in
`~/.lpm/chat-rewinds.json`, so that holds after lpm starts again.

"Edit and Resend" on a Claude Code prompt sends `rewindAgent` with `stop` once
the edited prompt is ready, then on `ok` sends the composer's text and pictures as
its Send does, so the edit takes the prompt's place, as the desktop's does.

When `features` has `"undoTurn"` too, `rewindAgent` with `"restore": "both"` may
also carry `"checkpoint": "<the prompt's checkpoint>"` and `"paths": ["<file>"…]`,
the files the conversation's edit entries after the prompt name. When lpm keeps
every one of them, Claude goes back in the conversation only and lpm puts the
files back as they were before the prompt's turn (what commands changed included),
and the reply carries `"undo": "<id>"` for an Undo, as `undoTurnRedo` takes. Else
Claude restores the files from its own checkpoints, as without them.

`"whole": false` puts back only what this chat's turns since changed, so what the
user or another agent changed stays; `true`, every file. The phone asks which first,
with `undoTurnPlan` and `"since": true`: `whole` is not its `applies`. When its plan
comes back without `since`, from an older Mac, which ignores `whole` and puts every
file back, the phone sends `true`. A Mac sent no `whole`, by an older phone, puts the
chat's own changes back alone where it can, else every file.

When Claude went back but the files couldn't, the reply to a request with `whole` is
`ok` with `"filesError"`, which begins "Claude went back, but lpm couldn't put the
files back." and says why: the prompt still goes to the composer, and a toast says
it. Without `whole`, and from an older Mac, `ok` is false with that as `error`, which
the phone reads the same way.

The confirm then says "N files changed since then. lpm puts them back as they were
before the prompt, what commands changed included, and Claude forgets everything
after it." ("1 file changed since then. lpm puts it back as it was …"), or for
`whole` "N files changed since then. lpm puts every file back as it was before the
prompt, changes made outside this chat included, and Claude forgets everything after
it.", with "Code and Chat" destructive. N is the plan's `files`. When `others`, it ends
"Another agent has worked in this folder since. Its changes stay." ("Its changes go
too." for `whole`). With no files left to put back it only offers "Rewind": "Claude
forgets everything after the prompt. The files are already back to how they were
before it."

Once Claude has gone back, the prompt's pictures go to the composer with its words
when `features` has `"conversationImages"`, each read with `conversationImage`.

#### Stopping an agent from its chat

Only when `features` has `"stopAgent"`. Claude Code stopped before it answers puts the
prompt back in its own input box, which the chat hides, so the phone's next message would
be sent glued to it. `remote/stop_agent.rs` stops it as the desktop's chat does.

| Request | Reply |
|---|---|
| `{ "t": "stopAgent", "project": "<name>", "terminalId": "<id>", "prompt": "…", "reqId"?: <any> }` | `{ "t": "stopAgent", "ok": true, "back": bool, "reqId": <any> }` / `{ "t": "stopAgent", "ok": false, "error": "…", "reqId": <any> }` — sends Esc, then waits for Claude to hand `prompt` back: 1.5 s, and up to 3.3 s while Claude still works. It answers within 4.3 s, and the phone waits 5 s. When it does, the Mac empties the input box, the conversation stops short of that prompt, and `back` is true: the phone puts the prompt's text and pictures in its own composer. `back` is false when Claude kept the prompt, when something was already typed in its input box, or for another agent; the agent was stopped either way. Runs off the read loop |

The phone sends it from a Claude Code tab's chat while its newest prompt has no answer
yet (nothing after it but thoughts, and not one queued for after the turn), with that
prompt's text. Anywhere else, and for a Mac without the feature, Stop is Esc in an `in`
frame. Claude at its prompt opens its rewind list on two Escs, so the phone takes no
second Stop for 2.5 s unless a message went out since.

A `stopAgent` that comes while another on the same tab still waits, from the same phone or
another, sends its own Esc and waits in its place: the earlier one gets `back` false at
once. One that comes while the Mac already empties the input box gets `back` false itself.
Either way only one of them has `back` true, so the prompt goes in one composer, once.

#### Taking back a message Claude hasn't read

Only when `features` has `"takeBack"`. A message sent while Claude Code works waits in
its queue until the next step. ↑ in its terminal brings the whole queue back into the
input box, so the Mac takes one out there and types the others in again, in their order
(`remote/take_back.rs`, the desktop's `takeBackQueued.ts`).

| Request | Reply |
|---|---|
| `{ "t": "takeBack", "project": "<name>", "terminalId": "<id>", "queued": ["…"…], "at": N, "reqId"?: <any> }` | `{ "t": "takeBack", "ok": true, "taken": "taken"\|"read"\|"mixed"\|"covered", "reqId": <any> }` / `{ "t": "takeBack", "ok": false, "error": "…", "reqId": <any> }` — `queued` is the text of every message the phone has waiting on that tab, oldest first, as it sent it, and `at` the one to take. `"taken"`: it's out of the queue and the others wait again. `"read"`: Claude has it already. `"mixed"`: it waits together with messages the phone doesn't know, which can't be told apart, so all of them wait again. `"covered"`: something else is on Claude's screen where its queue would come back, and nothing was pressed. Never stops the turn. Runs off the read loop and can take a few seconds |

A prompt of a Claude Code tab that shows "Claude reads it at its next step" has Edit after
those words, dimmed while one is on its way back. On `"taken"` its bubble goes and its
text and pictures are put in the composer, as Edit on a prompt that failed does. Otherwise
it stays, and a note says why: "Claude has already read that message", "It waits together
with messages sent from somewhere else. Press ↑ in the terminal to change them.", or
"Something else is open in Claude's terminal. Your message is still waiting."

#### An agent's mode

Only when `features` has `"agentMode"`. Claude Code's permission mode is the one its
screen names under its input box ("⏸ plan mode on"), which the Mac reads as the tab
prints (`agent_screen_mode.rs`); its transcript says it only with the next prompt.

**ConversationMode**: `{ "value": "plan", "label": "Plan First", "choices": [{ "value": "…", "label": "…" }…] }`
— the mode now, and the ones to switch to. `value` is `"default"` (Ask First),
`"acceptEdits"`, `"plan"`, `"auto"`, `"dontAsk"` or `"bypassPermissions"`. `choices` holds
Ask First, Accept Edits and Plan First, and Auto once the tab has been in it, since not
every account has it; never the two that stop asking. Every `conversation` frame carries
it while the Mac can tell, and a frame without it (other than an `ok: false` one) says it
can't, so keep only the newest frame's. It also comes alone, as `"reset": false, "items":
[]`. While a question or a panel covers the input box it stays the last one read. Only
Claude Code's chat has one, a subagent's own conversation never. The chat's header shows
it as a button, whose menu switches it.

| Request | Reply |
|---|---|
| `{ "t": "setAgentMode", "project": "<name>", "terminalId": "<id>", "mode": "<one of choices>", "reqId"?: <any> }` | `{ "t": "setAgentMode", "ok": true, "mode": ConversationMode, "reqId": <any> }` / `{ "t": "setAgentMode", "ok": false, "error": "…", "reqId": <any> }` — the Mac presses ⇧⇥ in the tab, reading the mode back off the screen after each press, until it's the one asked for (`remote/agent_mode.rs`). Refused without a key pressed while Claude asks something or shows a panel, where ⇧⇥ is an answer, and for `"dontAsk"` and `"bypassPermissions"`. When Claude has no such mode it ends on the one it was in. The modes on the way are on for a moment each, as when a person presses ⇧⇥. Runs off the read loop and can take a second or two; `error` is a sentence to show |

#### An agent's model

Only when `features` has `"chatModel"`. The model and level a Claude Code or Codex tab runs
on, with what the desktop's model menu lists for it. The window that owns the tab answers
both, reading and switching the agent as that menu does (`src/chatModelRemote.ts`).

**ChatModel**: `{ "cli": "claude"|"codex", "model": "fable", "label": "Fable 5.2", "effort": "high", "effortLabel": "High", "models": [{ "value": "…", "label": "…" }…], "more": […], "efforts": […] }`
— `model` and `effort` are `""` while the agent hasn't said ("Not reported yet"). `models`
are the ones the menu leads with, `more` the ones it folds under More models, and `efforts`
the levels of the model that runs, Claude's Ultracode among them. Ask as the chat opens and
as its agent starts or ends a turn; nothing is pushed. The chat's "…" menu has Model under
Mode: off while a switch is on its way, while the agent asks something, and for Codex while
it works, which opens its model picker only between turns.

| Request | Reply |
|---|---|
| `{ "t": "chatModel", "project": "<name>", "terminalId": "<id>", "reqId"?: <any> }` | `{ "t": "chatModel", "ok": true, "model": ChatModel, "reqId": <any> }` / `{ "t": "chatModel", "ok": false, "error": "…", "reqId": <any> }` — refused where no Claude Code or Codex runs, which leaves the row out; an empty `error` means the Mac couldn't tell, and the phone keeps what it shows |
| `{ "t": "setChatModel", "project": "<name>", "terminalId": "<id>", "model": "<value>", "effort": "<value>", "reqId"?: <any> }` | the same under `"setChatModel"`, with what runs after the switch. One of `model` and `effort`, the other `""`. Another model keeps the level when it takes it; `"ultracode"` while it's on turns it off. It counts from the next prompt. Codex keeps the pick as its default for new sessions. Can take a few seconds; `error` is a sentence to show |

#### Undoing an agent's turn

Only when `features` has `"undoTurn"`. lpm saves the files of an agent tab's Git
folder as each turn starts and ends, for every agent (`agent_checkpoint.rs`), so
a turn can be undone from the phone as from the desktop. Undoing takes back
only that turn's changes, so later turns and other agents' edits stay; when its
files were changed again since, only every file going back to before the turn
can (`whole`), which takes later turns' changes too. Either way the Mac saves
the files first, so the undo itself can be undone. Ignored files, and new files
over 5 MB, are never saved or put back; HEAD, branches and the Git index are
never touched. Every reply runs off the read loop; `error` is a sentence to show.

| Request | Reply |
|---|---|
| `{ "t": "undoTurns", "terminalId": "<id>", "reqId"?: <any> }` | `{ "t": "undoTurns", "ok": true, "turns": [{ "id": "<checkpoint>", "at": <epoch ms>, "files"?: N }…], "reqId": <any> }` — the tab's turns lpm can undo, newest first, at most 20: `at` is when the turn started, `files` how many it changed (left out while it runs). For a tab with no chat to show the undo under each turn |
| `{ "t": "undoTurnPlan", "checkpoint": "<id>", "paths"?: ["<file>"…], "since"?: true, "reqId"?: <any> }` | `{ "t": "undoTurnPlan", "ok": true, "plan": { "files": N, "applies": bool, "later": N, "headMoved": bool, "others": bool, "covered": bool, "uncovered"?: ["<name>"…], "list"?: [UndoFile…], "since"?: true }, "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — what undoing would do, asked before the confirm: `applies` is false when the turn's changes can't come off alone, `later` the turns since that changed files too, `files` how many files undoing changes (with `applies` false, the later turns' too) and `list` the first six of them, left out by a Mac that predates it: **UndoFile** is `{ "path", "added": N, "removed": N, "created"?: true, "deleted"?: true, "from"?: "<path>" }`, `path` from the repository's top and the rest what the turn did to it, `from` the name it had before the turn renamed it, for one file undone alone, `headMoved` that commits were made since, `others` that another tab's agent worked in the folder since, `covered` that lpm keeps every one of `paths` (true without them), the files the turn's `"edit"` entries name, and `uncovered` the names of those it doesn't, such as an ignored `.env`. With `since` it's of every turn the tab's chat took from this one on, as a rewind goes back over, and the plan says `since` too; a Mac that predates it answers for the one turn. A turn already undone gives an `error`, "This turn's files are already back to how they were before it.", but with `since` |
| `{ "t": "undoTurn", "terminalId": "<id>", "checkpoint": "<id>", "whole": bool, "reqId"?: <any> }` | `{ "t": "undoTurn", "ok": true, "undo": "<id>", "reqId": <any> }` / `{ …, "ok": false, "error": "…", "conflict"?: true }` — `whole` false takes back the turn's changes alone, true puts every file back as it was before it. `conflict` means its files were changed again since (send again with `whole`, after asking). Refused while the tab's agent is working ("Wait for the agent to finish."), and for a turn already undone, as its plan is. The prompt loses its `checkpoint` in the next `conversation` frame, as far back as the watch's list or `conversationKept` goes, and names the turn's files in `undoneFiles` |
| `{ "t": "undoTurnRedo", "terminalId": "<id>", "undo": "<id>", "reqId"?: <any> }` | `{ "t": "undoTurnRedo", "ok": true, "reqId": <any> }` / `{ …, "ok": false, "error": "…" }` — the toast's Undo: what the undo changed goes back as it was before it, on top of what's there now, so anything changed since stays. The turn's `checkpoint` comes back, and its files leave `undoneFiles`. When those same files were changed again since, nothing is touched and `error` is "Files this undo changed were changed again since, so they can't be brought back." |
| `{ "t": "undoFilePlan", "terminalId": "<id>", "checkpoint": "<id>", "path": "<file>", "reqId"?: <any> }` | `{ "t": "undoFilePlan", "ok": true, "plan": { … }, "reqId": <any> }` / `{ …, "ok": false, "error": "…", "conflict"?: true }` — only when `features` has `"undoFile"`: the same plan for one file of the turn, `path` as the turn's `"edit"` entries name it, with that file alone in `list`. `error` when it can't be taken back alone, such as "This file was changed again since, so this turn's changes to it can't be taken back alone." |
| `{ "t": "undoFile", "terminalId": "<id>", "checkpoint": "<id>", "path": "<file>", "reqId"?: <any> }` | as `undoTurn` — takes back only the lines the turn changed in that file. The turn keeps its `checkpoint` for its other files, and its prompt says the file in `undoneFiles`, until its last file is taken back. `undoTurnRedo` with its `undo` brings the file back |

The phone shows "Undo this turn" as an icon (arrow curving back, like SF Symbol
`arrow.uturn.backward`) on a finished turn's reply line, right after its
buttons (Copy, Read aloud, Quote, More) and before the turn's details, in their
muted color, when the turn's prompt has `checkpoint`; under a turn with no reply it's a small text button "Undo this
turn" under the changed files; on a turn the person stopped, the recap's row has
it beside "Continue", but where a Claude Code tab has "Undo Edits…" there, which
rewinds as above, that's the only one. While the tab's agent works it shows dimmed, and
a tap says "Wait for the agent to finish". A tap sends `undoTurnPlan`, then
asks, `paths` being the files the turn's `"edit"` entries name:

- `applies`: title "Undo this turn?", text "5 files go back to how they were
  before “<the prompt's first line, cut at 60 characters>”. lpm keeps a copy, so
  you can bring it back." ("1 file goes back to how it was before …"), buttons
  "Cancel" and "Undo turn".
- not `applies`: title "Rewind files to before this turn?", text "Files this turn
  changed were changed again since, so it can't be undone alone. Every file goes
  back to how it was before “…”. lpm keeps a copy, so you can bring it back.",
  then "N later turns changed files too. Their changes go as well." ("1 later
  turn changed files too. Its changes go as well.") when `later` > 0; buttons
  "Cancel" and "Rewind files", the latter destructive.
- Then, when `others`: "Another agent has worked in this folder since. Its
  changes stay." ("Its changes go too." when not `applies`), for `uncovered` "lpm
  has no copy of .env, so it stays as it is." ("… of .env and debug.log, so they stay
  as they are.", "… of .env, debug.log and 2 more, so they stay as they are."), and
  when `headMoved`: "Commits made since stay on the branch."
- Under the text, a row for each file in `list`: its name in the monospaced font
  (the path where two names are the same), then "Deleted" in red for one the agent
  `created`, "Restored" in green for one it `deleted`, else its +N −M; and "and 4
  more files" for those past the list.

On yes it sends `undoTurn` with `whole` = not `applies`, then shows a toast
"Turn undone" ("Files rewound" for `whole`) with "Undo", which sends
`undoTurnRedo` and on `ok` says "Files are back", and "Tell the agent", which
puts "I undid the changes from the turn starting
“<first line>”." in the composer. A toast goes after 6 seconds, 10 with "Undo", with
its tab off screen too.

With `"undoFile"` each file on the turn's list of changed files offers the same for
itself ("Undo this file"), dimmed while the agent works. A tap sends `undoFilePlan`,
whose `error` shows as "Couldn't undo app.css" with the reason, then asks "Undo this
file?": "app.css goes back to how it was before “…”. The turn's other files stay as they
are. lpm keeps a copy, so you can bring it back." ("app.css wasn't there before “…”, so
it's deleted. lpm keeps a copy, so you can bring it back." for one it `created`;
"basket.py goes back to being cart.py, as it was before “…”. The turn's other files stay
as they are. lpm keeps a copy, so you can bring it back." for one with `from`, whose old
name takes its folder when only that changed), with "Undo file". The toast says "app.css undone", and "Tell the agent" writes "I undid the
changes to app.css from the turn starting “<first line>”.".

For a tab whose agent has no chat, the tab's
menu has "Undo last turn…", which lists `undoTurns` as "Started 5m ago" with
"3 files" ("Still working" without `files`) beside it, under the title "Undo a
turn" and "Pick a turn to take back what it changed."; with none: "lpm has no
turns of this agent to undo. It saves the files as each turn starts, in a Git
repository." Picking one asks and undoes as above, its toast offering only "Undo".

#### Claude Code's status

Only when `features` has `"agentStatus"`. `/status` sent from a Claude Code
tab's chat shows what Claude's own status panel says, as the desktop's chat
does, rather than opening the panel in the terminal. The Mac types `/status`,
reads the panel off the screen to its end (`agent_status_screen.rs`,
`statusScreen.ts`) and closes it with Esc, which closes only the panel, so it
works while Claude is at work too.

| Request | Reply |
|---|---|
| `{ "t": "agentStatus", "project": "<name>", "terminalId": "<id>", "reqId"?: <any> }` | `{ "t": "agentStatus", "ok": true, "groups": [{ "title"?: "…", "rows": [{ "label": "…", "value": "…" }] }], "reqId": <any> }` / `{ "t": "agentStatus", "ok": false, "error": "…", "reqId": <any> }` — the panel's Status tab in its groups, top to bottom: "Version", "Session ID", "cwd", "Model" and so on, each value whole again where the screen wrapped it. A row with an empty `label` is a line of its own, such as a warning under "System diagnostics". Refused unless the tab runs Claude Code with its input box up and empty: typed after a draft there, `/status` would go out in a prompt. Takes a second or two; `error` is a sentence to show the user |

`/rewind` sent from the chat needs nothing more: the phone lists the prompts
Claude can go back to, newest first and leaving out Claude's own `/` commands,
which its list doesn't hold, and the one picked goes back as "Rewind to Here"
does, with `rewindAgent`.

#### Live Activity

Only when `features` has `"liveActivity"`. A phone can show the agents at work on
a Mac while it is locked: an iPhone as a Live Activity (Lock Screen and Dynamic
Island), an Android phone as an ongoing notification. The phone starts it itself
while it shows that Mac and keeps it current from the live connection; from the
moment its app leaves the screen the Mac takes over and sends every change as a
push, until nothing is at work. It needn't have been open at all: an Android
phone posts its card from the Mac's first push, and when `features` also has
`"liveActivityStart"` the Mac starts an iPhone's Live Activity itself, through the
push-to-start token the phone registered (iOS 17.2 and later), as soon as an agent
is at work with none up.

| Request | Reply |
|---|---|
| `{ "t": "liveActivity", "on": bool, "token"?: "<hex>", "startToken"?: "<hex>", "dismissed"?: true, "env"?: "production"\|"sandbox" }` | `{ "t": "liveActivity", "ok": bool }` — turns live updates on or off for this device; persisted on its record in `remote.json` (`live_updates`, and for an iPhone `live_token`, `live_start_token` / `live_env`). An APNs device names the Live Activity's own push token (hex, ≤200 characters) and its environment, and sends it again whenever the activity's token changes or a new activity starts; an FCM device sends no token — its updates go to its push token. `on: false` clears it all. `ok` is false for a missing or malformed APNs token, an unknown device, or a registration that couldn't be saved. **With `"liveActivityStart"`:** `startToken` is the iPhone's push-to-start token (`Activity.pushToStartTokenUpdates`), sent on every reconnect and whenever it changes, and to every saved Mac in the push sweep right after `apnsToken` (or `on: false` there once Lock Screen agents are off); a frame may name it alone, which keeps the activity token the Mac holds. `dismissed: true` says the Live Activity was swiped away: the Mac drops its activity token and starts no other until nothing is at work. Send `startToken` and `dismissed` only to a Mac with that feature: an older one reads a frame without `token` as a malformed one |

**When the Mac sends.** On every agent status change (coalesced over ~0.8 s) and
when a phone reports `presence` `active: false`, to every device with live
updates on whose app is not on screen for this Mac — skipping a device whose
last update said the same, unless `features` has `"liveActivityRefresh"` and that
was over 4 minutes ago with agents still at work: then it is said again, so the
card knows the Mac is still there. The plaintext, sealed under the device's push key
exactly like an alert:
```
{ "serverId": "<uuid>", "ts": <unix millis>, "live": bool, "staleAt"?: <unix millis>, "waiting": N, "working": N,
  "agents": [ { "project": "<name>", "projectLabel": "<display name>", "terminal": "<tab label>", "terminalId": "<id>", "key": "<status key>", "agent": "claude"|"codex"|"gemini"|"cursor"|"opencode"|"omp", "state": "Waiting"|"Running"|"Done"|"Error", "since": <ms>, "turnStart": <ms|0>, "endedAt": <ms|0>, "dialog"?: { … } }… ] }
```
`agents` holds at most four, most urgent first: every `Waiting`, the longest wait
first, then every `Running`, then `Done` / `Error` from the last 30 minutes, newest
first within each. `waiting` and `working` count all of them. `since` is when the state
began, `turnStart` when the turn did (0 when unseen), `endedAt` when it ended.
The first agent carries `dialog` while it is a `Waiting` that a Waiting alert
would offer Allow and Deny for and the Mac could read its prompt off the screen —
the same object and the same rules as that alert's `dialog` (Answering from a
notification), `always` and the `… N more lines` that ends `details` included. The
phone shows Allow and Deny under it, and "Don't ask again" between them when the dialog has `always`, each needing the
phone unlocked, and sends them as `answerAgent` with that agent's `terminalId`,
`key`, `since` as `ts`, the dialog's `id` as `dialog` for both, and for Allow its
`allowKey` (for "Don't ask again", `always` and `always.key`); the Mac's next update takes them
away once the agent moves on.
`staleAt`, 10 minutes after `ts` and only with `live: true`, is when the snapshot
stops being true without another: the phone dims the card, says "Last heard at
9:12" with the time of `ts`, and takes Allow and Deny away. A Mac without
`"liveActivityRefresh"` sends neither `staleAt` nor a repeat, and its card never
goes out of date.
`live: false` means nothing is at work any more: that update **ends** the
activity, left up for 15 minutes — or taken down at once when `agents` is empty,
so no blank card stays up — and the Mac forgets an iPhone's activity token
(the phone registers the next activity it starts).

**When the Mac starts one.** An iPhone with live updates on, a `startToken`, no
activity token held and its app not on screen for this Mac gets a `start` when an
update would say `live: true`: the same sealed plaintext, sent to the push-to-start
token. The system then wakes the app, which registers the new activity's token
with this Mac, over the live connection when it's up and a short connection
otherwise; from then on it's kept current like any other. Until that token
arrives, for at most eight hours, the Mac starts no other for that phone. The
activity's `serverId` attribute is the Mac's id and its `macName` is empty, so
nothing readable about the Mac crosses the relay: the widget shows the name the
phone last saw.

**Relay contract.** The desktop POSTs:
```
{ "token": "<activity token>", "env": "production"|"sandbox", "blob": "<base64>", "type": "liveactivity", "event": "update"|"end", "urgent": bool, "staleAt"?: <unix seconds>, "dismissAt"?: <unix seconds> }
{ "token": "<push-to-start token>", "env": "production"|"sandbox", "blob": "<base64>", "type": "liveactivity", "event": "start", "urgent": true, "staleAt"?: <unix seconds>, "serverId": "<uuid>" }
{ "platform": "fcm", "token": "<FCM token>", "blob": "<base64>", "type": "liveactivity", "event": "update"|"end", "urgent": bool }
```
`urgent` is true when more agents wait on the user than in the last update, and
on `end`. For APNs the relay sends a `liveactivity` push to the topic
`<APNS_TOPIC>.push-type.liveactivity`, priority 10 when `urgent` and 5
otherwise, expiring after an hour, with the content state still sealed — the
phone's widget opens `blob` itself:
```
{ "aps": { "timestamp": <unix seconds>, "event": "update"|"end", "content-state": { "blob": "<base64>" }, "stale-date"?: <staleAt>, "dismissal-date"?: <dismissAt> } }
```
`stale-date` is when iOS draws the card again as out of date.
A `start` (APNs only; `serverId` is 1–64 letters, digits and dashes) adds what
ActivityKit needs to create the activity, and the alert it requires, which says
nothing about the Mac:
```
{ "aps": { "timestamp": <unix seconds>, "event": "start", "content-state": { "blob": "<base64>" }, "stale-date"?: <staleAt>, "attributes-type": "AgentActivityAttributes", "attributes": { "serverId": "<serverId>", "macName": "" }, "alert": { "title": "lpm", "body": "Agents at work" } } }
```
For FCM it is a data message `{ "blob", "type": "liveactivity", "event" }` at
`HIGH` priority when `urgent`, `NORMAL` otherwise, with a one-hour `ttl`. A `410`
retires the activity token or the push-to-start token (APNs) or the push token
(FCM).

### Server-initiated pushes (desktop → phone)

| Frame | Meaning |
|---|---|
| `{ "t": "o", "id": "<termId>", "d": "<utf-8 chunk>", "off": <streamOffset> }` | Terminal output. Feed straight into the terminal emulator. `off` is the terminal's byte-stream position **after** this chunk: drop a chunk whose `off` a seed already covered (seed and output share one socket, so they overlap), and when `off` minus the chunk's UTF-8 length runs past the offset already applied, output was dropped in transit — re-`sub` with `from` to fetch the gap instead of applying the chunk. While a connection has said `presence` `active: false` with `hold: true`, the Mac holds its output (without `hold` it keeps sending: Android up to 1.101 could say it left while still on screen): on `active: true` it sends what was missed as one `o` frame before anything newer (an empty one at the current offset, to ask for a replay, once that scrolled out of the ring), at 256 KiB behind it sends what's missed so far, and it sends what's held before an `exit`. A connection's `conversationWatch` and `serviceLogsWatch` read nothing while it's away and send what changed on return, and its `gitWatch` sends one `git-changed` then for a tree that changed meanwhile. |
| `{ "t": "exit", "id": "<termId>", "code": N, "gone": true? }` | The terminal's process exited. Also the reply to a `sub` for a terminal the Mac no longer has — it exited (a dropped `exit` frame) or lpm restarted since — with `code: -1, gone: true` and no seed. Keep the last output on screen but stop sending input; opening the terminal again re-asks. |
| `{ "t": "projects-changed" }` | A project started/stopped/renamed. Re-request `projects`. |
| `{ "t": "copySetupMore", "project": "<name>" }` | A copy's setup printed more, said once after each `copySetupOutput` answered. A phone with that output on screen asks for it again. |
| `{ "t": "sidebar-changed" }` | The sidebar's folders, order or pins changed — on the Mac, from another phone, or in its files. Re-request `sidebar`. Older desktops never push it. |
| `{ "t": "terminals", "project": "<name>", "terminals": [Terminal…] }` | The project's tabs changed on the Mac — one opened, closed, finished, renamed, pinned, given an icon or moved, from the Mac, this phone or a paired Mac. The same frame as the `terminals` reply: replace the project's list. Sent to every phone, whether or not it is showing the project. Older desktops never push it, so keep re-requesting after your own tab ops. |
| `{ "t": "status-changed", "project": "<name>" }` | A status badge changed (e.g. an agent is now Waiting). Re-request `status`. |
| `{ "t": "jobs-changed" }` | An automation started, stopped, or completed — or its read watermark moved, from this phone or the desktop. Re-request `jobs` and any open history/live output. |
| `{ "t": "git-changed", "project": "<name>" }` | The watched project's working tree changed (sent only to a connection that issued `gitWatch` for it, debounced ~400ms after the last change). Carries no payload — re-request `git` and any open `gitDiff`s to refresh the review screen. |
| `{ "t": "control", "id": "<termId>", "owner": ControlOwner\|null }` | The terminal's control owner changed. If `owner` is not this phone, show the "take control" placeholder and stop driving size; if it is (or `null`), render live. |
| `{ "t": "size", "id": "<termId>", "cols": N, "rows": N }` | A subscribed terminal's PTY changed size, whoever sized it. A phone that isn't driving the size (it shows the terminal as a chat, or doesn't own it) keeps its own copy of the screen at this size, starting from the seed's `cols`/`rows`: drawn at any other, an agent's cursor moves land on the wrong rows and its input box can't be read. A Mac that predates it never sends one |
| `{ "t": "memory-changed", "project": "<owner name>" }` | A session-memory file changed on disk — usually an agent CLI writing through the lpm-memory skill while the Memory screen is open (FSEvents, ~500ms settle). `project` is the **owner** folder name, which for a duplicate is its original: refresh when it matches either the project you are showing or the owner you learned from that project's `dir`. Notes have no equivalent push. |
| `{ "t": "lpmCommandsChanged", "project": "<name>"\|"" }` | An lpm command or folder changed: saved on the Mac, on another phone or a paired Mac. `""` is a change to the global list only. Re-request `lpmCommands` for the project you are showing. Only from a Mac whose `features` has `"lpmCommands"`. |
| `{ "t": "limits-changed", "limits": AgentLimits, "claudeEnabled": bool, "now": unix MILLIS }` | A tool reported new plan usage. Carries the full snapshot — apply it directly, **do not re-request** `limits`. Sent only on a meaningful change (a re-report of identical numbers is suppressed on the Mac). `now` is the Mac's clock at send time, as on the `limits` reply: re-measure the offset from every push, since the phone may have been asleep — or the Mac's clock corrected — since the last one. |
| `{ "t": "generateRequests", "requests": [GenerateRequest…] }` | The `lpm generate` requests waiting for a yes changed. Replace the list. Only from a Mac whose `features` has `"generateApproval"`. |
| `{ "t": "signinRequests", "requests": [SignInRequest…] }` | The `lpm signin` requests waiting on the person changed, or one moved on to another stage. Replace the list. Only from a Mac whose `features` has `"signinApproval"`. |
| `{ "t": "limitReminders", "reminders": [LimitReminder…] }` | A limit reminder was set, cleared or fired, from the desktop or any phone. Replace the list. Only from a Mac whose `features` has `"limitReminders"`. |
| `{ "t": "terminalRun" … }`, `{ "t": "tellWhens" … }`, `{ "t": "tellWhenDone" … }` | What runs in a terminal this phone has open, what it waits on, and the news when that's over. See [Tell me when it finishes](#tell-me-when-it-finishes). Only from a Mac whose `features` has `"tellWhen"`. |
| `{ "t": "composerDraft", "id": "<termId>", "text": "…", "rev": N, "origin": "mac"\|"<deviceId>", "todo"?: "<id>" }` | The terminal composer's active-input text changed on another surface. Apply it to that terminal's composer input (see composer draft sync below). `origin` is `"mac"` for a desktop-typed draft, else the deviceId of the phone that sent it — drop the frame when `origin` is your own deviceId (your echo). `rev` is monotonic; drop a frame whose `rev` is ≤ the last one applied for this terminal. |
| `{ "t": "updateProgress", "phase": "checking"\|"downloading"\|"installing"\|"idle", "progress": N }` | A step of an lpm install on the Mac, whoever started it. See [Updating lpm](#updating-lpm). |
| `{ "t": "updateScheduled", "scheduled": { "version", "stable", "waiting" }\|null }` | The install waiting for work to finish changed: asked for, what it waits for moved on, or it started or was called off (null). See [Updating lpm](#updating-lpm). |
| `{ "t": "openTab", "project": "<name>", "id": "<termId>" }` | The desktop's tab menu › **Open on <phone>** picked this phone: open that tab, as a tapped notification for it would. Sent only to the phone it names, and only while its app is on screen; otherwise the Mac sends the `openTab` push instead. See [Show on the Mac, open on the phone](#show-on-the-mac-open-on-the-phone). Only from a Mac whose `features` has `"revealTab"`. |
| `{ "t": "keepAwake", "state": KeepAwake }` | Keep awake changed on the Mac. See [Keep awake](#keep-awake). Only from a Mac whose `features` has `"keepAwake"`. |
| `{ "t": "power", "state": MacPower }` | Lock or sleep changed on the Mac. See [Lock or sleep](#lock-or-sleep). Only from a Mac whose `features` has `"power"`. |
| `{ "t": "bye", "reason": "sleep"\|"quit"\|"off", "at": unix MILLIS }` | The desktop is about to close this connection on purpose: the machine is going to sleep (macOS and Windows), lpm is quitting, or remote control was turned off. Sent just before the socket closes — for `sleep`, just before the machine sleeps, so the socket may stay open until the phone notices it went quiet. Remember it per machine until the next `ready`, and say so ("asleep since 11:42 PM", "lpm was closed") instead of reporting the drop as a network problem; keep reconnecting as usual. Older desktops never send it. |

## Data shapes

**ProjectInfo** — an opaque JSON object; the fields the phone uses:
```
name: string            // stable id (the project file name)
label: string           // display name
about?: string          // a few lines on what the project is for, with links to its ticket or thread; absent when
                        // none is set. The phone names each link from its URL alone and shows up to three as site
                        // icons after the name (`linkIcon`), "+N" for the rest
running: bool
services: [ { name, cmd, cwd, port, configPort?, portConflict, env } ]   // running services. `port` is the one
                          // this project runs it on; `configPort` is present only in a copy whose ports moved
                          // (`copyPorts` below) and is the port as the config writes it, the one an edit saves
                          // Each also has `restart: bool`, whether it starts again when it crashes (absent from a
                          // desktop that can't do that). One that ended has `exited: true` and `exitCode`; a crashed
                          // one the desktop is about to start again has `restarting: { at: unix MILLIS, wait: SECONDS,
                          // try, of }` (the try that comes next, out of how many), and one it stopped trying for has
                          // `gaveUpAfter: N`, the tries it made. `stopRestarting` leaves it down, `restartService`
                          // starts it now
allServices: [ … ]        // every declared service, with `restart` too
profiles: [ { name, services } ]
activeProfile: string
lastProfile?: string      // the profile it last started with, which Start runs again; "" when none was picked yet or
                          // it's gone. Absent from an older desktop
statusEntries: [StatusEntry]
seenEntries?: [StatusEntry] // finished agents already seen, each with `seenAt`; absent from a Mac without "agentArchive"
scheduledPanes?: [string] // terminals whose agent has something scheduled and will start by itself (Claude's /loop); the
                          // desktop's "Close idle agents" leaves them alone. A finished agent among them reads
                          // "Scheduled", with a clock, where its check goes. Absent when none is
isRemote: bool
sshHost?: string          // the server an SSH project runs on, as its config names it: an address, an SSH alias, or
                          // either as `user@host`. The phone shows "SSH · host" beside the project's name, without
                          // the user. Absent: not an SSH project
unfinishedSync?: { from: string, state: "arriving"|"waiting"|"stopped", why?: string }
                          // a synced copy of a project on another computer (`from`, as the desktop's sidebar names
                          // it) whose first sync isn't through, so files are missing. `waiting`: it goes on once that
                          // computer is connected. `stopped`: it won't go on by itself, `why` is the reason as a
                          // sentence. Read a state you don't know as `arriving`. The phone only marks it: finishing
                          // or cancelling is done on the desktop. Absent: a whole project, or a desktop that predates
                          // it. Never on a machine's own projects in `machines`. A change comes as `projects-changed`
parentName: string        // the project this is a duplicate of; empty for originals — the phone offers Remove only when set
worktree: bool            // a duplicate made as a linked git worktree rather than a folder copy
worktreeBranch?: string   // the branch lpm made for a worktree started from an issue, deleted with it. Absent for any
                          // other worktree, whose branch is `lpm/<name>` (projects_crud.rs worktree_branch_name)
autoPull?: bool           // the project's own auto pull choice; present only when its YAML sets one. Absent follows
                          // the parent (for a duplicate or worktree) or the Mac's `autoPullMode` (see `projects`)
copyPorts?: N             // present when each copy runs on its own ports: how far apart they sit (100 by default).
                          // On the original and on each of its duplicates and worktrees. Absent: copies share the
                          // original's ports, so only one runs at a time. Set with `setCopyPorts`
portOffset?: N            // on a copy with its own ports: how far its ports moved (copy 2 at a step of 100: 200)
claudeAccount?: string    // the one Claude account new sessions always use; "" is the main login only. Present only
                          // when the project's YAML sets it, and it outranks claudeAccounts
claudeAccounts?: [string] // the project's own ordered list to take turns on. [] on a duplicate means the main
                          // accounts rather than its parent's choice. Neither key: an original uses the main
                          // accounts, a duplicate follows its parent's keys
codexAccount?: string     // the Codex account new sessions use; "" is the main login, and so is an account that
                          // was removed. Present only when the project's YAML sets it. Absent: a duplicate
                          // follows its parent's key, anything else uses the main login
workStatus?: { state: "in_progress"|"blocked"|"done"|"custom", label?: string, emoji?: string, note?: string, since: unix MILLIS }
                          // a status the person set on the project ("what I want done with it"), unlike
                          // statusEntries, which is what the agent is doing. A custom one carries its own label
                          // and emoji so the row still reads on a Mac whose palette differs; a built-in one has
                          // neither. Absent when the project has no status. `since` is 0 when unknown
actions: [ActionInfo]     // recursive: { name (composite parent:child), label, emoji, cmd, type, display, layer?, position?, children[] … }
                          // `display` is header (also "" or "button"), footer, menu, or the name of a zone; `layer` picks
                          // the zone's layer (absent or unknown: its first). A display naming no zone shows in the header.
                          // `position` orders a row's buttons and zones together: positioned first, then by name.
                          // `label` is what the button shows, already rendered: a label with variables
                          // ({{git.branch}}, {{git.tag}}, {{git.tagAge}}, {{git.nextPatch}}, {{project}}) or
                          // $(command)s arrives as today's text, and `configLabel` then carries the label as
                          // written (absent when the two match). `emoji` renders the same way (its first word),
                          // with `configEmoji` as written, present (even "") whenever the emoji was rendered; a
                          // rendered-empty emoji is absent. The same holds for `inputs[].label` and
                          // `inputs[].options[].label`, each with its own `configLabel`. The Mac emits
                          // `projects-changed` when a rendered label moves (a new tag or branch, new command
                          // output, an age ticking over), so the phone redraws by refetching `projects`.
                          // An `emoji` of `✻`, `◆`, `✦` or `▣` (trimmed) is drawn as the claude, codex, gemini or
                          // opencode mark by clients that can, and shown as-is otherwise (a Terminal's `emoji` too).
                          // Editors read `actionBody`, which keeps the templates, and `labelRefresh`/`labelRefreshOnHover`/
                          // `labelRefreshOnChange` ride along as unmanaged keys (the Mac watches files itself). `labelRefreshOnHover: true` asks a pointer-driven client to
                          // rerun the action's commands when hovered; the phone has no hover and ignores it
                          // The `labelSvg` the desktop draws on a button isn't sent: phones show `label`, which stays
                          // the button's name.
                          // Two things in a repo's `.lpm.yml` wait until they're allowed on the computer, and the
                          // action is sent as it runs until then: a shortcut (`shortcut` is absent and `configShortcut`
                          // holds it as written) and an entry that changes an action of the user's own
                          // (`repoWaits: true`; the fields are the user's, and `actionBody`, `saveAction` and
                          // `deleteAction` leave the repo's file out).
                          // `popup?: { format, title?, width, height, problem? }` — the action has a popup card (see
                          // [Action popups](#action-popups)): `format` is the config's format key ("html" today),
                          // `width`×`height` the page's size in points, `title` the card's heading when set (else
                          // the action's label). `problem` is why the config can't make a popup (no format key, two of
                          // them, a value of the wrong shape); show it in place of the page. A `format` the client
                          // doesn't know reads as "needs a newer lpm Link"
                          // `app?: { format, title?, problem? }` — the action opens a page instead of running a
                          // command (see [Action mini apps](#action-mini-apps)); its `type` is then "app" and its `cmd` unused
zones: [ZoneInfo]         // framed groups of buttons in the header or footer row, sorted by position:
                          // { name, label, rows: 1…3, display: "header"|"footer", position?, layers?: [{ name, label?,
                          //   position? }], collapsed?: bool, source: "project"|"repo"|"global" }. Placement only: an
                          // action joins one with `display: <name>`. `rows` is the zone's height in buttons, filled
                          // top to bottom and then across. With `layers`, the zone shows one layer at a time;
                          // `collapsed` folds it into one button. `source` is the file that declares it
repoConfigError?: { error: string, actions: bool }
                          // why the repo's .lpm.yml (the shared file) doesn't load; absent while it does. It then
                          // counts as empty: its services and profiles are missing, and its actions too unless
                          // `actions` says the file still gives them. The phone says so at the top of the project
                          // and of its Configuration, with the way to the file (`readConfig`, layer "repo")
folderGone?: string       // where the project's folder was, `~` for the home, while it isn't there: moved or deleted
                          // outside lpm. Absent while it's in place, for an SSH project, and from an older Mac. Nothing
                          // starts in it (the Mac refuses), so the phone says so at the top of the project and offers no
                          // Start and no new tab. The folder is chosen again on the computer
configError?: string      // why the Mac couldn't parse the project's YAML (the desktop's "Invalid configuration");
                          // services, actions and profiles are then empty. The phone marks the row red, shows the
                          // error with the raw-file editor in place of the project, and offers no Start
```

**ClaudeAccount** (from `claudeAccounts`):
```
id: string          // "default" is the main login; any other id is an account added on the Mac
label?: string      // the name given on the Mac; absent for a main login that has none, which the phone calls
                    // "Main login"
signedIn: bool
email: string       // "" when unknown
plan: string        // "max" | "pro" | "team" | "enterprise" | "" when unknown. Only max and pro take turns
                    // without being in `switching.allowed`
planLabel: string   // "Max 20x", "Pro", … for display
confirmed: bool     // confirmed as the person's own; needed before it takes turns in a list
sameAs?: string     // the earlier account (main login first) signed in as the same Claude account, after a
                    // /login inside this one picked it: its usage shows on that account's card, and a menu row
                    // says "Same login as <that account>". OMITTED otherwise
```

**CodexAccount** (from `codexAccounts`):
```
id: string          // "default" is the main login; any other id is an account added on the Mac
label?: string      // the name given on the Mac; absent for a main login that has none, which the phone calls
                    // "Main login"
signedIn: bool
email: string       // "" when unknown, or for an API key
plan: string        // "Plus", "Pro", "Business", "API key", … for display; "" when unknown
sameAs?: string     // the earlier account (main login first) signed in as the same ChatGPT account and workspace:
                    // its usage shows on that account's card. OMITTED otherwise
```

**ClaudeSwitching** (from `claudeAccounts`):
```
enabled: bool        // Settings › Accounts & usage › Claude › Switch accounts automatically
active: bool         // switching actually runs: on, confirmed, and possible on this Mac
paused: "hold"|"readings"|null   // why switching is paused, when it is
allowed: [string]    // team and work seats allowed to take turns
maxMembers: N        // the longest list a project or the main accounts can hold (3)
pools: [ { project: string|null, members: [string], current: string|null } ]
                     // each pool's account for new sessions: project null is the main accounts, a name is
                     // that project's own list (copies that follow it share it). `members` are the pool's
                     // account ids in order; absent from older Macs. The projects list's usage rows tag the
                     // main accounts' `current` "in use" and, while switching is active, its other members "pool"
```

**SshHost** (from `listSshHosts`) — a `~/.ssh/config` Host alias:
```
name: string          // the Host alias
hostName: string      // HostName (may be empty)
user: string
port: number          // 0 when unset
identityFile: string  // IdentityFile path (may be empty)
```

**ServiceBody** (the `body`/`payload` of `serviceBody`/`saveService`) — a
service's managed fields; a compact `key: cmd` entry reads back as `{ "cmd": … }`:
```
cmd: string           // required
cwd: string?
port: number?
portConflict: string?
env: { <k>: <v> }?
dependsOn: [string]?
restart: string?      // "on-crash" or "never". Sent only when the person moved the switch: left out, the desktop
                      // keeps what the file says. Whether it's on now comes from ProjectInfo's `restart`, which
                      // also counts what a shared layer sets
```

**ActionBody** (the `body`/`payload` of `actionBody`/`saveAction`) — an action's
full mapping. Managed fields the form owns: `label`, `emoji`, `shortcut`, `cmd`,
`cwd`, `type`, `reuse`, `confirm`, `port`, `portConflict`, `display`, `layer`,
`actions` (nested children), `position`. Any other key (`env`, `inputs`, hand-authored) is
**unmanaged** and preserved across an edit. A scalar shorthand entry reads back
as `{ "cmd": … }`. `inputs` is the mapping keyed by input name that the desktop's
action wizard writes — `{ "<key>": { label?, type?: "radio"|"password", required?,
placeholder?, default?, persist?, options?: [value | { label, value }], position? } }`,
never a list. The phone's editor sends it whole, and `{}` once every input is
removed, since a payload that leaves `inputs` out keeps the stored ones.

**JobInfo**:
```
id: string
project: string
valid: bool
source: "project" | "repo" | "global"
label: string
emoji: string
enabled: bool
duplicate: bool
runKind: "action" | "cmd" | "prompt"
description: string       // what it runs: the prompt, the command, or the action name
schedule: { mode: "interval", everySecs: N, everyMaxSecs?, fromMinutes?, untilMinutes?, days? }
        | { mode: "calendar", atMinutes: N, alsoAtMinutes?: [N], days: ["mon"…], untilMinutes?, times?, pickDays?,
            monthDays?: [N], lastDay?, shortMonths?: "last", nth?: "first"…"last", nthOf?: "mon"…|"day"|"weekday",
            onDates?: ["YYYY-MM-DD"] }
        | { mode: "manual" }
        | { mode: "event", on: "ciFailed" | "serviceCrashed" | "agentFinished" | "prReviewed" | "prOpened" | "mailReceived"
                | "issueLabeled" | "issueAssigned",
            branches?: [string], services?: [string], from?: [string],
            search?: string, account?: string, labels?: [string],
            tracker?: "github" | "gitlab" | "linear", team?: string, atMost: "commit" | "day" }
                          // search and account narrow mailReceived: a Gmail search an
                          // email has to match, and the mail account by name or address.
                          // labels are the ones an issue gets for issueLabeled; tracker
                          // (left out: the repository's own) and a Linear team's key
                          // say where issueLabeled and issueAssigned look
                          // started by something that happens, never by the clock:
                          // nextFireAt is null. Older Macs never send it
lastRunAt: unix seconds | null // when the last run started; null for a job that
                          // never ran. Older Macs sent where the schedule counts
                          // from, which making, resuming or unarchiving a job set to now
lastResult: string | null
lastNote: string | null   // what the last run said about itself, ≤400 chars: a failed
                          // run's reason ("The check couldn't run: …") or the head of
                          // its output. Shown after the result on a failed row. Older
                          // Macs omit it
lastDurationSecs: N | null // how long the last run ran, when it was timed
failedStreak: { count: N, workedAt?: unix seconds | null }?
                          // the last N runs (2 or more) failed one after another, and
                          // when it last worked: null when it never has, absent when
                          // this Mac's runs don't go back that far. The chip reads
                          // "Failed 4 times in a row" and the line starts "Last worked …"
quietAt: unix seconds?    // when a run last found nothing on an automation that keeps
                          // such runs out of its history. Later than `lastRunAt`, it
                          // works again whatever `lastResult` says
lastVerified: bool?       // whether the last run passed the job's own check. `false` on
                          // a "completed" run is a failed one on the row: the chip
                          // "Checks failed", Retry, and counted under Failed. Absent
                          // when the run had no check, and from older Macs
lastVerifyCommand: string? // the command that checked it, ≤400 chars: the row's line
                          // starts "<command> failed after the run · <lastNote>"
paused: { until?: unix seconds }? // every automation on this Mac is paused (`pauseJobs`),
                          // until then, or until `resumeJobs` without it. `enabled` is
                          // still each one's own switch, and `runJob` still works.
                          // `nextFireAt` is then the first run after the pause, or null
skips: unix seconds?      // the one run left out while it stays on (`skipJobRun`): ahead,
                          // the row says "Skips tomorrow 02:00" and `nextFireAt` is
                          // the run after it; gone by, it was the last one left out
nextFireAt: unix seconds | null // by this Mac's own clock, also for a job another computer
                          // runs: when that one keeps a different `timeZone` (JobMachine),
                          // the phone works the moment out from `schedule` by that zone
running: bool
runningSince: unix seconds | null
runningStep: "check" | "copy"? // what the run is doing before its own work starts
runningIn: string?        // the copy the run works in
runningInName: string?    // that copy as the app names it
takeOverIn: string?       // set while a Claude run can carry on in a terminal: the
                          // project to send `takeOverJob` for. A shared job's row
                          // stands for every project it runs in. Older Macs omit
                          // these four
liveRuns: [JobLiveRun]?   // each run going now, one per project; absent when none is,
                          // and from older Macs. A page about one project reads its own
                          // run here, not the four above: `stopJob` ends that project's
                          // run, and "Stop all N" sends one for each
holds: [JobCopyHold]?     // the projects where the copy the last run left holds the next
                          // one up, until the copy is removed; `[]` when none is, absent
                          // from older Macs. Held in every project it runs in, by a
                          // copy or a question, the row says "On hold" in place of a
                          // next run. With `holds` there, `lastResult`
                          // "skipped-pending-copy" is past and isn't shown on the row
agent: string?
model: string?
effort: string?
targets: [string]         // the projects this job runs in
archivedTargets: [string]? // the ones of them it is paused in because their project is
                          // archived; absent when none is. A question asked in every
                          // other one holds the job: its row says "On hold until you
                          // answer" in place of a next run
targetCount: number       // targets.length
runningCount: number      // how many of them are running it right now
standalone: bool          // runs outside any project; `targets` is then empty
unread: number            // runs that landed after the automation was last read,
                          // folded across `targets`. 0 = nothing new
unreadIn: [{ project: string, count: N }]? // a shared job's projects that hold them, for
                          // the dots on the page's project switch
memory: { session: string, saved: [{ project: string, at: unixSecs }] }? // the session-memory
                          // session an AI automation's runs read and save, and when a
                          // run last saved it in each project ("" for a standalone
                          // one). Absent when its runs keep none. Under the task, a
                          // line says so and opens the session
ask: JobAsk?              // the question the automation is waiting on the user to
                          // answer, plus `project` (where it waits — the project to
                          // answer in) and `at` (the history entry that asked;
                          // absent while that run is still going). A shared job
                          // carries the first one found across its targets. With
                          // only keyed questions waiting, the first of those
asks: [JobAsk]?           // every question it waits on, `ask` first: the one
                          // without a `key` (which holds the automation's runs
                          // back), then the keyed ones oldest first, each with its
                          // `project`. Absent when nothing waits; older Macs send
                          // only `ask`. Run now is held back only by a question
                          // without a `key`
machines: [JobMachine]?   // the computers that may run it, best first: the first
                          // that's on runs each run. Absent = every computer that
                          // has it runs it (automations from before this field)
anyMachine: bool?         // after `machines`, any other computer that has it and is on
machineId: string?        // this Mac's hostId, alongside `machines`
sendTo: [string]?         // where its results go: "lpm", "telegram" or
                          // "telegram:<chat key>". Absent from older Macs and on
                          // a row that isn't valid
```

**JobLiveRun** — a run going now in one project:
```
project: string
since: unix seconds
stopping: true?          // Stop was pressed and it hasn't ended: "Stopping…", with Stop
                         // greyed out. With `runningStep` "copy" it ends once the project
                         // is copied and nothing starts after it
runningStep, runningIn, runningInName, takeOverIn   // as on the row, for this run
follows: N?              // on a reply: the history entry it follows. Its conversation
                         // shows it at the end until the entry with the same `follows`
                         // is in the history; any other conversation says that another
                         // run is going, and takes no reply until it ends
question: string?        // the message being answered
answerTo: "<ask id>"?    // instead of `question`, when it carries on from an answer
startedBy: string?       // as on JobHistoryEntry
```

**JobCopyHold** — a copy that holds a project's next run up:
```
project: string
copy: string             // the copy's project name, to open or remove
copyName: string         // as the app names it
since: unix seconds?     // when the run that made it ended
```

**JobMachine** — a computer an automation runs on, named as this Mac knows it:
```
id: string               // its hostId
name: string             // "" when this Mac doesn't know it
here: bool               // it is this Mac
timeZone: { name: string, offset: N }?   // only in the `jobs` reply's `machines`:
                         // whose clock its times are. `name` is an IANA zone,
                         // "" when unknown; `offset` is minutes ahead of UTC when
                         // it last said, for when `name` can't be used. Absent
                         // until that computer has said, and from older Macs
```

The `jobs` reply also carries `machines: [JobMachine]`: this Mac first, then
each computer paired with it, either way round — what the editor offers. Config
sync copies an automation to every paired computer; each decides on its own
whether a run is its turn, so a phone sees this Mac's copy of an automation
another computer runs, and its history holds the runs made here.

**JobAsk** — a question an automation run put to the user (`lpm ask`):
```
id: string
askedAt: unix seconds
questions: [{
  id: string
  type: "confirm" | "choice" | "text" | string   // a type the phone doesn't know
                                                 // is answered as text
  text: string
  yes: string?  no: string?      // confirm: button labels (default Yes / No)
  options: [{ label: string, description: string? }]?   // choice
  multiple: bool?                // choice: pick several
  other: bool?                   // choice: also take the user's own words
  multiline: bool?  placeholder: string?                 // text
  optional: bool?
  default: bool | [string] | string?   // used when it expires unanswered
}]
blocking: bool?          // a command run is waiting live; otherwise an agent run
                         // ended its turn and resumes with the answer
key: string?             // asked with `lpm ask --key`: one open question per key,
                         // none holding the automation up. Its answer runs the
                         // automation's `onAnswer` command instead of resuming a
                         // run; a newer question under the key replaces it
expiresAt: unix seconds?
status: "open" | "answered" | "dismissed" | "unanswered" | "replaced" | string
answers: { "<question id>": bool | [string] | string }?
reply: string?           // answered in the user's own words, by a plain reply
answeredAt: unix seconds?
auto: bool?              // nobody answered in time; the defaults were used
```

Project- and repo-layer jobs stay one row per project (each carries its owning
`project` and a single-entry `targets`); a global-layer job collapses to **one**
aggregated row whose `project` is absent and whose `targets` are every project it
covers, with `runningCount` / `targetCount` folded across them.

**JobHistoryEntry**:
```
at: unix seconds
result: string
count: number?
copy: string?
output: string?
durationSecs: number?
costUsd: number?
question: string?
session: string?
resumed: string?
follows: unix seconds?
compacted: bool?
verified: bool?             // the job's `verify` command's verdict for this run.
                            // Absent = the job declares no check, or there was no
                            // live run to check (a run salvaged after the app
                            // closed) — unverified, which is not a pass
verifyOutput: string?       // what that command said, capped and without its colours.
                            // A check that never ended by itself opens with why: it
                            // ran too long, couldn't start, or was ended from outside
verifyCommand: string?      // the command as it ran, which the job may have changed
                            // since. Absent on a run an older Mac made
verifyExitCode: number?     // how it exited; absent when it never ended by itself.
                            // A run whose checks failed shows all three under its
                            // answer, with Copy and, while nothing followed it in an
                            // agent's run, Send to <agent>, which replies with them
asks: [JobAsk]?             // what the run asked the user, with how each ended
answerTo: string?           // the JobAsk id this entry's `question` answered —
                            // the asking entry already shows the answer, so it
                            // isn't repeated as a message
unread: true?               // the run landed after the automation was last read.
                            // Only set on entries that left something to read —
                            // quiet checks, skips and stopped runs never carry it
ranOn: string?              // the computer that made this run, when it wasn't this
                            // Mac: another of the automation's computers ran it
                            // while this one was off
startedBy: string?          // what started the run, when it wasn't its schedule:
                            // "Run by hand", "CI failed on main", "PR #212 opened"
terminalIn: string?         // on a conversation's last entry: it can go on in a terminal
                            // (`continueJobRun`), in this project or copy
onAnswer: true?             // the automation's `onAnswer` command, run for the
                            // keyed question in `asks` once it was answered.
                            // Reads "Answered", or "Answer didn't go through" when
                            // `result` isn't "completed". Never unread when it
                            // worked: the user answered it themselves
```

**AgentUsageStats** (the `stats` reply) — all token counts are numbers that can reach
the billions:
```
generatedAt: unix millis
days: N                     // the requested period (0 = all time)
sessions: N                 // total agent sessions in the period
totals: TokenUsage          // grand totals
providers: [UsageBreakdown] // key = "claude" | "codex"
projects:  [UsageBreakdown] // key/label = project name; "Removed projects/<folder>" for one no longer in lpm, which the
                            // Stats screen adds up in one "Removed projects" row, listed last
copies:    { "<copy>": "<original>" }   // the projects above that are copies: the screen folds each into its original's
                            // row ("+ 2 copies", which lists them). Absent from older Macs
models:    [UsageBreakdown] // key = model id (drives the cost estimate); fast-mode and long-context usage are separate rows
daily:     [ { date: "YYYY-MM-DD", claudeTokens: N, codexTokens: N, totalTokens: N,
               models: [ { provider, model, tokens: TokenUsage, fast: true?, longContext: true? } ] } ]   // per-day cost estimate
hours:     [ { date: "YYYY-MM-DDTHH", claudeTokens, codexTokens, totalTokens } ]?   // with days = 1: the day by the hour,
                            // on the Mac's clock, which Token activity then charts. Only hours with usage; absent from
                            // older Macs, and from an "all" total when a computer in it sent none
recentSessions: [ { provider, project, model, startedAt: unix millis, lastAt: unix millis, tokens: TokenUsage,
                    models: [ { provider, model, tokens, fast?, longContext? } ]?,   // as in `daily`: the session's cost,
                            // left out ("—") when one of them has no known price
                    machine: "local" | slug? } ]   // machine: only when several computers are added together
sources:   [ { provider, files: N } ]   // history files scanned per provider
```
**WeeklyRecap** (the `weeklyRecap` reply's `recap`):
```
week: "YYYY-MM-DD"          // the Monday it starts, or the month's 1st
period: "week" | "month"    // missing from an older Mac: a week
days: [ { date: "YYYY-MM-DD", agentMs: N, prompts: N, tokens: N } ]   // every day in order: seven from Monday, or the whole month; tokens as Stats' totalTokens (0 from an older Mac)
previousAgentMs: N          // agent time the week or month before (not on the card)
sessions: N                 // agent sessions
projects: [ { name, agentMs } ]   // busiest first
agents:   [ { name, agentMs } ]   // "claude" | "codex" | other agent ids, busiest first
workedRepos: [string]       // the repositories of the projects agents worked in this week
linesAdded: N, linesRemoved: N    // the user's own commits; lockfiles and 5,000+ line file changes left out
missing: [string]?          // paired computers that couldn't add their week: offline, or no answer
```
The card (desktop `weeklyRecapModel.ts` and `WeeklyRecapCard.tsx`, mirrored on both phones, light
theme by default): title "My agents' week" and the week's range ("Oct 19 – 25"), or for a month
"My agents' month" and the month's name and year ("October 2026"); the tokens as
`formatTokenCount` (`2.1B`) at 64 over "tokens read and written by my agents", then the hours as
`formatAgentTime` (`54h 1m`, `3h`, `45m`) at 52 over "of agents working for me" — a week with no
tokens shows the hours at 64 beside their label instead; tiles for prompts, agent sessions and
lines (`+664k` / `−179k`: exact below 10,000, then thousands, then millions to one decimal); one
line naming the agent mix ("Claude 64%, Codex 36%", or "All Claude"); the lpm mark and lpm.cx.
No project is named. Empty (no agent time) shows no card.

**UsageMachine** (the `stats` reply's `machines`: the computers the Stats screen can pick, this Mac first): `{ id: "local" | slug, name, platform: "macos"|"linux"|"windows"|"", headless: bool?, local: bool, connected: bool, totalTokens: N?, error: string? }`. `name` is the computer's own name (show `local` as "This Mac"); `totalTokens` is its total for the requested period once the Mac has read it; `error` says why it is out of an `"all"` total. Show the picker only when there are two or more.
**TokenUsage**: `{ inputTokens, cachedInputTokens, cacheCreationInputTokens, cacheCreation1hInputTokens, cacheReadInputTokens, outputTokens, reasoningTokens, totalTokens }`. Invariants: `inputTokens` **already includes** the cached input (`cacheCreation + cacheRead`); `cacheCreation1hInputTokens ⊆ cacheCreationInputTokens` (the 1-hour cache writes, priced at 2× input instead of 1.25×; absent from older Macs, read as 0); `reasoningTokens ⊆ outputTokens`; `totalTokens = inputTokens + outputTokens`. So cache share = `cachedInputTokens / max(1, inputTokens)`.
**UsageBreakdown**: `{ key, label, sessions, tokens: TokenUsage, provider?, fast?, longContext? }`. `provider` is set on `models` rows only; `fast: true` marks a model row that ran in fast mode (priced at the model's fast multiplier) and `longContext: true` one billed at the model's long-context rates (Claude Haiku 5.5 requests whose prompt, cache reads and writes included, passes 100K tokens: every bucket at 5×); each is omitted otherwise, so one model can appear more than once.
Cost is **estimated on the phone** from `models` using per-model list prices with cache reads, 5-minute and 1-hour cache writes priced separately, matching the desktop. Each day is priced the same way from `daily[].models`, which the phone reads for its Token activity widget: while a list with usage rows is on screen and the widget is on the Home Screen, it asks for `{ days: 30, machine: "all" }` at most every 15 minutes per Mac. No cost field is sent.

**AgentLimits** (the `limits` reply) — a map keyed `"claude:<accountId>"`, `"codex"` for Codex's main login, or `"codex:<accountId>"` for a Codex account added on the Mac:
```
provider:  "claude" | "codex"
accountId: string?          // the account it is for: Claude's config-dir account, often "default", or an added
                            // Codex account; OMITTED for Codex's main login
label:     string?          // Codex plan ("pro"), Claude model display name — OMITTED when unknown
fiveHour:  { usedPercent: 0..100, resetsAt: unix SECONDS } ?   // OMITTED, never null
weekly:    { usedPercent: 0..100, resetsAt: unix SECONDS } ?   // OMITTED, never null
updatedAt: unix MILLIS      // NOT seconds — the units differ inside one object
noFiveHour: true?           // the plan has a weekly window and no 5-hour one — OMITTED when false
identity:  string?          // the account the reading was taken as. Opaque; a client ignores it
```
Invariants: `usedPercent` is not clamped, so values above 100 occur — clamp only a
progress bar, never the number or the verdict. `resetsAt: 0` means unknown. A window
already past its reset describes a window that no longer exists and is rendered as
absent rather than as a full bar. An entry with `noFiveHour` belongs to a plan that
has no 5-hour window at all, so a client leaves its 5-hour meter and lane out instead
of drawing them empty; without the flag a missing `fiveHour` is a window that is idle
or not reported yet, and keeps its empty meter. Two entries of one tool can differ, so
it is read per entry. The 5-hour and weekly window lengths are fixed
constants on the client and never travel on the wire, so a client derives how far
into a window it is from `resetsAt` alone.

A window at 100 or more is used up: nothing goes through on that account until it
resets, however old the reading is, and with both used up, until the later reset.
While account switching is on, a request Claude refuses at the 5-hour or weekly limit
is filed as a reading of 100 for that window, so `limits` agrees with the tab's
`limitStop`. On the desktop a used-up window takes the usage row whatever window was
chosen for it ("5h back in 1h 12m 100%"), and otherwise one past 60% that runs out
before its reset at the pace it is burning does, the sooner of the two ("5h out in ~42m
80%", in amber); the widget keeps the weekly one. A signed-out account's row says "Signed
out" in place of its numbers. Its account menus name a limit that is
used up or at 90 or more under the account ("5-hour limit hit, resets in 1h 45m",
"93% of 5-hour limit, resets in 1h 25m"). lpm Link does both, in its usage rows, its
Usage widget and its account menus, from `limits` alone.

`now` rides **beside** `limits` on the reply and the `limits-changed` push (not inside
a map entry) and is the Mac's clock, unix MILLIS, at the moment it built the frame.
The two stamps above sit on different clocks: `resetsAt` is copied verbatim from what
the tool's own servers reported, while `updatedAt` is stamped by the Mac when it read
that report. `now` therefore anchors `updatedAt` and nothing else — a client takes
`offset = now − its own clock at receipt` and ages "last reported" against
`own clock + offset`, but compares `resetsAt` against its own clock raw, which is both
the timeline the provider stamped against and the one the client prints the reset time
in. Applying the offset to `resetsAt` breaks it in both directions: a Mac running slow
keeps a window that has already turned over reading "resets in 10m", a Mac running fast
hides a window with 10 real minutes left. (One exception the client cannot see: an
older Codex build reports a relative `resets_in_seconds`, which the Mac converts with
its own clock.) A Mac older than this field sends no `now` at all, so the field is
**optional**: fall back to a zero offset rather than treating its absence as an error.
Sanity-check what does arrive — a value outside a believable wall-clock range (a `0`,
or seconds sent where millis were meant) would age "last reported" by decades, so it is
safer to ignore it and keep the offset at zero.

**MemorySession** — one work-session log:
```
name: string          // slug, no ".md"; ^[a-z0-9][a-z0-9-]{0,63}$
title: string         // first markdown heading, else the slug
path: string          // absolute path on the Mac that owns it
updatedAt: unix SECONDS   // note: notes timestamps below are MILLIS
size: N               // true byte length, even when content is a placeholder
content: string       // preview (first 1200 chars) on `memory`; full text on `memorySession`
stage: { next: bool, text: string } | null   // on `memory`: where the work stands, read off the whole text.
                      // `next` true: the "Next:" line of its newest timeline entry; else the first
                      // sentence of Current state. Absent from an older Mac
```
**Invariant:** `dir` on the `memory` reply is the folder the project *resolves to*, which for a duplicate is its original's. The owner is `dir`'s last path segment; a duplicate showing shared memory is `owner != project`.

**LpmCommandLists** (the `lists` of every `lpmCommand*` reply): `{ global: LpmCommandList, project: LpmCommandList | null, projectError: string | null, agentRuns: { "<lowercase name>": { recentRuns: N, lastRunAt: unix MILLIS } }? }`. `agentRuns` holds the `/` commands that aren't lpm skills and ran in the last 30 days; the `slash` reply already carries them on its rows. `project` is null outside a project, or when its list couldn't be read (an SSH host that didn't answer): `projectError` says why.

**LpmCommandList**: `{ folders: [string…], commands: [LpmCommand…], inRepo: bool? }`. `inRepo` says the list is a project's in a Git repo, so its skills can be kept out of it; absent from an older Mac, which can't. `folders` holds every folder, empty ones too, sorted by name ignoring case; `commands` comes sorted by folder (No folder last), then name.

**LpmCommand**: `{ name, folder: string | null, description, body, scope: "global" | "project", argumentHint, keptOutOfGit: bool?, tracked: bool?, agentsCanUse: bool?, path: string?, runs: N?, lastRunAt: unix MILLIS?, recentRuns: N? }`. `recentRuns` counts the runs in the last 30 days, absent when there were none. `runs` and `lastRunAt` say how often the skill ran on the Mac (a `/name` expanded for any agent, from the desktop, a phone, a paired Mac or `lpm`) and when last; both are absent before its first run and from an older Mac. Show them at the end of the name's row as `2h · 14×` (`now`, `40m`, `2h`, `3d`, `5mo`, `2y`: the largest whole unit). `path` is its SKILL.md on the Mac that holds the list. `keptOutOfGit` is on for a skill Git ignores and holds none of; `tracked` for one Git holds files of, which keeping it out will stage the removal of (say so first, as the desktop form does). `agentsCanUse` is on when agents may start the skill on their own, and absent from an older Mac. `body` is the prompt as written, `{{…}}` and all; `argumentHint` is `"<ticket> <who>"` for the variables a run asks for (`"<arguments>"` for a body using `$ARGUMENTS`), `""` when it asks for none.

**SlashCommand** rows that are lpm commands: `{ name, description, argumentHint, source: "lpm", folder: string | null, scope: "global" | "project" }`. Any row, an agent's too, adds `recentRuns` (its runs in the last 30 days) and `lastRunAt` (unix millis) when it has run in that time; a row from a Mac on an older lpm has neither.

**NoteChat**: `{ id, title, createdAt: unix millis, updatedAt: unix millis, pinned: bool }`. `pinned` is missing from a Mac that predates `"notesPin"`; read that as `false`.

**NoteMessage** — note the short keys:
```
id: string
chatId: string
ts: unix millis            // NOT "timestamp"
text: string
editedAt: unix millis?     // absent when never edited
attachments: [NoteAttachment]?   // absent when none
```
**NoteAttachment**: `{ hash, name, size, mimeType }` — `hash` is the sha256 of the plaintext (also the dedup key) and is what `notesAttachment` takes. `size` is the real byte length, so the phone can refuse a fetch above the 8MiB link cap without asking.

**NoteAttachmentInput** (phone → Mac, inside `notesAddMessage`): `{ name, mimeType, data }` where `data` is standard padded base64 of the raw bytes.

**NoteSearchHit** — note `id` is the *message* id:
```
id: string          // message id
chatId: string
chatTitle: string
ts: unix millis
snippet: string     // byte-window around the match
files: [{ name: string, size: N }]?   // attachments whose name has one of the words
project: string?    // on `notesSearchOthers`: the project it is in
```

**AgentOption** — one agent a new tab can start:
```
id: string            // "claude" | "codex" | "gemini" | "opencode" — what newTerminal's `agent` takes
label: string         // "Claude Code"
models: [ { value: string, label: string, efforts: [ { value: string, label: string } ] } ]
                      // [] when the agent has no model or level control. value "" is the
                      // agent's own default ("Default"); a model whose efforts hold only
                      // Default takes no level. Claude Code's and Codex's models and
                      // levels are the ones those CLIs list on the Mac, so a model they
                      // gain shows here without an app release; an automation's model,
                      // typed by hand, takes its levels from here when the Mac lists it
modes?: [ { value: string, label: string } ]
                      // the permission modes it can start in, value "" (its own default)
                      // first, then "plan" ("Plan First") and "acceptEdits" ("Accept
                      // Edits"). Claude Code and Gemini, each only with the modes the CLI
                      // installed on the Mac lists in its --help. Left out for an agent
                      // that takes none, as Codex and OpenCode, and by a Mac without
                      // "agentMode"
missing?: { install: string | null }
                      // the agent isn't installed on the Mac, so a tab that starts it by
                      // name could only fail: say so instead of offering Open. `install`
                      // is the command that puts it there, to show; `newTerminal` with
                      // `install` runs it. null when that takes Node.js, which the Mac
                      // doesn't have either. Not for an SSH project, whose agents run on
                      // its host. While it shows, ask `agentOptions` again every 3 s
```

**AgentSession** — one past conversation (`agentSessions`):
```
key: string           // "<provider>:<sessionId>", unique in the list
provider: "claude" | "codex" | "gemini" | "opencode" | "cursor"
                      // an older Mac lists only the first two. Show a filter per
                      // provider the list holds, and any other name as itself
sessionId: string
title: string
preview: string       // the opening prompt; "" when it would only restate the title
updatedAt: unix MILLIS   // last activity; 0 when unknown
gitBranch?: string    // the branch it ran on
account?: string      // the Claude or Codex account it resumes on, by name; absent for the main login
openIn?: string       // the live tab already holding it (a Terminal id): for Claude and
                      // Codex the tab's live conversation; for the others, the one
                      // the tab was resumed into
```

**ChatSearchHit** — one conversation `chatSearch` found the words in:
```
session: AgentSession  // its row, as `agentSessions` lists it
found: [{              // where it says them, in order, 1 to 3
  saidBy: "prompt" | "reply"   // what was asked, or what the agent answered
  before: string       // the words before the match on one line, "…" first when cut
  found: string        // the match as written
  after: string        // the words after it, "…" last when cut
}]
```

**DirEntry** — one row of `listDir`:
```
name: string
dir: bool
ignored: bool         // matched by .gitignore and untracked (shown dimmed)
status?: string       // a file's working-tree change, the same word as `git`'s files[].status
changed?: N           // a folder's count of changed files anywhere below it
```

**Terminal**:
```
id: string       // e.g. "MyProject-3" — use as <termId> in sub/in/resize
tabKey?: string  // the desktop tab's own identity: the same across the new ids a restart or a
                 // move to another Claude account gives the tab, so key rows by it (else id)
label: string    // the desktop tab name (e.g. "Ultracode"); falls back to id
project: string
cols: uint16
rows: uint16
remote: bool     // spawned over ssh
pinned: bool     // desktop tab pin state
emoji: string    // the tab's emoji icon (empty if unset) — mirrors the desktop tab icon; agent glyphs as on ActionInfo
canFork: bool    // the desktop's tab menu offers Fork session (an agent tab with a conversation to fork)
canForkCopy: bool // … and Fork into copy (not for a project that runs over SSH)
canContinueIn: bool // … and Continue in another agent (a Claude, Codex or OpenCode tab with a conversation, not over SSH)
canTitle: bool   // … and Use conversation title (a renamed agent tab with a conversation)
closesWhenDone: bool // waits for its agent to finish, then closes by itself (absent = false); `keepTerminal` takes it back
agentEnded: bool // its agent quit or crashed and the tab is back at its shell, though `cli` can still name it (absent = false)
action?: string  // the `name` of the project action that opened the tab, which its "Run in duplicates"
                 // starts in the copies; absent for any other tab and from an older Mac
canSwitchAccount: bool // … and Claude account (a Claude tab on this Mac, not over SSH)
claudeAccount?: string // with canSwitchAccount: the account the tab runs as ("default" is the main login)
codexAccount?: string  // a Codex tab, not over ssh: the Codex account it runs as ("default" is the main login)
switchingTo?: string   // while the tab moves to another account: that account's name
switchedFrom?: string  // … and the terminal id the tab ran before, which a phone showing it follows here
ran?: { line: string, since?: ms } | { line: string, code: int, at: ms }
                 // a plain shell's command, running since `since` or ended with `code` at `at`; never an
                 // agent's. `line` is "" when the tab is named after it. Absent when nothing ran, for a
                 // shell that doesn't report its commands, over ssh, and from an older Mac
limitStop?: LimitStop  // a Claude tab whose turn stopped at a usage limit, while that still holds
forks?: [ForkMark]     // where the tab's chat and its forks part; absent with none
fork?: number          // a forked session: which fork of its conversation it is, shown with a fork icon in
                       // front of its name, without the " · fork 2" its `label` then ends in
```
**ForkMark** — a rule in an agent tab's chat where it and a fork of it part, as the desktop
draws it:
```
id: string             // "from", or the fork's terminal id
kind: "from" | "into"  // "from": this tab is a fork — "Forked from <label> · <time>",
                       // before its first turn of its own (at the end while it has none).
                       // "into": a fork of this tab — "Forked here into <label> · <time>",
                       // after the turn its `cut` is in (that turn may be followed by
                       // turns the original went on with), or for a whole fork before
                       // this tab's first turn after `at` (at the end when there is none)
label: string          // the other tab's name
at: unix MILLIS        // when the fork was made
cut?: string           // "into" only: the entry of this chat the fork ends with. Drop the
                       // mark while that entry isn't among those loaded
tab?: string           // the other tab's terminal id while it's open: "Open original"
                       // ("from") or "Open fork" ("into") goes there
```
**LimitStop** — why a Claude tab stopped, and where its conversation can go on:
```
kind: "limit" | "hold" | "model" // the account's 5-hour/weekly limit, the account put on hold,
                                 // or one model's weekly limit (the account still works with others)
account: string        // the account that stopped ("default" is the main login)
accountLabel: string   // its name as the Mac shows it
window?: "fiveHour" | "weekly" // with "limit"
model?: string         // with "model", e.g. "Opus"
resetsAt: int          // unix seconds the limit resets; 0 when unknown or for a hold
offer?: { account, label: string, fiveHour?, weekly?: number, near: bool }
                       // with "limit": the account lpm would continue on (the one it starts new
                       // sessions on), its 5-hour/weekly use in percent; near: every account with
                       // room is close to a limit and this one has the most
firstFree?: { account, label: string, resetsAt: int } // with "limit" and no offer: the account
                       // that resets first
switchTo?: { model: string, label: string } // with "model": the Claude model `continueWithModel`
                       // switches to, e.g. "sonnet" and "Sonnet"
continueAt?: ms        // with "limit": when `continueAtReset` would go on, just after the reset.
                       // Absent when the reset isn't known or Claude Code waits it out by itself
continues?: { id: string, at: ms } // with "limit": what is set for the reset, from here, the
                       // desktop's bar, its Agents board or its composer; off with `queuedRemove`
alike?: N              // with `continueAt`: how many tabs on this Mac the same limit stopped with
                       // nothing set for the reset yet, this one included. Absent for this one alone
```
The Mac lists `limitStop` only while account switching is on, the limit hasn't reset and a
hold hasn't been lifted, and drops it once a new turn starts or the tab moves. The phone
shows it above the composer as the desktop does: "<accountLabel> hit its weekly limit ·
resets in 2d 14h" and "<label> has room · 5-hour 18% · weekly 41%", with **Continue on
<label>** sending `switchTerminalAccount` for `offer.account` (the Mac then sends "Continue
where you left off." itself) and **Other account** opening the tab's Claude Account menu. A
hold says switching is paused and a model limit that the account still works with other
models; neither offers an account. Its × sends `dismissLimitStop`.

From a Mac with `"limitWays"` in `features`, the last four fields give the bar two more
ways on, as on the desktop:
- `switchTo`: **Switch to Sonnet** is the main button and sends `continueWithModel`; every
  agent goes under **Other agent**. Without it (an older Mac, a headless host) the bar adds
  "Type /model to switch."
- `continueAt`: **Continue at 2:08 AM** ("Continue tomorrow 2:08 AM" past midnight) is the
  main button and sends `continueAtReset`; **Continue in Codex** and **Other agent** follow
  it as plain ones. Leave it out while there is an `offer` the tab can move to
  (`canSwitchAccount`): that stays the main button.
- `alike`: **All 3 agents** beside it sends `continueAtReset` with `"all": true`, which sets
  the same in every tab the limit stopped. Each has its own Cancel.
- `continues`: "Continues at 2:08 AM" and **Cancel** take that button's place, and show
  beside an `offer` too. It goes out only from the Mac, awake with lpm open. When the reset
  is over 30 minutes off and Keep awake (`"keepAwake"`) doesn't last until then, the bar says
  "Needs <Mac> awake, with lpm open" with **Keep awake until then**, which sends
  `keepAwakeSet` with `timed` until 5 minutes past `at`; Cancel puts back what it was, unless
  it was changed since or another tab's `continues` still needs it.

What is set stays when the user sends something themselves, as on the desktop. It goes,
with the Mac saying so, once the conversation moves to another account or continues in
another agent. These fields are on a terminal's `limitStop` only, not on an AI run's `limit`.
The three `can*` flags come from a desktop with `"tabMenu"` in `features`; older ones omit
them, which means false. The account fields come from one with `"tabAccount"`. The phone
shows its tab menu's Claude Account submenu only once `claudeAccounts` lists an account
beyond the main login, and covers the terminal with "Continuing on <switchingTo>…" for as
long as the Mac lists `switchingTo`, as the desktop covers its tab.
The `label` and `pinned` state come from the desktop's tab tree, which the
frontend registers with the server (`remote_set_terminal_labels`). terminals.json
persists labels but not the ephemeral pty id, so the running frontend is the only
source of the id→label mapping; an unopened project's terminals fall back to
showing the id.

**ControlOwner** — which surface renders a terminal live and drives its size:
```
kind: "window" | "mobile"   // a desktop window, or a phone
id: string                  // "main" / "detached:<project>" for windows; the deviceId for a phone
label: string               // human name for the placeholder, e.g. "Main window" / "My iPhone"
```
`null` means nobody currently owns it. Equality is on `(kind, id)`.

**StatusEntry**:
```
key: string
value: "Running" | "Done" | "Waiting" | "Error"
icon?: string
color?: string
priority: int
timestamp: int   // unix millis
agentPID?: int
paneID?: string
tab?: string     // what that terminal's tab is called; only in the `projects` and `machines` replies (below)
turnStart?: int  // unix millis the turn began; absent when never seen starting
endedAt?: int    // unix millis the turn ended; absent while it runs
seenAt?: int     // unix millis it was last opened; only on `seenEntries`
pausedAt?: int   // unix millis the turn stopped; only on a paused "Running" (below)
shells?: [string] // what each background shell it waits on is doing; with `pausedAt`
```

`tab` names the rows of a project whose terminals the phone hasn't fetched, such as
one on another machine; the names in a fetched `terminals` list win over it. Absent
until the tab has a name there, and from a Mac that predates it: the row then shows
the agent's own name.

A **paused** turn: Claude stopped with background shells still running and sits idle
until one ends and wakes it. Its entry stays `"Running"` (the finish is held back, so
nothing rings and keep-awake goes on) and carries `pausedAt` and `shells`, each shell
as the agent described it. Both apps show such a tab still, in violet, with a
"1 shell" / "2 shells" chip where the mark goes, how long ago the turn stopped where
the clock does, and "Paused" where the state is spelled out. The fields leave again, with a `status-changed`, when the agent
carries on, when the user sends a prompt, or when the user marks it finished
(`finishPaused`) — never on a timer. A pause that lasts 15 minutes is told
once, as a `"Paused"` push (see [Push notifications](#push-notifications-apns-and-fcm)). A Mac that doesn't
send the fields shows the tab as working; a Mac from before this rule published the
finish by itself 15 minutes in.

### KeepAwake

```jsonc
{
  "supported": true,          // false: this machine can't be kept awake; offer no control
  "screenSupported": true,    // whether `screen` can keep the display on too
  "mode": "agents",           // "off" | "agents" | "timed" | "always"
  "active": true,             // held now: agents working, the countdown, a set time, or always
  "agents": 2,                // terminals with an agent that holds it: working, or waiting while `countWaiting`
  "waiting": 1,               // terminals with an agent waiting for an answer, whether it holds the Mac or not
  "countWaiting": true,       // absent from an older Mac, which always counts them and sends no `waiting`
  "agentsAfter": false,       // the set time goes back to "agents" when it ends
  "sharing": false,           // somebody is in a tab the Mac shares, or left less than a minute ago
  "reach": null,              // held by the Mobile devices switch now: "phones" (remote control) | "computers" (Allow control alone) | null
  "sleepAfter": false,        // Sleep When Agents Finish waits (MacPower's `armed`)
  "canSleep": true,           // as MacPower's `sleep` and `lock`
  "canLock": true,
  "endsIn": null,             // ms until the set time or the after-agents countdown ends, as of sending; null when neither runs
  "tailMinutes": 5,           // after the last agent finishes, stay awake this long
  "screen": true,             // keep the display on too (on unless turned off)
  "battery": true,            // hold on battery too, down to `floor`
  "floor": 20,                // battery percent at which it lets go
  "power": "awake"            // "unsupported" | "idle" (nothing held) | "failed" | "awake" | "battery" (on battery, not held there) | "low" (at or below `floor`)
}
```

### MacPower

```jsonc
{
  "lock": true,         // the machine can lock its screen from here (never on a headless host)
  "sleep": true,        // the machine can be put to sleep from here
  "armed": false,       // Sleep When Agents Finish is waiting
  "agents": 2,          // terminals with an agent working or waiting for an answer
  "automations": 0      // automations running
}
```

Count `endsIn` down from when the frame arrived; the phone's and the Mac's clocks
may differ.

## Input hex framing

Most keystrokes are UTF-8 and sent verbatim in `d`. For raw non-UTF-8 bytes
(some control sequences, pastes), frame them exactly as the desktop does: prefix
`d` with the null byte + `HEX:` and hex-encode the remainder. Server contract
(`pty::remote_write`):
```
d = "\0HEX:" + hex(bytes)   // decoded to raw bytes
d = "<utf-8 text>"              // sent as-is
```

## Notes / invariants

- **One PTY, one geometry — single-owner control.** A terminal is rendered live
  and controllable in exactly one surface at a time (a desktop window or a phone),
  tracked server-side in `control.rs`. A phone's `sub` *claims* a terminal (the
  screen just opened is where it's live); desktop windows present it and take over
  on focus, and anyone can `claim` ("Take control"). The **owner** renders live and
  drives the shared PTY size; any other surface shows a "take control" placeholder
  and does **not** `resize`. A **chat** draws no terminal, so it takes no part: a
  phone showing one subscribes with `chat: true`, sends `release` on switching to
  it and `claim` on switching back, never `resize`s while in it, and keeps its
  composer whoever owns the terminal (`in` was never owner-only). The chat's
  questions are read off the terminal's screen, so once nothing shows the terminal
  (after a `release`, or a `sub` with `chat: true`) the Mac grows one left smaller
  than 80 × 45 to that (`remote/chat_size.rs`). A desktop window
  showing a tab's chat likewise neither presents nor claims it. The server enforces this: a `resize` from a non-owner
  phone is dropped. Ownership transfers to a remaining presenter when the owner
  `unsub`s or disconnects, and every change is pushed as a `control` frame (and the
  `owner` field of `seed`). A `resize` sent while the link is down is dropped, not
  replayed, and the desktop resizes the PTY while the phone is away — so the owning
  phone re-sends its size after any `seed` whose `cols`/`rows` differ from its own.
- **Flow control is owner-only.** The phone never acknowledges output; the
  desktop owns backpressure. A phone that falls behind simply re-`sub`s and gets
  a fresh `seed`.
- **Reconnect = re-seed.** iOS suspends the app seconds after backgrounding and
  the socket dies. On foreground, reconnect, `auth`, and `sub` again — the
  `seed` frame restores the current screen from the server-side ring buffer.
- **v1 scope.** The phone views/types into terminals the desktop already
  created, starts/stops projects and services, **creates projects** (new/import/
  clone/SSH), and **edits project config** — services, profiles, actions, and the
  raw YAML of the project/repo/global layers. Changing the desktop pane layout
  from the phone (moving/splitting panes) is still deferred — that needs the
  owner-window action relay so the desktop store stays authoritative. Config
  writes go directly through the Mac's config layer (no window needed);
  structured edits reflow comments (like `saveJob`), while the raw-YAML editor
  preserves them.

## Dev/prod coexistence (shared ~/.lpm)

A developer can run a debug build (`npm run tauri dev`) and the installed release
app at the same time on one Mac. Both read and write the same
`~/.lpm/remote.json`, so each build takes a distinct identity to avoid colliding
— each build simply looks like a separate Mac to the phone:

- **Port.** The dev build listens on the prod effective port **+ 2**
  (`8765 → 8767`; `+2` because `8766` is the Mac-to-Mac peer host). A user-set
  port shifts the same way (`9000 → 9002`), so the two builds never bind the same
  port through the shared config. The pairing QR / `state` already advertise the
  build's own port, so the phone connects to the right one automatically.
- **serverId.** The dev build mints and persists its own id in `dev_server_id`
  (prod keeps using `server_id`). Every wire `serverId` (in `paired` / `ready`
  and every push payload) is the build's own id, so the phone stores dev and prod
  as two separate saved-Mac records (it dedupes by `serverId`) and switches
  between them.
- **serverName.** The dev build appends `" (dev)"` to the computer name in
  `paired` / `ready`, so the phone's Mac switcher shows two distinguishable
  entries.
- **Push scoping.** Paired devices live in the shared `devices` list, so both
  builds can see a phone's APNs token even if it paired with only one. Each device
  record carries `paired_server_id` (the flavor-aware `serverId` of the build
  that completed the pairing); a build sends pushes only to devices whose
  `paired_server_id` matches its own id. A missing/legacy `paired_server_id`
  (paired before this field existed) is treated as **prod**, so existing users
  keep their pushes and the dev build never sends them phantom notifications.
- **The shared `devices` list.** Because the list is shared but each build holds
  the config in memory, a whole-file overwrite by one build used to erase devices
  the other had paired — the phone's next `auth` then failed with `unauthorized`
  through no fault of its own. Every write to `remote.json` is now a
  **read-modify-write under an advisory lock** on `remote.json.lock`: the writer
  re-reads the file, keeps the `devices` list and `pairing_code` it finds there,
  re-applies only the settings its own process owns (enabled/port/tailscale/push
  relay/server ids), applies its change, and writes atomically. Combined with the
  per-`auth` device-list refresh described in [Handshake](#handshake-first-frame-required-within-20s),
  two co-running builds no longer clobber each other's pairings, and a device
  paired with one build keeps working while the other runs.
