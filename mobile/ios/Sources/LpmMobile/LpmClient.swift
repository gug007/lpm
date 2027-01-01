import Foundation
import CryptoKit

/// A single WebSocket connection to a paired Mac. Owns connect/auth/reconnect
/// and demultiplexes inbound frames to per-terminal streams and control state.
///
/// iOS suspends the app (and kills this socket) seconds after backgrounding, so
/// `connect()` is idempotent and safe to call again on foreground; each connect
/// re-authenticates and re-subscribes, and the server's `seed` frame restores
/// the current screen from its ring buffer.
final class LpmClient: NSObject {
    enum State: Equatable { case idle, connecting, ready, failed(String) }

    struct Endpoint {
        var host: String
        var port: Int
        /// The URL to dial now — a tailnet address goes through the built-in
        /// Tailscale node when it's on, so call this once per connection.
        func dialURL() -> URL? {
            let target = BuiltInTailscale.route(host: host, port: port)
            return WssURL.make(host: target.host, port: target.port)
        }
    }

    // Callbacks are delivered on the main queue.
    var onState: ((State) -> Void)?
    var onOutput: ((_ id: String, _ data: String) -> Void)?
    var onSeed: ((_ id: String, _ cols: Int, _ rows: Int, _ data: String, _ reset: Bool) -> Void)?
    var onControl: ((_ id: String, _ owner: ControlOwner?) -> Void)?
    var onSize: ((_ id: String, _ cols: Int, _ rows: Int) -> Void)?
    var onExit: ((_ id: String, _ code: Int, _ gone: Bool) -> Void)?
    var onProjects: (([Project]) -> Void)?
    // The Mac's work-status palette, delivered with every projects reply: the
    // user's own statuses plus the order they put the Status menu in.
    var onWorkStatusPalette: ((_ statuses: [CustomWorkStatus], _ order: [String]) -> Void)?
    // The Mac's auto pull setting, also delivered with every projects reply.
    var onAutoPullMode: ((AutoPullMode) -> Void)?
    // How many seen agents a project lists before folding the rest, also with
    // every projects reply.
    var onSeenAgentsShown: ((Int) -> Void)?
    // Whether the Mac keeps finished agents as seen once opened, likewise.
    var onKeepFinishedAgents: ((Bool) -> Void)?
    // What the Mac starts a new video with, likewise; nil where it can't be asked for one.
    var onVideoQuality: ((VideoQuality?) -> Void)?
    var onSidebar: ((_ order: [String], _ groups: [ProjectFolder], _ pins: [String]?) -> Void)?
    var onSidebarChanged: (() -> Void)?
    var onStats: ((_ stats: AgentStats?, _ error: String?) -> Void)?
    var onLimits: ((_ snapshot: LimitsSnapshot?, _ error: String?) -> Void)?
    var onWeeklyRecap: ((_ pick: RecapPick, _ recap: WeeklyRecap?, _ error: String?) -> Void)?
    var onLimitsChanged: ((_ snapshot: LimitsSnapshot) -> Void)?
    var onLimitReminders: ((_ reminders: [LimitReminder], _ error: String?) -> Void)?
    var onReadUsage: ((_ account: String, _ error: String?) -> Void)?
    var onGenerateRequests: ((_ requests: [GenerateRequest]) -> Void)?
    var onAnswerGenerate: ((_ id: String, _ error: String?) -> Void)?
    var onSignInRequests: ((_ requests: [SignInRequest]) -> Void)?
    var onAnswerSignIn: ((_ id: String, _ error: String?) -> Void)?
    var onStopSignins: ((_ changed: Int, _ error: String?) -> Void)?
    var onWake: ((_ ok: Bool) -> Void)?
    var onSpeech: ((_ reqId: String, _ audio: String?, _ error: String?) -> Void)?
    var onTerminals: ((_ project: String, _ terminals: [TerminalInfo]) -> Void)?
    var onSlash: ((_ id: String, _ commands: [SlashCommand]) -> Void)?
    var onAnswers: ((_ reqId: String, _ answers: [RecentAnswer]?, _ error: String?) -> Void)?
    var onConversation: ((_ update: ConversationUpdate) -> Void)?
    var onConversationPage: ((_ reqId: String, _ page: ConversationPage?, _ error: String?) -> Void)?
    var onAnswerVideos: ((_ reqId: String, _ videos: [AnswerVideo]?, _ error: String?) -> Void)?
    var onConversationPins: ((_ reqId: String, _ pins: [ConversationPin]?, _ error: String?) -> Void)?
    var onConversationDetail: ((_ reqId: String, _ parts: [ConversationPart]?, _ error: String?) -> Void)?
    var onConversationImage: ((_ reqId: String, _ data: Data?, _ error: String?) -> Void)?
    var onUpload: ((_ id: String, _ reqId: String, _ path: String) -> Void)?
    var onUploadStep: ((UploadStep) -> Void)?
    var onDictation: ((DictationEvent) -> Void)?
    var onMentions: ((_ project: String, _ entries: [MentionEntry], _ computers: [MentionComputer]) -> Void)?
    var onHistory: ((_ project: String, _ rows: [HistoryRow]) -> Void)?
    var onStatus: ((_ project: String, _ entries: [StatusEntry], _ seen: [StatusEntry], _ scheduled: [String]?) -> Void)?
    var onJobs: ((_ jobs: [AutomationJob], _ machines: [AutomationMachine], _ defaultAgent: String?,
                  _ missingAgents: [String], _ error: String?) -> Void)?
    var onJobHistory: ((_ project: String, _ jobId: String, _ entries: [AutomationHistoryEntry], _ error: String?) -> Void)?
    var onMailPreview: ((_ project: String, _ jobId: String, _ mail: AutomationMail?, _ error: String?) -> Void)?
    var onJobLiveOutput: ((_ project: String, _ jobId: String, _ live: AutomationLiveOutput?, _ error: String?) -> Void)?
    var onAutomationsPause: ((_ error: String?) -> Void)?
    var onAutomationMutation: ((_ project: String, _ jobId: String, _ error: String?) -> Void)?
    var onAutomationFollowup: ((_ project: String, _ jobId: String, _ error: String?) -> Void)?
    var onAutomationAnswer: ((_ project: String, _ jobId: String, _ error: String?) -> Void)?
    var onJobConfig: ((_ project: String, _ jobId: String, _ job: [String: Any]?, _ error: String?) -> Void)?
    var onJobSaved: ((_ id: String, _ error: String?) -> Void)?
    var onJobDeleted: ((_ id: String, _ error: String?) -> Void)?
    var onJobsChanged: (() -> Void)?
    var onDuplicateDefaults: ((_ excludeUncommitted: Bool, _ reinstallDeps: Bool, _ pullLatest: Bool) -> Void)?
    var onDuplicateProgress: ((_ done: Int, _ total: Int, _ name: String) -> Void)?
    var onDuplicateDone: ((DuplicateReply) -> Void)?
    var onProjectsChanged: (() -> Void)?
    var onStatusChanged: ((_ project: String) -> Void)?
    // A duplicate/remove failed — the message to surface. Success is silent (the
    // `projects-changed` push refreshes the list on its own).
    var onActionError: ((_ message: String) -> Void)?
    // The offline send queue is full, so a new request was dropped rather than
    // silently evicting an older queued one.
    var onSendQueueFull: (() -> Void)?
    // A runAction/newTerminal the Mac couldn't execute — stop the creating
    // placeholder for the project and surface the message.
    var onStartReply: ((_ project: String?, _ error: String?) -> Void)?
    var onToggleReply: ((_ project: String?, _ service: String?, _ error: String?) -> Void)?
    var onRestartReply: ((_ project: String?, _ service: String?, _ error: String?) -> Void)?
    var onActionFailed: ((_ project: String, _ message: String) -> Void)?
    // The Mac's Open on <phone>: a tab to open here.
    var onOpenTab: ((_ project: String, _ id: String) -> Void)?
    var onAgentOptions: ((_ agents: [AgentOption]) -> Void)?
    var onAgentSessions: ((AgentSessionsPage) -> Void)?
    var onChatSearch: ((ChatSearchPage) -> Void)?
    var onListDir: ((ProjectDirContents) -> Void)?
    var onLocatePath: ((LocatedPath) -> Void)?
    // Git review replies, one callback per request kind. `error` is nil on
    // success; a nil `snapshot` means the `git` request hard-failed.
    var onGit: ((_ project: String, _ snapshot: GitSnapshot?, _ error: String?) -> Void)?
    var onGitDiff: ((_ project: String, _ path: String, _ result: GitDiffResult?, _ error: String?) -> Void)?
    var onGitDiffs: ((_ project: String, _ entries: [GitDiffEntry], _ error: String?) -> Void)?
    var onGitCommit: ((_ project: String, _ error: String?, _ hook: CommitHookFailure?) -> Void)?
    var onGitPush: ((_ project: String, _ error: String?) -> Void)?
    var onGitGenMessage: ((_ project: String, _ message: String?, _ error: String?, _ limit: AILimitReply?, _ retried: AIRetried?) -> Void)?
    var onGitGenPr: ((_ project: String, _ title: String?, _ body: String?, _ error: String?, _ limit: AILimitReply?, _ retried: AIRetried?) -> Void)?
    var onGitCreatePr: ((_ project: String, _ url: String?, _ error: String?) -> Void)?
    var onGitPull: ((_ project: String, _ error: String?) -> Void)?
    var onGitFetch: ((_ project: String, _ error: String?) -> Void)?
    var onGitAutoPullUndo: ((_ project: String, _ error: String?) -> Void)?
    var onGitBranches: ((_ project: String, _ current: String, _ branches: [GitBranch], _ error: String?) -> Void)?
    var onGitCheckout: ((_ project: String, _ error: String?) -> Void)?
    var onGitDiscardAll: ((_ project: String, _ undo: String?, _ error: String?) -> Void)?
    var onGitRestoreDiscarded: ((_ project: String, _ error: String?) -> Void)?
    var onGitDiscardFiles: ((_ project: String, _ paths: [String], _ undo: String?, _ error: String?) -> Void)?
    var onGitConflict: ((_ project: String, _ verb: String, _ error: String?) -> Void)?
    var onGitMergeRun: ((GitMergeRun) -> Void)?
    var onAgentDialog: ((_ read: AgentDialogRead) -> Void)?
    var onActionPopup: ((_ reply: ActionPopupReply) -> Void)?
    var onRunAfter: ((_ waits: [RunAfterWait]) -> Void)?
    var onTellWhen: ((_ event: TellWhenEvent) -> Void)?
    var onTodos: ((_ rev: Int, _ items: [TodoItem], _ error: String?) -> Void)?
    var onTodoResult: ((TodoResult) -> Void)?
    var onQueued: ((_ rev: Int, _ items: [QueuedPrompt], _ refused: RefusedPrompt?) -> Void)?
    /// The answer to a kept prompt, by the `reqId` it was sent with.
    var onPromptAnswer: ((_ reqId: String, _ answer: PromptOutbox.Answer) -> Void)?
    var onRunAfterOptions: ((_ project: String, _ action: String, _ options: [RunAfterOption], _ error: String?) -> Void)?
    var onRunAfterArm: ((_ project: String, _ error: String?) -> Void)?
    var onGitChanged: ((_ project: String) -> Void)?
    var onGitHistory: ((_ project: String, _ skip: Int, _ page: HistoryPage?, _ error: String?) -> Void)?
    var onGitHistorySearch: ((_ project: String, _ query: String, _ page: HistoryPage?, _ error: String?) -> Void)?
    var onGitBranchPulls: ((_ project: String, _ pulls: [GitBranchPull]?) -> Void)?
    var onGitChecks: ((_ project: String, _ checks: GitChecks?, _ error: String?) -> Void)?
    var onGitCommitChecks: ((_ project: String, _ states: [String: CiCheck.State]) -> Void)?
    var onGitChecksRerun: ((_ project: String, _ error: String?) -> Void)?
    var onCiFixLoop: ((_ project: String, _ loop: CiFixLoop?, _ error: String?) -> Void)?
    var onGitScanSecrets: ((SecretScanReply) -> Void)?
    var onGitFileParts: ((FilePartsReply) -> Void)?
    var onGitTurnFiles: ((TurnFilesReply) -> Void)?
    var onGitTurnDiffs: ((TurnDiffsReply) -> Void)?
    var onEnvSecret: ((EnvSecretReply) -> Void)?
    var onGitBranchFiles: ((BranchFilesReply) -> Void)?
    var onGitPrDiscussion: ((PrDiscussionReply) -> Void)?
    var onGitReviewThreads: ((ReviewThreadsReply) -> Void)?
    var onGitReviewThread: ((ReviewThreadChange) -> Void)?
    var onPrReview: ((PrReply) -> Void)?
    var onGitIssues: ((RepoIssuesReply) -> Void)?
    var onGitIssue: ((RepoIssueReply) -> Void)?
    var onStartFromIssue: ((IssueStartReply) -> Void)?
    var onTalkPlan: ((TalkPlanReply) -> Void)?
    var onTalkRun: ((TalkRunReply) -> Void)?
    var onGitCheckLog: ((CheckLogReply) -> Void)?
    var onWriteFile: ((FileWriteReply) -> Void)?
    var onMergedCopies: (([MergedCopy]) -> Void)?
    var onGitMergePr: ((_ project: String, _ number: Int, _ deletedBranch: Bool, _ error: String?) -> Void)?
    var onGitMergeWhenReady: ((_ project: String, _ cancel: Bool, _ error: String?) -> Void)?
    var onGitMergeWatch: ((_ project: String, _ watch: GitMergeWatch) -> Void)?
    var onGitCommitFiles: ((_ project: String, _ hash: String, _ files: [CommitFile]?, _ error: String?) -> Void)?
    var onGitCommitPatch: ((_ project: String, _ hash: String, _ path: String, _ result: GitDiffResult?,
                            _ error: String?) -> Void)?
    // A fresh pairing succeeded: the new credential plus the Mac's advertised
    // identity. The model persists the credential (per-Mac Keychain) and creates
    // or dedupes the saved-Mac record. serverId/serverName are absent on older
    // Macs; `hosts` is the Mac's current candidate address list (empty on older Macs).
    var onPaired: ((_ deviceId: String, _ token: String, _ serverId: String?, _ serverName: String?, _ hosts: [String], _ platform: String?) -> Void)?
    // Approve-on-Mac pairing: the request was accepted (dialog up on the Mac,
    // carrying the match code to display), or refused with a reason.
    var onPairPending: ((_ matchCode: String) -> Void)?
    var onPairDenied: ((_ reason: String, _ message: String?) -> Void)?
    // The Mac said why it's closing the connection (going to sleep, quitting,
    // remote control turned off) just before it does.
    var onFarewell: ((_ reason: String, _ at: Date) -> Void)?
    // The Mac answered again after a goodbye, so it didn't go away after all.
    var onFarewellWithdrawn: (() -> Void)?
    // The raw text of every `projects` and `sidebar` frame, so the model can save
    // the last list per Mac and show it before the next connection lands.
    var onListFrame: ((_ text: String) -> Void)?
    var onTerminalsFrame: ((_ project: String, _ tabs: [TerminalInfo], _ text: String) -> Void)?
    // A reconnect reached `ready` carrying the Mac's identity, so the active
    // record can learn/refresh its serverId and name. Absent on older Macs.
    var onIdentity: ((_ serverId: String?, _ serverName: String?, _ platform: String?) -> Void)?
    // A round trip to the Mac took this many milliseconds: `auth` to `ready` as a
    // link opens, then each heartbeat ping. Not sent for a ping whose wait the app
    // was suspended through.
    var onLatency: ((_ ms: Int) -> Void)?
    // A `ready` frame carried the Mac's current candidate address list. Keyed by
    // the frame's serverId — never the active record, which a pairing connection
    // hasn't been assigned to yet when `ready` lands.
    var onAdvertisedHosts: ((_ serverId: String?, _ hosts: [String]) -> Void)?
    var onWakeTargets: ((_ serverId: String?, _ targets: [WakeTarget]) -> Void)?
    // The login helper's port that can open lpm while it's closed; nil when it's off.
    var onLauncher: ((_ serverId: String?, _ port: Int?) -> Void)?
    var onLaunchLpm: ((_ error: String?) -> Void)?
    // The lpm release the Mac runs, on every `paired` and `ready`. Nil from a
    // build too old to report it.
    var onBuild: ((_ build: MacBuild?) -> Void)?
    var onKeepAwake: ((_ state: MacKeepAwake) -> Void)?
    var onKeepAwakeSet: ((_ state: MacKeepAwake?, _ error: String?) -> Void)?
    var onDisk: ((_ state: MacDisk) -> Void)?
    var onDiskClean: ((_ state: MacDisk?, _ error: String?) -> Void)?
    var onPower: ((_ state: MacPower) -> Void)?
    var onPowerSet: ((_ action: MacPower.Action, _ state: MacPower?, _ error: String?) -> Void)?
    var onUpdateCheck: ((_ check: MacUpdateCheck) -> Void)?
    var onUpdateProgress: ((_ step: MacUpdateStep) -> Void)?
    var onUpdateInstall: ((_ cancelled: Bool, _ error: String?) -> Void)?
    var onUpdateCancel: ((_ stopping: Bool) -> Void)?
    var onUpdateScheduled: ((_ scheduled: ScheduledUpdate?) -> Void)?
    var onUpdateSchedule: ((_ scheduled: ScheduledUpdate?, _ error: String?) -> Void)?
    var onUpdateUnschedule: ((_ cancelled: Bool) -> Void)?
    // The desktop acknowledged (or rejected) an apnsToken registration.
    var onApnsToken: ((_ ok: Bool, _ count: AgentIconCount.Count?) -> Void)?
    var onAnswerAgent: ((_ reqId: String, _ error: String?) -> Void)?
    var onRewindAgent: ((_ reqId: String, _ reply: RewindReply) -> Void)?
    var onStartCheck: ((_ project: String, _ profile: String, _ service: String, _ items: [StartItem]?) -> Void)?
    var onStartFix: ((_ project: String, _ profile: String, _ items: [StartItem]?, _ open: String?, _ error: String?) -> Void)?
    var onStopAgent: ((_ reqId: String, _ back: Bool?, _ error: String?) -> Void)?
    var onTakeBack: ((_ reqId: String, _ taken: QueuedTaken?, _ error: String?) -> Void)?
    var onAgentMode: ((_ reqId: String, _ mode: ConversationMode?, _ error: String?) -> Void)?
    var onChatModel: ((_ reqId: String, _ model: ChatModel?, _ error: String?) -> Void)?
    var onUndoTurns: ((_ reqId: String, _ turns: [TurnCheckpoint]?, _ error: String?) -> Void)?
    var onUndoTurnPlan: ((_ reqId: String, _ plan: UndoPlan?, _ error: String?) -> Void)?
    var onUndoTurn: ((_ reqId: String, _ undo: String?, _ error: String?) -> Void)?
    var onUndoTurnRedo: ((_ reqId: String, _ error: String?) -> Void)?
    var onMcpServersReply: ((_ reply: McpServersReply) -> Void)?
    var onMcpServersChanged: ((_ project: String) -> Void)?
    var onTabShares: ((_ shares: [TabShare]) -> Void)?
    var onShareChange: ((_ shares: [TabShare]?, _ error: String?) -> Void)?
    var onShareTyped: ((_ guest: String) -> Void)?
    var onAgentStatus: ((_ reqId: String, _ reply: AgentStatusReply) -> Void)?
    var onLiveActivity: ((_ ok: Bool) -> Void)?
    // Composer parity replies.
    var onComposerActions: ((_ actions: [ComposerAction]) -> Void)?
    var onTransformVariant: ((_ reqId: String, _ idx: Int, _ text: String?, _ error: String?) -> Void)?
    var onTransformDone: ((_ reqId: String, _ ok: Bool) -> Void)?
    // A composer draft mirrored from the Mac. `isSeed` marks a draft carried by a
    // `seed` (restored on open/reconnect) so the store fills only an empty input;
    // `todo` is the to-do the prompt is, if it is one.
    var onComposerDraft: ((_ id: String, _ text: String, _ rev: Int, _ origin: String, _ isSeed: Bool,
                           _ todo: String?) -> Void)?
    var onServices: ((_ project: String, _ running: Bool, _ services: [ServiceInfo], _ error: String?) -> Void)?
    var onServiceLogs: ((_ project: String, _ paneIndex: Int, _ text: String?, _ error: String?) -> Void)?
    // A polled background-action snapshot (`snapshot` nil once reaped on the Mac),
    // a rejected start, and the project's background-run list for reconnect.
    var onActionBgOutput: ((_ runId: String, _ snapshot: ActionBgOutput?) -> Void)?
    var onActionBgStartFailed: ((_ runId: String, _ error: String) -> Void)?
    var onBackgroundRuns: ((_ project: String, _ runs: [BackgroundRunSummary]) -> Void)?
    var onHistoryQuery: ((_ items: [HistoryItem], _ hasMore: Bool) -> Void)?
    var onHistorySaveDraft: ((_ ok: Bool) -> Void)?
    var onHistoryToggleFavorite: ((_ id: String, _ favorite: Bool, _ error: String?) -> Void)?
    var onHistoryMutated: ((_ ok: Bool, _ error: String?) -> Void)?
    // The message a delete took, for Undo to hand back unchanged; nil when there's none to
    // put back. Then the answer to that Undo.
    var onHistoryDeleted: ((_ message: [String: Any]?, _ error: String?) -> Void)?
    var onHistoryRestored: ((_ error: String?) -> Void)?
    var onHistoryFolders: ((_ folders: [HistoryFolder]) -> Void)?
    var onHistoryCreateFolder: ((_ folder: HistoryFolder?, _ error: String?) -> Void)?
    // Rename a project's label (error nil on success). New git branch reply.
    var onRenameProject: ((_ project: String, _ error: String?) -> Void)?
    // An About write settled (error nil on success).
    var onSetProjectAbout: ((_ project: String, _ error: String?) -> Void)?
    // The copies' ports choice settled (error nil on success).
    var onSetCopyPorts: ((_ project: String, _ error: String?) -> Void)?
    // The scripts a project's copies run, as read or just saved.
    var onCopyScripts: ((_ project: String, _ scripts: CopyScripts?, _ error: String?) -> Void)?
    // About a copy's setup, or merging it into its original.
    var onCopyWork: ((CopyWorkReply) -> Void)?
    // A copy went, but its cleanup script failed.
    var onRemoveWarning: ((_ warning: String) -> Void)?
    // A link's site icon arrived, as a data URL (nil when the site has none).
    var onLinkIcon: ((_ url: String, _ icon: String?) -> Void)?
    var onFile: ((_ project: String, _ path: String, _ text: String?) -> Void)?
    // A work-status write settled (error nil on success).
    var onSetWorkStatus: ((_ project: String, _ error: String?) -> Void)?
    // An auto pull choice write settled (error nil on success).
    var onSetAutoPull: ((_ project: String, _ error: String?) -> Void)?
    // The Claude Account menu's accounts arrived (nil when the Mac couldn't read them).
    var onClaudeAccounts: ((_ accounts: ClaudeAccounts?) -> Void)?
    // A Claude account choice write settled (error nil on success).
    var onSetClaudeAccount: ((_ project: String, _ error: String?) -> Void)?
    var onCodexAccounts: ((_ accounts: CodexAccounts?) -> Void)?
    var onSetCodexAccount: ((_ project: String, _ error: String?) -> Void)?
    var onGitCreateBranch: ((_ project: String, _ error: String?) -> Void)?
    var onGitAuto: ((_ project: String, _ run: GitAutoRun?, _ error: String?) -> Void)?
    var onGitAutoSwitchBase: ((_ project: String, _ base: String, _ error: String?, _ pullError: String?) -> Void)?
    // A sidebar folder mutation settled: the updated layout (on success) plus any
    // error to surface. The reply carries the fresh order/groups so no follow-up
    // `sidebar` is needed.
    var onSidebarMutation: ((_ order: [String], _ groups: [ProjectFolder], _ pins: [String]?,
                             _ error: String?) -> Void)?
    var onFileChunk: ((_ chunk: FileChunk) -> Void)?
    // Project creation / discovery + config editing replies. Reads carry a decoded
    // payload (nil on failure); writes carry only the error to surface (nil = ok).
    var onListDirs: ((_ listing: DirListing?, _ error: String?) -> Void)?
    var onMakeDir: ((_ listing: DirListing?, _ error: String?) -> Void)?
    var onListSshHosts: ((_ hosts: [SshHostInfo], _ error: String?) -> Void)?
    var onCheckSshProject: ((_ reqId: String, _ answer: SshCheckAnswer) -> Void)?
    var onMachines: ((_ machines: [RemoteMachine]) -> Void)?
    var onMachinePair: ((_ slug: String, _ offer: MachinePairOffer?, _ error: String?) -> Void)?
    var onCreateProject: ((_ name: String, _ error: String?) -> Void)?
    var onCreateSshProject: ((_ name: String, _ error: String?) -> Void)?
    var onCloneProject: ((_ name: String, _ error: String?) -> Void)?
    var onReadConfig: ((_ project: String, _ layer: String, _ content: String, _ available: Bool, _ shared: SharedStart?, _ error: String?) -> Void)?
    var onSaveConfig: ((_ project: String, _ layer: String, _ name: String, _ error: String?) -> Void)?
    var onServiceBody: ((_ project: String, _ key: String, _ body: [String: Any]?, _ source: String, _ error: String?) -> Void)?
    var onActionBody: ((_ project: String, _ key: String, _ body: [String: Any]?, _ section: String, _ source: String, _ error: String?) -> Void)?
    var onSaveService: ((_ project: String, _ key: String, _ error: String?) -> Void)?
    var onDeleteService: ((_ project: String, _ key: String, _ error: String?) -> Void)?
    var onSaveProfile: ((_ project: String, _ name: String, _ error: String?) -> Void)?
    var onDeleteProfile: ((_ project: String, _ name: String, _ error: String?) -> Void)?
    var onSaveAction: ((_ project: String, _ key: String, _ error: String?) -> Void)?
    var onDeleteAction: ((_ project: String, _ key: String, _ error: String?) -> Void)?
    // Session memory replies. `list`/`session` are nil on failure; `memoryChanged`
    // is the push carrying the OWNER folder name (a duplicate's original).
    var onMemory: ((_ project: String, _ list: MemoryList?, _ error: String?) -> Void)?
    var onMemorySession: ((_ project: String, _ name: String, _ session: MemorySession?, _ error: String?) -> Void)?
    var onMemorySave: ((_ project: String, _ name: String, _ error: String?) -> Void)?
    var onMemoryDelete: ((_ project: String, _ name: String, _ error: String?) -> Void)?
    var onMemoryChanged: ((_ project: String) -> Void)?
    var onMemorySearch: ((_ project: String, _ query: String, _ hits: [MemorySearchHit]?, _ error: String?) -> Void)?
    var onLpmCommandReply: ((_ reply: LpmCommandReply) -> Void)?
    var onLpmCommandsChanged: ((_ project: String) -> Void)?
    // Notes replies, one per request kind. Each carries the keys its request was
    // addressed by, since the Mac answers these off worker threads (out of order).
    var onNotesChats: ((_ project: String, _ chats: [NoteChat], _ error: String?) -> Void)?
    var onNotesCreateChat: ((_ project: String, _ chat: NoteChat?, _ error: String?) -> Void)?
    var onNotesRenameChat: ((_ project: String, _ chatId: String, _ error: String?) -> Void)?
    var onNotesPinChat: ((_ project: String, _ chatId: String, _ pinned: Bool, _ error: String?) -> Void)?
    var onNotesDeleteChat: ((_ project: String, _ chatId: String, _ error: String?) -> Void)?
    var onNotesMessages: ((_ project: String, _ chatId: String, _ beforeId: String, _ messages: [NoteMessage], _ error: String?) -> Void)?
    var onNotesAddMessage: ((_ project: String, _ chatId: String, _ message: NoteMessage?, _ error: String?) -> Void)?
    var onNotesEditMessage: ((_ project: String, _ id: String, _ error: String?) -> Void)?
    var onNotesDeleteMessage: ((_ project: String, _ id: String, _ error: String?) -> Void)?
    var onNotesSearch: ((_ project: String, _ query: String, _ hits: [NoteSearchHit], _ error: String?) -> Void)?
    var onNotesMentions: ((_ reqId: String, _ notes: [MentionNote]?, _ error: String?) -> Void)?
    var onNotesSearchOthers: ((_ project: String, _ query: String, _ hits: [NoteSearchHit]) -> Void)?
    var onNotesAttachment: ((_ project: String, _ hash: String, _ data: String?, _ error: String?) -> Void)?

    private var endpoint: Endpoint
    private var credential: MacCredential?
    private var pairingCode: String?
    // Non-nil while an approve-on-Mac pairing is in flight: the device name sent in
    // the first `pairRequest` frame. This mode never auto-retries (a retry would
    // pop a second Allow dialog) and never runs the connect watchdog (approval can
    // take longer than it); the pair guard below bounds it instead.
    private var pairRequestName: String?
    // Non-nil while re-pairing a Mac this phone already has a (now-rejected)
    // credential for: the device id the Mac should drop as it mints the new one,
    // sent as the optional `replaces` key on the pair/pairRequest frame. Older
    // Macs ignore the key and simply keep the dead record.
    private var replacesDeviceId: String?
    private var pairGuard: DispatchWorkItem?
    private let pairGuardTimeout: TimeInterval = 35
    private var deviceName: String
    private var session: URLSession!
    private var task: URLSessionWebSocketTask?
    private var subscribed = Set<String>() // termIds we auto-re-sub on reconnect
    // Terminals the phone shows as a chat, which reads without holding control.
    private var chatViews = Set<String>()
    // Terminals still read though nobody sees them, which don't hold control either.
    private var unseen = Set<String>()
    private var watchedProjects = Set<String>() // projects we auto-re-watch on reconnect
    // How far into each terminal's output stream this phone has applied, so a
    // re-subscribe (reconnect, unlock, dropped frames) asks for the missed slice
    // rather than a full screen replay — which resets the emulator and can only
    // approximate what a running full-screen program thinks it drew. Absent for a
    // terminal whose Mac doesn't stamp offsets (older desktop, demo mode), which
    // turns the tracking off for that terminal.
    private var streamOffset: [String: Int] = [:]
    // Terminals with a `sub` in flight. The reply carries everything the desktop
    // had queued for us when it answered, so output arriving before it is already
    // included and would otherwise apply twice; hold it until the seed lands. This
    // also collapses a burst of gap-triggered resyncs into a single request.
    private var awaitingSeed = Set<String>()
    private(set) var state: State = .idle
    /// The last frame or heartbeat reply from the Mac. A link found dead on the
    /// way back from the background was last current then, not when noticed.
    private(set) var lastHeard: Date?
    /// What the Mac said it answers in its `paired`/`ready` frame.
    private(set) var hostFeatures = Set<String>()
    static let serviceLogsWatchFeature = "serviceLogsWatch"
    static let serviceRestartFeature = "serviceRestart"
    static let agentAnswersFeature = "agentAnswers"
    static let sessionAnswersFeature = "sessionAnswers"
    static let agentConversationFeature = "agentConversation"
    static let conversationImagesFeature = "conversationImages"
    /// The Mac reads a subagent's own conversation, named with `agent`.
    static let conversationAgentsFeature = "conversationAgents"
    static let restartTerminalFeature = "restartTerminal"
    /// The Mac restarts an agent that still runs, once its turn is over.
    static let restartAgentFeature = "restartAgent"
    static let projectAboutFeature = "projectAbout"
    /// The Mac takes `setCopyPorts` and lists each copy's own ports.
    static let copyPortsFeature = "copyPorts"
    /// The Mac reads and saves the scripts a project's copies run.
    static let copyScriptsFeature = "copyScripts"
    static let linkIconFeature = "linkIcon"
    static let agentLaunchFeature = "agentLaunch"
    static let launchAccountFeature = "launchAccount"
    static let agentSessionsFeature = "agentSessions"
    static let chatSearchFeature = "chatSearch"
    static let actionPromptFeature = "actionPrompt"
    static let typedTerminalFeature = "terminalTyped"
    static let listDirFeature = "listDir"
    static let locatePathFeature = "locatePath"
    static let tabMenuFeature = "tabMenu"
    static let moveTabFeature = "moveTab"
    static let continueInAgentFeature = "continueInAgent"
    static let closeWhenDoneFeature = "closeWhenDone"
    static let revealTabFeature = "revealTab"
    static let tabAccountFeature = "tabAccount"
    static let limitWaysFeature = "limitWays"
    static let answerAgentFeature = "answerAgent"
    static let rewindAgentFeature = "rewindAgent"
    /// The Mac stops an agent and takes the prompt it hands back out of its input box.
    static let stopAgentFeature = "stopAgent"
    /// The Mac starts agents in a permission mode, says the one Claude Code is in, and switches it.
    static let agentModeFeature = "agentMode"
    /// The Mac says what a chat's agent runs on, and switches its model and level.
    static let chatModelFeature = "chatModel"
    /// The Mac undoes an agent's turn from the files lpm saved as it started.
    static let undoTurnFeature = "undoTurn"
    /// The Mac undoes one file of a turn.
    static let undoFileFeature = "undoFile"
    /// The Mac takes a message Claude Code hasn't read yet out of its queue.
    static let takeBackFeature = "takeBack"
    /// The Mac reads and writes the MCP servers Claude Code and Codex start.
    static let mcpServersFeature = "mcpServers"
    static let agentStatusFeature = "agentStatus"
    static let liveActivityFeature = "liveActivity"
    /// The Mac starts this phone's Live Activity with its push-to-start token.
    static let liveActivityStartFeature = "liveActivityStart"
    /// The Mac sends its Live Activity updates again every few minutes while agents work.
    static let liveActivityRefreshFeature = "liveActivityRefresh"
    /// The Mac keeps the number of waiting agents on this phone's app icon current.
    static let iconCountFeature = "iconCount"
    static let weeklyRecapFeature = "weeklyRecap"
    /// The Mac says what a start would miss, and sorts it out when asked.
    static let startCheckFeature = "startCheck"
    /// `startCheck` may name one service, for its ports.
    static let startCheckServiceFeature = "startCheckService"
    static let recapMonthFeature = "recapMonth"
    static let limitRemindersFeature = "limitReminders"
    static let readUsageFeature = "readUsage"
    static let codexAccountsFeature = "codexAccounts"
    /// The Mac lets an organization's Claude account take turns when the phone says so.
    static let allowClaudeAccountFeature = "allowClaudeAccount"
    static let generateApprovalFeature = "generateApproval"
    static let signinApprovalFeature = "signinApproval"
    static let signinStopFeature = "signinStop"
    /// The Mac shares a tab with someone: `tabShares`, `shareTab`, `shareEdit`.
    static let tabShareFeature = "tabShare"
    static let wakeFeature = "wake"
    static let agentArchiveFeature = "agentArchive"
    static let finishPausedFeature = "finishPaused"
    /// The Mac pauses every automation at once: `pauseJobs` and `resumeJobs`.
    static let pauseJobsFeature = "pauseJobs"
    /// The Mac leaves out one run of an automation: `skipJobRun`.
    static let skipJobRunFeature = "skipJobRun"
    /// What recent mail would have started an automation: `mailPreview`.
    static let mailPreviewFeature = "mailPreview"
    /// A skill an automation's prompt starts with is filled in on each run.
    static let jobSkillsFeature = "jobSkills"
    static let projectPinsFeature = "projectPins"
    static let notesPinFeature = "notesPin"
    /// The Mac searches the notes of the other projects too.
    static let notesSearchOthersFeature = "notesSearchOthers"
    static let notesMentionsFeature = "notesMentions"
    /// The Mac looks through the whole text of the memory sessions: `memorySearch`.
    static let memorySearchFeature = "memorySearch"
    static let gitHistoryFeature = "gitHistory"
    static let gitHistorySearchFeature = "gitHistorySearch"
    /// `gitBranchPulls`: the pull request made from each branch.
    static let gitBranchPullsFeature = "gitBranchPulls"
    /// `issue` on `gitCreateBranch`: the issue a new branch is for.
    static let gitBranchIssueFeature = "gitBranchIssue"
    static let gitChecksFeature = "gitChecks"
    static let gitCommitChecksFeature = "gitCommitChecks"
    static let gitMergeFeature = "gitMerge"
    // `gitMergePrWhenReady`, `gitMergePrCancel`, `bypass` on `gitMergePr`, and
    // `gitMergeWatch` frames.
    static let gitMergeWhenReadyFeature = "gitMergeWhenReady"
    static let ciFixLoopFeature = "ciFixLoop"
    static let keepAwakeFeature = "keepAwake"
    static let powerFeature = "power"
    // `disk` and `diskClean`, and the `disk` push.
    static let diskCleanFeature = "diskClean"
    // Only the login helper answers it: its `ready` names nothing else.
    static let launchLpmFeature = "launchLpm"
    static let lpmCommandsFeature = "lpmCommands"
    static let lpmOtherSkillsFeature = "lpmOtherSkills"
    static let lpmNestedFoldersFeature = "lpmNestedFolders"
    static let lpmCommandUsedFeature = "lpmCommandUsed"
    static let lpmSkillUpdatesFeature = "lpmSkillUpdates"
    /// The Mac says what a skill's newer version changes.
    static let lpmSkillChangesFeature = "lpmSkillChanges"
    /// The Mac keeps whether agents may use a skill on their own.
    static let lpmSkillAgentUseFeature = "lpmSkillAgentUse"
    static let dictationFeature = "dictation"
    static let agentDialogFeature = "agentDialog"
    /// The Mac reads Claude Code's question form (tabs, preview, note) and works it.
    static let agentDialogFormFeature = "agentDialogForm"
    /// The Mac marks a dialog's text boxes and "Chat about this", and writes an answer in a box.
    static let agentDialogInputFeature = "agentDialogInput"
    /// The Mac marks the answers Tab amends, and writes words for the agent with one.
    static let agentDialogAmendFeature = "agentDialogAmend"
    /// The Mac reads an MCP server's form and fills it in.
    static let agentDialogMcpFormFeature = "agentDialogMcpForm"
    /// The Mac reads the question an agent asks before it starts, and answers it.
    static let agentDialogStartFeature = "agentDialogStart"
    static let gitDiscardFilesFeature = "gitDiscardFiles"
    /// The Mac lists a stopped merge's conflicts and works through them.
    static let gitConflictsFeature = "gitConflicts"
    static let actionPopupFeature = "actionPopup"
    static let actionAppFeature = "actionApp"
    static let gitScanSecretsFeature = "gitScanSecrets"
    /// `gitFileParts`, and commits of only some of a file's changes. An older Mac would
    /// commit without the picks and say nothing.
    static let gitCommitPartsFeature = "gitCommitParts"
    static let gitBranchDiffFeature = "gitBranchDiff"
    /// `gitTurnFiles` and `gitTurnDiffs`: what the last turn an agent took changed.
    static let gitLastTurnFeature = "gitLastTurn"
    /// `envSecrets`, `envSecretSave`, `onePasswordItems` and `onePasswordFields`: a
    /// service's secrets kept in 1Password or the Mac's Keychain.
    static let envSecretsFeature = "envSecrets"
    static let gitPrDiscussionFeature = "gitPrDiscussion"
    /// `gitReviewThreads`, `gitReviewReply` and `gitReviewResolve`: the review comments
    /// still open on the pull request, answered and resolved from the phone.
    static let gitReviewThreadsFeature = "gitReviewThreads"
    /// `prReviewRequests`, `prReview`, `prFiles`, `prSubmitReview`, `prReviewers`,
    /// `prSetReviewers` and `prUpdateBranch`: other people's pull requests reviewed
    /// from the phone, and your own given reviewers and its base branch's changes.
    static let prReviewFeature = "prReview"
    /// `git` on `fileChunk`: a changed picture, before and after.
    static let gitPicturesFeature = "gitPictures"
    static let gitIssuesFeature = "gitIssues"
    /// `mergedCopies`, and `names` on `remove`: the desktop's offer to remove copies
    /// whose pull request has merged.
    static let mergedCopiesFeature = "mergedCopies"
    /// A copy's `setup`, what it prints and stopping it.
    static let copySetupFeature = "copySetup"
    /// Merging a copy's commits into the project it was made from.
    static let copyMergeFeature = "copyMerge"
    /// `prompts` on `duplicate`: a task of its own for each copy.
    static let copyPromptsFeature = "copyPrompts"
    /// `startFromIssue`: an agent started on an issue, in a worktree on its branch.
    static let startFromIssueFeature = "startFromIssue"
    /// `from` on `startFromIssue`: the branch its worktree starts from.
    static let worktreeFromFeature = "worktreeFrom"
    static let gitCheckLogFeature = "gitCheckLog"
    static let writeFileFeature = "writeFile"
    /// `makeDir`: New Folder… in the folder picker.
    static let makeDirFeature = "makeDir"
    /// `checkSshProject`: an SSH project's login and folder tried before it is added.
    static let checkSshProjectFeature = "checkSshProject"
    static let talkFeature = "talk"
    /// `current` on `talkPlan`: a plan changed by saying what to change.
    static let talkChangeFeature = "talkChange"
    // `runAfterList`, `runAfterOptions`, `runAfterArm`, `runAfterCancel` and
    // `runAfter` frames.
    static let runAfterFeature = "runAfter"
    // `tellWhen`, `tellWhenCancel` and `tellWhenList`, and what runs in a terminal.
    static let tellWhenFeature = "tellWhen"
    // `todos`, `todoAdd`, `todoUpdate`, `todoMove`, `todoRemove`, `todoRun` and the
    // `todos` push.
    static let todosFeature = "todos"
    // `nextOn` on `todoAdd` and `todoUpdate`: the day a to-do waits for.
    static let todosNextOnFeature = "todosNextOn"
    // `tab` on `todoRun`: a to-do the phone sent to that tab's agent itself.
    static let todoRunInTabFeature = "todoRunInTab"
    // `where: "tab"` on `todoRun`: the Mac puts a to-do in an open tab's prompt
    // box, or sends it to the tab's agent.
    static let todoRunOpenTabFeature = "todoRunOpenTab"
    // `todoResult`: what the run of a to-do to review left.
    static let todoResultFeature = "todoResult"
    /// `profiles` on `saveService`: the profiles the service starts with.
    static let serviceProfilesFeature = "serviceProfiles"
    // `queued`, `queuePrompt`, `queuedSendNow`, `queuedRemove` and the `queued`
    // push: prompts sent while an agent works wait on the Mac for it to finish.
    static let queuedPromptsFeature = "queuedPrompts"
    // `historyRestore`, `deleted` in `historyDelete`'s answer, and `draft` on the prompts
    // sent, saved and queued: Undo for a deleted message, and a draft that is sent once.
    static let historyRestoreFeature = "historyRestore"
    // `historyRenameFolder`: a new name for a folder of prompts.
    static let historyRenameFolderFeature = "historyRenameFolder"

    private var pending = PendingSends()

    // Reconnection. Over a cellular Tailscale path the tunnel flaps (direct ↔
    // DERP), so a connection can establish and drop within seconds; the client
    // retries with exponential backoff instead of dying on the first failure.
    // `wantConnected` is true between connect() and disconnect()/logout and gates
    // every retry, so an intentional teardown never resurrects the socket.
    private var wantConnected = false
    private var retryAttempt = 0
    private var reconnectWork: DispatchWorkItem?
    private var connectWatchdog: DispatchWorkItem?
    private var heartbeat: DispatchSourceTimer?
    private var heartbeatDeadline: DispatchWorkItem?
    private var heartbeatArmedAt: Date?
    private var probeDeadline: DispatchWorkItem?
    private let connectTimeout: TimeInterval = 10
    private let heartbeatInterval: TimeInterval = 20
    // Lenient (Tailscale over cellular can have multi-second RTT), but far
    // shorter than the minutes a black-holed path leaves a ping completion
    // unfired.
    private let heartbeatPongTimeout: TimeInterval = 10
    // Queued work doesn't run while the app is suspended, so a pong deadline can
    // thaw arbitrarily late on resume with nothing wrong with the link. Overshoot
    // past this much is read as "we were suspended", not "the pong never came" —
    // a real dead link overshoots by milliseconds, not by 3x.
    private var heartbeatSuspendSlack: TimeInterval { heartbeatPongTimeout * 3 }
    private let probeTimeout: TimeInterval = 4
    private let baseBackoff: TimeInterval = 1.5
    private let maxBackoff: TimeInterval = 20
    // A refusal means the Mac answered and only lpm isn't listening (restarting
    // for an update, or quit), so a retry costs one local round trip and lpm
    // should be picked up within seconds of coming back.
    private let refusedMaxBackoff: TimeInterval = 4
    // After a quick retry fails, stop pretending and surface an honest error
    // (while still retrying underneath), so the UI never spins forever. The
    // status bar already says "connecting" after a couple of seconds.
    private let patientAttempts = 1

    static let offlineHint = "Can't reach your Mac. On cellular, make sure Tailscale is connected on both devices."

    // Sentinel failure reasons for certificate-pinning aborts, mapped to
    // user-facing copy by the model. `identityChangedError` is a reconnect whose
    // cert no longer matches the stored pin; `pairMismatchError` is a QR pairing
    // whose cert didn't match the fingerprint the QR advertised.
    static let identityChangedError = "identity-changed"
    static let pairMismatchError = "pair-mismatch"

    // Sentinel hints for retryable failures where the Mac *did* answer, so the
    // generic "none of its addresses responded" would be misleading:
    // `secureFailedError` — TCP connected but the secure handshake failed (e.g.
    // the Mac's identity was reset, or mismatched app/Mac versions);
    // `refusedError` — the machine is reachable but nothing accepts on the port
    // (lpm not running, or a stale port after a dev/prod port change).
    static let secureFailedError = "secure-failed"
    static let refusedError = "connection-refused"

    // Sentinel `onPairDenied` reason for an address the phone can't even form a
    // URL from, alongside the wire reasons ("busy", "declined", "timeout"). Only
    // an approve-on-Mac pairing can reach it: code pairing probes its addresses
    // first, so an unusable one is already rejected there.
    static let badAddressReason = "bad-address"

    // Sentinel for the Mac rejecting this device's credential: it no longer holds
    // a paired record for this phone, so retrying the same credential can never
    // succeed. Mapped to user-facing copy by the model, which turns it into a
    // "pair again" prompt.
    static let unauthorizedError = "device-unauthorized"

    // Sentinel for a Mac that removed this phone, answering a pairing code
    // another Mac armed for it or a connection carried through another Mac. Only
    // pairing on that Mac itself lets the phone back in.
    static let revokedError = "device-revoked"

    // Failures the Mac reports in an `error` frame during pairing, and the one
    // this client raises when it has nothing to authenticate with.
    static let pairingRejectedError = "pairing rejected"
    static let pairingUnavailableError = "pairing unavailable"
    static let noCredentialError = "no credential"

    // A connection through the Mac to one of its machines (`relay`): the Mac
    // isn't connected to the machine right now, which it may be again any
    // moment, or the machine's lpm is too old to be opened this way.
    static let relayOfflineError = "relay-offline"
    static let relayUnsupportedError = "relay-unsupported"

    /// True for any of the retryable "offline" hints — the states the model's
    /// stale-host repick and mDNS recovery should react to, not just the generic
    /// unreachable one (a refused port is exactly what recovery can heal).
    static func isOfflineHint(_ msg: String) -> Bool {
        msg == offlineHint || msg == secureFailedError || msg == refusedError
    }

    // What the most recent transport failure looked like, refreshed on every
    // failed attempt and reported once retries stop being patient.
    private var failureHint = LpmClient.offlineHint
    // This attempt goes through the built-in Tailscale node's loopback bridge,
    // where a tailnet that can't reach the Mac surfaces as a failed TLS
    // handshake rather than as an unreachable host.
    private var dialedThroughTailnet = false

    /// The URLSession error code behind the most recent transport failure, for
    /// the model to append to the offline message — "secure connection failed"
    /// alone isn't enough to tell a refused certificate from a broken handshake
    /// when someone reports the screen.
    private(set) var lastTransportErrorCode: Int?

    /// The full nested error-code chain of the most recent transport failure
    /// (e.g. "-1200/-9816"): the deepest codes name the exact TLS failure, which
    /// the top-level URLSession code alone can't.
    private(set) var lastTransportErrorChain: String?

    /// Walks NSUnderlyingError to the deepest cause, joining the codes.
    private static func errorChain(_ error: Error?) -> String? {
        guard var e = error as NSError? else { return nil }
        var parts = ["\(e.code)"]
        while let u = e.userInfo[NSUnderlyingErrorKey] as? NSError {
            e = u
            parts.append("\(e.code)")
        }
        return parts.joined(separator: "/")
    }

    // Set by a `bye` until the Mac shows it is still there.
    private var farewellPending = false

    // The auth/pair frame for the current attempt, transmitted only once the
    // socket reports open (see startAttempt for why it can't be sent earlier).
    private var pendingHandshakeFrame: String?
    // The handshake is `auth` or `relay`, whose `ready` times the first round
    // trip, and when it went out.
    private var handshakeIsAuth = false
    private var signedInAway = false
    private var authSentAt: Date?

    /// This device's id (once paired/authenticated), for comparing against a
    /// terminal's control owner.
    var deviceId: String? { credential?.deviceId }

    // Trust evaluation for the wss:// link. Owns the pin comparison during the TLS
    // handshake and captures the observed leaf-cert fingerprint so the model can
    // pin it (TOFU) after auth succeeds. Held strongly here (and by the session);
    // its back-reference to us is weak, so no retain cycle keeps this client alive.
    private let pinning: PinningDelegate

    /// The leaf-cert fingerprint observed on this connection's TLS handshake, once
    /// it has completed. The model reads it after a `paired`/`ready` reply to pin it.
    var observedFingerprint: String? { pinning.observed }

    // Non-nil in offline Demo Mode: outbound frames route here instead of a socket,
    // and `connect()` injects a scripted `ready` instead of dialing (no URLSession,
    // no pinning, no reconnect loop). See DemoServer.
    private let demoServer: DemoServer?

    // The machine the Mac carries this connection to, for one opened through
    // the Mac rather than paired with this phone. Nil for the Mac itself.
    private let relaySlug: String?

    init(endpoint: Endpoint, credential: MacCredential?, deviceName: String,
         pinProvider: (() -> String?)? = nil, expectedFingerprint: String? = nil,
         relay: String? = nil) {
        self.endpoint = endpoint
        self.credential = credential
        self.deviceName = deviceName
        self.relaySlug = relay
        self.demoServer = nil
        self.pinning = PinningDelegate(pinProvider: pinProvider, expected: expectedFingerprint)
        super.init()
        pinning.client = self
        let config = URLSessionConfiguration.default
        // Fail fast on a dead path rather than waiting for connectivity — the
        // reconnect loop owns retrying, and the watchdog owns the connect timeout.
        config.waitsForConnectivity = false
        config.timeoutIntervalForRequest = 30
        session = URLSession(configuration: config, delegate: pinning, delegateQueue: nil)
    }

    /// The demo Mac's alerts for lpm Link on the Watch; none on a real link.
    func demoWatchAlerts() -> [[String: Any]] { demoServer?.demoWatchAlerts() ?? [] }

    /// Build a client backed by an in-process `DemoServer` (offline Demo Mode). No
    /// socket is ever opened; a pre-set demo credential (deviceId "demo-device")
    /// makes control-ownership comparisons work before the scripted `ready` lands.
    init(demoServer: DemoServer, deviceName: String) {
        self.endpoint = Endpoint(host: "demo", port: 0)
        self.credential = MacCredential(deviceId: DemoServer.deviceId, token: "demo")
        self.deviceName = deviceName
        self.relaySlug = nil
        self.demoServer = demoServer
        self.pinning = PinningDelegate(pinProvider: nil, expected: nil)
        super.init()
        demoServer.deliver = { [weak self] text in self?.injectInbound(text) }
    }

    /// Feed a server frame into the normal inbound path (Demo Mode only): parse it
    /// and dispatch on the main queue, exactly as `receiveLoop` does for a socket.
    func injectInbound(_ text: String) {
        let frame = Wire.Inbound.parse(text)
        main { [weak self] in self?.dispatch(frame) }
    }

    /// A certificate pin check failed during the TLS handshake. Turn it into a
    /// terminal failure (no silent retry onto a possibly-impersonated Mac); the
    /// model surfaces the mismatch and offers to trust the new identity.
    func notePinMismatch(pairing: Bool) {
        main { [weak self] in
            guard let self else { return }
            self.fatal(pairing ? Self.pairMismatchError : Self.identityChangedError)
        }
    }

    /// Connect (or reconnect) for a normal, already-paired session. Idempotent:
    /// resets backoff and starts a fresh attempt, which is what foregrounding
    /// wants (a clean chance rather than continuing a long backoff).
    func connect() {
        if demoServer != nil { return connectDemo() }
        wantConnected = true
        cancelReconnect()
        startAttempt()
    }

    /// Demo Mode "connect": no socket and no auth. After a short simulated handshake
    /// inject a protocol-correct `ready` frame through the normal inbound path, so
    /// `dispatch(.ready)` runs its usual effects (state→ready, re-sub, flushPending,
    /// onIdentity). Idempotent — a re-entrant connect while live is a no-op.
    private func connectDemo() {
        wantConnected = true
        if case .ready = state { return }
        set(.connecting)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let self, self.demoServer != nil, self.wantConnected else { return }
            if case .ready = self.state { return }
            self.injectInbound(Wire.json([
                "t": "ready", "serverId": DemoServer.serverId, "serverName": DemoServer.serverName,
                "features": [ChunkedUpload.feature, Self.serviceLogsWatchFeature, Self.serviceRestartFeature, Self.agentAnswersFeature, Self.sessionAnswersFeature, Self.answerAgentFeature,
                             Self.agentConversationFeature, Self.conversationAgentsFeature, Self.rewindAgentFeature,
                             Self.agentStatusFeature,
                             Self.restartTerminalFeature, Self.restartAgentFeature, Self.agentLaunchFeature, Self.launchAccountFeature, Self.agentModeFeature,
                             Self.chatModelFeature,
                             Self.agentSessionsFeature,
                             Self.chatSearchFeature,
                             Self.actionPromptFeature, Self.typedTerminalFeature, Self.listDirFeature, Self.locatePathFeature, Self.tabMenuFeature,
                             Self.moveTabFeature, Self.continueInAgentFeature, Self.closeWhenDoneFeature, Self.revealTabFeature,
                             Self.tabAccountFeature, Self.limitWaysFeature,
                             Self.weeklyRecapFeature, Self.recapMonthFeature, Self.agentArchiveFeature, Self.pauseJobsFeature, Self.skipJobRunFeature, Self.jobSkillsFeature, Self.mailPreviewFeature,
                             Self.limitRemindersFeature, Self.readUsageFeature, Self.codexAccountsFeature, Self.allowClaudeAccountFeature, Self.projectPinsFeature, Self.notesPinFeature, Self.notesSearchOthersFeature, Self.notesMentionsFeature, Self.memorySearchFeature, Self.gitHistoryFeature,
                             Self.gitHistorySearchFeature, Self.gitBranchPullsFeature, Self.gitBranchIssueFeature,
                             Self.keepAwakeFeature, Self.powerFeature, Self.diskCleanFeature, Self.signinStopFeature, Self.lpmCommandsFeature, Self.lpmOtherSkillsFeature, Self.lpmNestedFoldersFeature,
                             Self.lpmSkillUpdatesFeature, Self.lpmSkillChangesFeature, Self.lpmSkillAgentUseFeature,
                             Self.gitChecksFeature, Self.gitCommitChecksFeature, Self.gitMergeFeature,
                             Self.gitMergeWhenReadyFeature,
                             Self.ciFixLoopFeature,
                             Self.agentDialogFeature, Self.agentDialogFormFeature, Self.agentDialogInputFeature,
                             Self.agentDialogAmendFeature,
                             Self.gitDiscardFilesFeature, Self.gitConflictsFeature,
                             Self.actionPopupFeature,
                             Self.actionAppFeature,
                             Self.gitScanSecretsFeature, Self.gitCommitPartsFeature,
                             Self.gitBranchDiffFeature, Self.gitLastTurnFeature, Self.envSecretsFeature, Self.gitPrDiscussionFeature,
                             Self.gitReviewThreadsFeature, Self.prReviewFeature, Self.gitPicturesFeature, Self.gitIssuesFeature, Self.startFromIssueFeature,
                             Self.worktreeFromFeature, Self.mergedCopiesFeature,
                             Self.copySetupFeature, Self.copyMergeFeature, Self.copyPromptsFeature,
                             Self.gitCheckLogFeature, Self.writeFileFeature, Self.makeDirFeature, Self.checkSshProjectFeature, Self.talkFeature, Self.talkChangeFeature,
                             Self.runAfterFeature, Self.tellWhenFeature, Self.todosFeature, Self.todosNextOnFeature,
                             Self.todoRunInTabFeature, Self.todoRunOpenTabFeature, Self.todoResultFeature,
                             Self.serviceProfilesFeature,
                             Self.queuedPromptsFeature, Self.historyRestoreFeature,
                             Self.historyRenameFolderFeature, Self.projectAboutFeature,
                             Self.linkIconFeature, Self.copyPortsFeature, Self.copyScriptsFeature, Self.undoTurnFeature,
                             Self.undoFileFeature, Self.takeBackFeature, Self.conversationImagesFeature,
                             Self.mcpServersFeature, Self.startCheckFeature, Self.startCheckServiceFeature,
                             Self.tabShareFeature],
            ]))
        }
    }

    /// Connect to consume a one-time pairing code scanned from the desktop QR.
    /// `replaces` names a device record the Mac should retire as it mints the new
    /// one (a re-pair), so a rejected credential doesn't linger as a ghost.
    func pair(host: String, port: Int, code: String, replaces: String? = nil) {
        endpoint = Endpoint(host: host, port: port)
        pairingCode = code
        replacesDeviceId = replaces
        connect()
    }

    /// Connect for approve-on-Mac pairing: send a `pairRequest`, then wait (up to
    /// the pair guard) for the Mac to accept + the user to Allow. No code involved.
    func pairRequest(host: String, port: Int, replaces: String? = nil) {
        endpoint = Endpoint(host: host, port: port)
        pairRequestName = deviceName
        replacesDeviceId = replaces
        connect()
    }

    /// Force an immediate reconnect attempt (the "Retry" button) — skips any
    /// pending backoff wait.
    func retryNow() {
        cancelReconnect()
        wantConnected = true
        startAttempt()
    }

    /// Dial a different saved address for the same Mac now, keeping everything
    /// this connection was watching, so a phone that changed networks resumes its
    /// terminals instead of starting over.
    func move(to host: String) {
        endpoint = Endpoint(host: host, port: endpoint.port)
        retryNow()
    }

    /// The address this client dials.
    var host: String { endpoint.host }

    /// A `verifyNow` probe is still out: the link may already be dead.
    var isVerifying: Bool { probeDeadline != nil }

    /// Foreground probe: a `.ready` state after the app was backgrounded is often
    /// stale — iOS kills the socket within seconds, and a half-open cellular path
    /// even accepts sends — so a plain "already ready" check would leave the UI
    /// frozen until the next heartbeat notices. Ping now, with a short deadline of
    /// its own (on a dead path the ping itself can hang far longer than the user
    /// will wait), and hand a failure to the normal reconnect loop.
    func verifyNow() {
        if demoServer != nil { return } // the demo link never goes stale
        guard case .ready = state, let t = task, probeDeadline == nil else { return }
        let deadline = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.probeDeadline = nil
            guard t === self.task else { return }
            self.transientFailure("probe timeout")
        }
        probeDeadline = deadline
        DispatchQueue.main.asyncAfter(deadline: .now() + probeTimeout, execute: deadline)
        t.sendPing { [weak self] err in
            self?.main {
                guard let self else { return }
                self.probeDeadline?.cancel()
                self.probeDeadline = nil
                guard t === self.task else { return }
                if let err { self.transientFailure("probe failed", error: err) }
            }
        }
    }

    func disconnect() {
        wantConnected = false
        pairRequestName = nil
        replacesDeviceId = nil
        pairGuard?.cancel(); pairGuard = nil
        cancelReconnect()
        teardownTask()
        pending.clear()
        set(.idle)
    }

    /// Retire this client for good: disconnect, then invalidate the URLSession so
    /// it releases its strong reference to the pinning delegate. For throwaway
    /// clients only (the push registrar's per-Mac connections) — the app's live
    /// client is reconnected, never retired.
    func shutdown() {
        disconnect()
        session?.invalidateAndCancel()
    }

    // MARK: connection lifecycle

    private func startAttempt() {
        // An unparseable host (e.g. an IPv6 literal a Mac advertised while this
        // build can't form its URL) must fail like any unreachable candidate —
        // retryable, so the model's stale-host repick tries the other saved
        // addresses — not dead-end the state machine. During approve-on-Mac
        // pairing there are no other addresses to fall back to, and routing it
        // through `transientFailure` would report the address problem as the Mac
        // never answering, so name it for what it is.
        guard let url = endpoint.dialURL() else {
            if pairRequestName != nil { return failPair(Self.badAddressReason) }
            return transientFailure("bad host")
        }
        dialedThroughTailnet = url.host() != endpoint.host && url.host() == "127.0.0.1"
        teardownTask()
        set(.connecting)
        let task = session.webSocketTask(with: url)
        // URLSession defaults this to 1MiB and fails the receive — killing the
        // connection — for anything larger. A batched gitDiffs reply or a notes
        // attachment clears that easily. 16MiB matches the largest frame the Mac
        // will write, so the ceiling is the desktop's cap rather than this one.
        task.maximumMessageSize = 16 * 1024 * 1024
        self.task = task
        // Handshake: pair-request (approve-on-Mac), pair (one-time code), else auth.
        // Held until the socket reports open (`noteOpened`) rather than sent right
        // after resume: on a slow path (cellular via Tailscale) a send issued
        // while the TLS handshake is still in flight can fail and tear down a
        // connection that was about to succeed — the exact away-from-home case.
        let phoneId = Keychain.phoneId
        handshakeIsAuth = pairRequestName == nil && pairingCode == nil && credential != nil
        if let name = pairRequestName {
            pendingHandshakeFrame = Wire.pairRequest(name: name, phoneId: phoneId, replaces: replacesDeviceId)
        } else if let code = pairingCode {
            pendingHandshakeFrame = Wire.pair(code: code, name: deviceName, phoneId: phoneId,
                                              replaces: replacesDeviceId)
        } else if let c = credential, let slug = relaySlug {
            pendingHandshakeFrame = Wire.relay(deviceId: c.deviceId, token: c.token, slug: slug, phoneId: phoneId)
        } else if let c = credential {
            signedInAway = !inForeground
            pendingHandshakeFrame = Wire.auth(deviceId: c.deviceId, token: c.token, phoneId: phoneId,
                                              away: signedInAway)
        } else {
            return fatal(Self.noCredentialError)
        }
        task.resume()
        receiveLoop(task)
        // Approve-on-Mac waits on the user, which outlasts the connect watchdog —
        // the pair guard bounds that mode instead.
        if pairRequestName != nil { armPairGuard() } else { startWatchdog() }
    }

    /// Bound an approve-on-Mac pairing so a silent Mac can't hang the UI: if neither
    /// a `paired` nor a `pairDenied` lands in time, surface a timeout and tear down.
    private func armPairGuard() {
        pairGuard?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.pairRequestName != nil else { return }
            self.failPair("timeout")
        }
        pairGuard = work
        DispatchQueue.main.asyncAfter(deadline: .now() + pairGuardTimeout, execute: work)
    }

    /// End an in-flight approve-on-Mac pairing without success: stop retrying, tear
    /// the socket down, and report the reason.
    private func failPair(_ reason: String, message: String? = nil) {
        pairRequestName = nil
        replacesDeviceId = nil
        pairGuard?.cancel(); pairGuard = nil
        wantConnected = false
        cancelReconnect()
        teardownTask()
        pending.clear()
        set(.idle)
        onPairDenied?(reason, message)
    }

    /// Reached `ready` (or `paired`): the link is live. Clear backoff and start
    /// the heartbeat that keeps the tunnel warm and detects silent drops.
    private func onConnected() {
        retryAttempt = 0
        failureHint = Self.offlineHint
        connectWatchdog?.cancel(); connectWatchdog = nil
        startHeartbeat()
    }

    /// A retryable failure — transport dropped, a send/ping failed, or the connect
    /// watchdog fired. Tears down and schedules a backoff retry (unless we've been
    /// intentionally disconnected). When the transport handed us an error, keep
    /// its shape so the eventual offline message can say *how* it failed —
    /// "unreachable", "secure handshake failed", and "refused" need different
    /// user action.
    private func transientFailure(_ reason: String, error: Error? = nil) {
        if !dialedThroughTailnet, (error as NSError?)?.code == NSURLErrorCannotConnectToHost {
            checkRefused()
        } else {
            failureHint = dialedThroughTailnet ? Self.offlineHint : Self.classifyFailure(error)
        }
        lastTransportErrorCode = (error as NSError?).flatMap {
            $0.domain == NSURLErrorDomain ? $0.code : nil
        }
        lastTransportErrorChain = Self.errorChain(error)
        // A dropped socket during approve-on-Mac pairing must not retry (a retry
        // pops a fresh Allow dialog); surface it as a no-answer timeout instead.
        if pairRequestName != nil { failPair("timeout"); return }
        teardownTask()
        guard wantConnected else { return }
        scheduleReconnect(reason)
    }

    /// The Mac answered but can't reach the machine this connection goes on to.
    /// Retried like a machine that isn't answering, without blaming the network.
    private func relayUnavailable() {
        failureHint = Self.relayOfflineError
        lastTransportErrorCode = nil
        lastTransportErrorChain = nil
        teardownTask()
        guard wantConnected else { return }
        scheduleReconnect(Self.relayOfflineError)
    }

    /// -1200...-1206 is URLSession's TLS band (handshake failed, cert rejected,
    /// bad date, ...). A nil or unrecognized error resets to the generic hint so
    /// a stale classification never outlives the failure mode that produced it.
    private static func classifyFailure(_ error: Error?) -> String {
        guard let e = error as NSError?, e.domain == NSURLErrorDomain else {
            return offlineHint
        }
        if (NSURLErrorClientCertificateRequired ... NSURLErrorSecureConnectionFailed)
            .contains(e.code) {
            return secureFailedError
        }
        return offlineHint
    }

    /// Whether "couldn't connect" means nothing listens there or nobody is there. Until
    /// that's known the last attempt's answer stands, so the message doesn't flicker.
    private func checkRefused() {
        if failureHint != Self.refusedError { failureHint = Self.offlineHint }
        let host = endpoint.host, port = endpoint.port
        PortCheck.refuses(host: host, port: port) { [weak self] refused in
            guard let self, self.wantConnected, self.state != .ready,
                  self.endpoint.host == host, self.endpoint.port == port else { return }
            let hint = refused ? Self.refusedError : Self.offlineHint
            guard hint != self.failureHint else { return }
            self.failureHint = hint
            if case .failed = self.state { self.set(.failed(hint)) }
        }
    }

    /// A terminal failure — the server rejected our auth/pairing, or the endpoint
    /// is unusable. Stop retrying; the user must act (re-pair / fix the address).
    private func fatal(_ msg: String) {
        wantConnected = false
        cancelReconnect()
        teardownTask()
        pending.clear()
        set(.failed(msg))
    }

    private func scheduleReconnect(_ reason: String) {
        guard wantConnected, reconnectWork == nil else { return }
        retryAttempt += 1
        let cap = failureHint == Self.refusedError ? refusedMaxBackoff : maxBackoff
        let capped = min(baseBackoff * pow(2, Double(retryAttempt - 1)), cap)
        let delay = capped * Double.random(in: 0.85...1.15)
        // Stay hopeful ("connecting") for the first few fast retries; after that,
        // show the honest offline hint while the slow retries continue underneath.
        set(retryAttempt <= patientAttempts ? .connecting : .failed(failureHint))
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.reconnectWork = nil
            guard self.wantConnected else { return }
            self.startAttempt()
        }
        reconnectWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func startWatchdog() {
        connectWatchdog?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.wantConnected else { return }
            if case .ready = self.state { return }
            self.transientFailure("timed out")
        }
        connectWatchdog = work
        DispatchQueue.main.asyncAfter(deadline: .now() + connectTimeout, execute: work)
    }

    private func startHeartbeat() {
        if demoServer != nil { return } // no socket to keep warm in Demo Mode
        stopHeartbeat()
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + heartbeatInterval, repeating: heartbeatInterval)
        timer.setEventHandler { [weak self] in
            guard let self, let t = self.task else { return }
            // A ping still outstanding from the previous tick is already a dead
            // link — fail now rather than stack a second ping onto it. Unless the
            // whole app was suspended through the wait, in which case nothing was
            // measured and the resume probe decides.
            guard self.heartbeatDeadline == nil else {
                if self.wasSuspendedSinceArming { self.deferToResumeProbe() } else {
                    self.transientFailure("ping timeout")
                }
                return
            }
            // On a black-holed path (wedged tunnel, WiFi→cellular hop with no
            // RST) the ping completion never fires at all, so a deadline — the
            // `verifyNow` pattern — is what actually detects the drop.
            let deadline = DispatchWorkItem { [weak self] in
                guard let self else { return }
                let suspended = self.wasSuspendedSinceArming
                self.heartbeatDeadline = nil
                self.heartbeatArmedAt = nil
                guard t === self.task else { return }
                if suspended { self.verifyNow() } else { self.transientFailure("ping timeout") }
            }
            self.heartbeatDeadline = deadline
            self.heartbeatArmedAt = Date()
            DispatchQueue.main.asyncAfter(deadline: .now() + self.heartbeatPongTimeout, execute: deadline)
            let sentAt = Date()
            t.sendPing { [weak self] err in
                let ms = Int((Date().timeIntervalSince(sentAt) * 1000).rounded())
                self?.main {
                    guard let self, t === self.task else { return }
                    let suspended = self.wasSuspendedSinceArming
                    self.heartbeatDeadline?.cancel()
                    self.heartbeatDeadline = nil
                    self.heartbeatArmedAt = nil
                    if let err { self.transientFailure("ping failed", error: err); return }
                    self.noteStillThere()
                    if !suspended { self.onLatency?(ms) }
                }
            }
        }
        timer.resume()
        heartbeat = timer
    }

    /// True when far more wall time passed since the outstanding ping was armed
    /// than its deadline allows — the app was suspended through the wait, so the
    /// missing pong measures nothing about the link.
    private var wasSuspendedSinceArming: Bool {
        guard let armed = heartbeatArmedAt else { return false }
        return Date().timeIntervalSince(armed) > heartbeatSuspendSlack
    }

    /// Drop a ping whose wait was slept through and re-test the link with the
    /// bounded resume probe instead of declaring a failure the wait never proved.
    private func deferToResumeProbe() {
        heartbeatDeadline?.cancel()
        heartbeatDeadline = nil
        heartbeatArmedAt = nil
        verifyNow()
    }

    private func stopHeartbeat() {
        heartbeat?.cancel()
        heartbeat = nil
        heartbeatDeadline?.cancel()
        heartbeatDeadline = nil
        heartbeatArmedAt = nil
    }

    private func cancelReconnect() {
        reconnectWork?.cancel(); reconnectWork = nil
        retryAttempt = 0
    }

    private func teardownTask() {
        connectWatchdog?.cancel(); connectWatchdog = nil
        probeDeadline?.cancel(); probeDeadline = nil
        stopHeartbeat()
        pendingHandshakeFrame = nil
        authSentAt = nil
        task?.cancel(with: .goingAway, reason: nil)
        task = nil
    }

    /// The socket finished its TLS + WebSocket handshake — now it's safe to send
    /// the auth/pair frame that opens the session.
    func noteOpened(_ opened: URLSessionWebSocketTask) {
        main { [weak self] in
            guard let self, opened === self.task,
                  let frame = self.pendingHandshakeFrame else { return }
            self.pendingHandshakeFrame = nil
            self.transmit(PendingSends.Frame(text: frame), requeueOnFailure: false)
            if self.handshakeIsAuth { self.authSentAt = Date() }
        }
    }

    // MARK: requests

    func requestProjects() { send(Wire.projects()) }
    func requestSidebar() { send(Wire.sidebar()) }
    func requestStats(days: Int, machine: String? = nil, fresh: Bool = false) {
        send(Wire.stats(days: days, machine: machine, fresh: fresh))
    }
    func requestLimits() { send(Wire.limits()) }
    func requestLimitReminders() { send(Wire.limitReminders()) }
    func requestReadUsage(_ account: String) { send(Wire.readUsage(account)) }
    func requestGenerateRequests() { send(Wire.generateRequests()) }
    func answerGenerate(id: String, decision: String, prompt: String?, key: String?) {
        send(Wire.answerGenerate(id: id, decision: decision, prompt: prompt, key: key))
    }
    func requestSignInRequests() { send(Wire.signinRequests()) }
    func answerSignIn(
        id: String, decision: String, always: Bool = false, code: String? = nil, login: String? = nil, password: String? = nil
    ) {
        send(Wire.answerSignin(id: id, decision: decision, always: always, code: code, login: login, password: password))
    }
    func stopSignins() { send(Wire.stopSignins()) }
    /// Any tab share request (built by the `Wire` share helpers).
    func sendShareRequest(_ frame: String) { send(frame) }
    func setLimitReminder(limit: String, window: String, resetsAt: Int, name: String) {
        send(Wire.setLimitReminder(limit: limit, window: window, resetsAt: resetsAt, name: name))
    }
    func clearLimitReminder(limit: String, window: String) {
        send(Wire.clearLimitReminder(limit: limit, window: window))
    }
    func requestWake(targets: [WakeTarget], port: Int) { send(Wire.wake(targets: targets, port: port)) }
    func requestWeeklyRecap(_ pick: RecapPick, fresh: Bool) { send(Wire.weeklyRecap(pick, fresh: fresh)) }
    func requestSpeech(reqId: String, text: String) { send(Wire.ttsSpeak(reqId: reqId, text: text)) }
    func requestTerminals(project: String) { send(Wire.terminals(project: project)) }
    func requestSlash(id: String, project: String) { send(Wire.slash(id: id, project: project)) }
    func noteCommandUsed(project: String, name: String) {
        send(Wire.lpmCommandUsed(project: project, name: name))
    }
    func requestAnswers(id: String, project: String, limit: Int, reqId: String) {
        send(Wire.answers(id: id, project: project, limit: limit, reqId: reqId))
    }
    func requestLastAnswer(of session: AgentSession, project: String, reqId: String) {
        send(Wire.lastAnswer(of: session, project: project, reqId: reqId))
    }
    /// Live like a subscription: worth nothing on a later link, which asks again.
    func watchConversation(id: String, project: String, agent: String? = nil) {
        sendLive(Wire.conversationWatch(id: id, project: project, agent: agent))
    }
    func unwatchConversation(id: String, agent: String? = nil) {
        sendLive(Wire.conversationUnwatch(id: id, agent: agent))
    }
    func keepConversation(id: String, _ kept: ConversationKept, agent: String? = nil) {
        sendLive(Wire.conversationKept(id: id, kept, agent: agent))
    }
    func requestConversationPage(id: String, project: String, before: String, until: String? = nil, reqId: String,
                                 agent: String? = nil) {
        sendLive(Wire.conversationPage(id: id, project: project, before: before, until: until, reqId: reqId,
                                       agent: agent))
    }
    func pinConversation(id: String, project: String, item: String, at: Date?, text: String, reqId: String) {
        sendLive(Wire.conversationPin(id: id, project: project, item: item, at: at, text: text, reqId: reqId))
    }
    func makeAnswerVideo(id: String, project: String, item: String, depth: AnswerVideoDepth, quality: VideoQuality?,
                         reqId: String) {
        sendLive(Wire.answerVideo(id: id, project: project, item: item, depth: depth.rawValue,
                                  quality: quality?.rawValue, reqId: reqId))
    }
    func remakeAnswerVideo(id: String, project: String, video: String, quality: VideoQuality, reqId: String) {
        sendLive(Wire.answerVideoRemake(id: id, project: project, video: video, quality: quality.rawValue,
                                        reqId: reqId))
    }
    func removeAnswerVideo(id: String, video: String, reqId: String) {
        sendLive(Wire.answerVideoRemove(id: id, video: video, reqId: reqId))
    }
    func unpinConversation(id: String, project: String, item: String, reqId: String) {
        sendLive(Wire.conversationUnpin(id: id, project: project, item: item, reqId: reqId))
    }
    func requestConversationDetail(id: String, project: String, item: String, whole: Bool = false, reqId: String,
                                   agent: String? = nil) {
        sendLive(Wire.conversationDetail(id: id, project: project, item: item, whole: whole, reqId: reqId, agent: agent))
    }
    func requestConversationImage(id: String, project: String, item: String, index: Int, reqId: String,
                                  agent: String? = nil) {
        sendLive(Wire.conversationImage(id: id, project: project, item: item, index: index, reqId: reqId,
                                        agent: agent))
    }
    func uploadBlob(_ id: String, _ b64: String, mime: String, name: String?, reqId: String) {
        send(Wire.upload(id: id, data: b64, mime: mime, name: name, reqId: reqId))
    }
    // Each step is only worth sending on the link it belongs to: a reconnect
    // fails the upload, so a replayed step would land on an upload already given
    // up on. The abort is the exception, queued so the Mac frees the partial file.
    func uploadBegin(_ id: String, name: String, bytes: Int64, reqId: String) {
        sendLive(Wire.uploadBegin(id: id, name: name, bytes: bytes, reqId: reqId))
    }
    func uploadChunk(_ id: String, uploadId: String, offset: Int64, b64: String, reqId: String) {
        sendLive(Wire.uploadChunk(id: id, uploadId: uploadId, offset: offset, data: b64, reqId: reqId))
    }
    func uploadDone(_ id: String, uploadId: String, reqId: String) {
        sendLive(Wire.uploadDone(id: id, uploadId: uploadId, reqId: reqId))
    }
    func uploadAbort(_ id: String, uploadId: String) {
        send(Wire.uploadAbort(id: id, uploadId: uploadId))
    }
    // A take ends with the link it ran on: the next one gets all of it again, from its engine.
    func dictateStart(_ id: String, hint: String?) { sendLive(Wire.dictateStart(id: id, hint: hint)) }
    func dictateAudio(_ id: String, pcm: String, sent: @escaping @MainActor () -> Void) {
        sendLive(Wire.dictateAudio(id: id, pcm: pcm), sent: sent)
    }
    func dictateStop(_ id: String) { sendLive(Wire.dictateStop(id: id)) }
    func dictateCancel(_ id: String) { sendLive(Wire.dictateCancel(id: id)) }
    func requestMentions(project: String) { send(Wire.mentions(project: project)) }
    func requestHistory(project: String, q: String) { send(Wire.history(project: project, q: q)) }
    func recordHistory(project: String, id: String, label: String, text: String, draft: String?) {
        send(Wire.historyAdd(project: project, id: id, label: label, text: text, draft: draft))
    }
    func requestStatus(project: String) { send(Wire.status(project: project)) }
    func clearStatus(project: String, paneId: String, value: String) {
        send(Wire.clearStatus(project: project, paneId: paneId, value: value))
    }
    func archiveStatus(project: String, keys: [String]) {
        send(Wire.archiveStatus(project: project, keys: keys))
    }
    func markStatusSeen(project: String, keys: [String]) {
        send(Wire.markStatusSeen(project: project, keys: keys))
    }
    func markStatusUnread(project: String, keys: [String]) {
        send(Wire.markStatusUnread(project: project, keys: keys))
    }
    func finishPaused(project: String, keys: [String]) {
        send(Wire.finishPaused(project: project, keys: keys))
    }
    func requestJobs() { send(Wire.jobs()) }
    func requestJobHistory(project: String, jobId: String) {
        send(Wire.jobHistory(project: project, jobId: jobId))
    }
    func requestJobLiveOutput(project: String, jobId: String) {
        send(Wire.jobLiveOutput(project: project, jobId: jobId))
    }
    func runJob(project: String, jobId: String) { send(Wire.runJob(project: project, jobId: jobId)) }
    func stopJob(project: String, jobId: String) { send(Wire.stopJob(project: project, jobId: jobId)) }
    func takeOverJob(project: String, jobId: String) { send(Wire.takeOverJob(project: project, jobId: jobId)) }
    func continueJobRun(project: String, jobId: String, at: Int) {
        send(Wire.continueJobRun(project: project, jobId: jobId, at: at))
    }
    func pauseJobs(until: Int?) { send(Wire.pauseJobs(until: until)) }
    func resumeJobs() { send(Wire.resumeJobs()) }
    func mailPreview(project: String, jobId: String) {
        send(Wire.mailPreview(project: project, jobId: jobId))
    }

    func skipJobRun(project: String, jobId: String, skip: Bool, seen: Int?) {
        send(Wire.skipJobRun(project: project, jobId: jobId, skip: skip, seen: seen))
    }
    func setJobEnabled(project: String, jobId: String, enabled: Bool) {
        send(Wire.setJobEnabled(project: project, jobId: jobId, enabled: enabled))
    }
    func markJobSeen(project: String, jobId: String, at: Int?) {
        send(Wire.markJobSeen(project: project, jobId: jobId, at: at))
    }
    func markAllJobsSeen() { send(Wire.markAllJobsSeen()) }
    func requestJobConfig(project: String, jobId: String, source: String) {
        send(Wire.jobConfig(project: project, jobId: jobId, source: source))
    }
    func saveJob(id: String, source: String, project: String, job: [String: Any]) {
        send(Wire.saveJob(id: id, source: source, project: project, job: job))
    }
    func deleteJob(id: String, source: String, project: String, deleteCopies: Bool) {
        send(Wire.deleteJob(id: id, source: source, project: project, deleteCopies: deleteCopies))
    }
    func sendJobFollowup(project: String, jobId: String, at: Int, message: String,
                         agent: String, model: String, effort: String) {
        send(Wire.sendJobFollowup(project: project, jobId: jobId, at: at, message: message,
                                  agent: agent, model: model, effort: effort))
    }
    func answerJobQuestion(project: String, jobId: String, askId: String, answers: [String: Any]) {
        send(Wire.answerJobQuestion(project: project, jobId: jobId, askId: askId, answers: answers))
    }
    func dismissJobQuestion(project: String, jobId: String, askId: String) {
        send(Wire.dismissJobQuestion(project: project, jobId: jobId, askId: askId))
    }
    func runAction(project: String, action: String,
                   inputValues: [String: String] = [:], confirmed: Bool = false, prompt: String = "",
                   account: SessionAccount? = nil) {
        send(Wire.runAction(project: project, action: action, inputValues: inputValues,
                            confirmed: confirmed, prompt: prompt, account: account))
    }
    func runActionBackground(project: String, action: String,
                             inputValues: [String: String], runId: String) {
        send(Wire.runActionBackground(project: project, action: action,
                                      inputValues: inputValues, runId: runId))
    }
    func requestActionBgOutput(project: String, runId: String) {
        send(Wire.actionBgOutput(project: project, runId: runId))
    }
    func cancelActionBackground(runId: String) { send(Wire.cancelActionBackground(runId: runId)) }
    func requestBackgroundRuns(project: String) { send(Wire.backgroundRuns(project: project)) }
    func newTerminal(project: String, launch: AgentLaunch = AgentLaunch(), typed: String = "", install: String = "") {
        send(Wire.newTerminal(project: project, launch: launch, typed: typed, install: install))
    }
    func requestAgentOptions() { send(Wire.agentOptions()) }
    func requestAgentSessions(project: String, search: String, limit: Int) {
        send(Wire.agentSessions(project: project, search: search, limit: limit))
    }
    func requestChatSearch(project: String, query: String) {
        send(Wire.chatSearch(project: project, query: query))
    }
    func resumeSession(project: String, session: AgentSession) {
        send(Wire.resumeSession(project: project, provider: session.provider,
                                sessionId: session.sessionId, title: session.title))
    }
    func requestListDir(project: String, dir: String) { send(Wire.listDir(project: project, dir: dir)) }
    func requestLocatePath(project: String, path: String) { send(Wire.locatePath(project: project, path: path)) }
    func closeTerminal(project: String, id: String, whenDone: Bool = false) {
        send(Wire.closeTerminal(project: project, id: id, whenDone: whenDone))
    }
    func keepTerminal(project: String, id: String) { send(Wire.keepTerminal(project: project, id: id)) }
    func renameTerminal(project: String, id: String, label: String) {
        send(Wire.renameTerminal(project: project, id: id, label: label))
    }
    func pinTerminal(project: String, id: String) { send(Wire.pinTerminal(project: project, id: id)) }
    func revealTerminal(project: String, id: String) { send(Wire.revealTerminal(project: project, id: id)) }
    func restartTerminal(project: String, id: String) { send(Wire.restartTerminal(project: project, id: id)) }
    func restartAgent(project: String, id: String) { send(Wire.restartAgent(project: project, id: id)) }
    func forkTerminal(project: String, id: String, at: String? = nil) {
        send(Wire.forkTerminal(project: project, id: id, at: at))
    }
    func switchTerminalAccount(project: String, id: String, account: String) {
        send(Wire.switchTerminalAccount(project: project, id: id, account: account))
    }
    func dismissLimitStop(project: String, id: String) {
        send(Wire.dismissLimitStop(project: project, id: id))
    }
    func continueWithModel(project: String, id: String) { send(Wire.continueWithModel(project: project, id: id)) }
    func continueAtReset(project: String, id: String, all: Bool) {
        send(Wire.continueAtReset(project: project, id: id, all: all))
    }
    func forkTerminalCopy(project: String, id: String, at: String? = nil) {
        send(Wire.forkTerminalCopy(project: project, id: id, at: at))
    }
    func continueInAgent(project: String, id: String, agent: String) {
        send(Wire.continueInAgent(project: project, id: id, agent: agent))
    }
    func moveTerminal(project: String, id: String, to: String) {
        send(Wire.moveTerminal(project: project, id: id, to: to))
    }
    func titleTerminal(project: String, id: String) { send(Wire.titleTerminal(project: project, id: id)) }
    func closeOtherTerminals(project: String, id: String, whenDone: Bool = false) {
        send(Wire.closeOtherTerminals(project: project, id: id, whenDone: whenDone))
    }
    func reorderTerminals(project: String, order: [String]) {
        send(Wire.reorderTerminals(project: project, order: order))
    }
    func duplicateProject(_ name: String, options: DuplicateOptions, reqId: String) {
        send(Wire.duplicate(name: name, options: options, reqId: reqId))
    }
    func requestDuplicateDefaults() { send(Wire.duplicateDefaults()) }
    func removeProject(_ name: String, keepsBranch: Bool) {
        send(Wire.remove(name: name, keepsBranch: keepsBranch))
    }
    func requestCopySetupOutput(project: String) { sendLive(Wire.copyWork("copySetupOutput", project: project)) }
    func stopCopySetup(project: String) { sendLive(Wire.copyWork("stopCopySetup", project: project)) }
    func requestCopyMerge(project: String) { sendLive(Wire.copyWork("copyMerge", project: project)) }
    func mergeCopy(project: String) { sendLive(Wire.copyWork("copyMergeInto", project: project)) }
    func removeProjects(_ names: [String]) { send(Wire.remove(names: names)) }
    func requestMergedCopies(fresh: String?) { sendLive(Wire.mergedCopies(fresh: fresh)) }
    func renameProject(project: String, name: String) {
        send(Wire.renameProject(project: project, name: name))
    }
    func setProjectAbout(project: String, about: String) {
        send(Wire.setProjectAbout(project: project, about: about))
    }
    func setCopyPorts(project: String, step: Int?) {
        send(Wire.setCopyPorts(project: project, step: step))
    }
    func requestCopyScripts(project: String) { send(Wire.copyScripts(project: project)) }
    func setCopyScripts(project: String, setup: String, cleanup: String) {
        send(Wire.setCopyScripts(project: project, setup: setup, cleanup: cleanup))
    }
    func allowCopyScripts(project: String, setup: String, cleanup: String) {
        send(Wire.allowCopyScripts(project: project, setup: setup, cleanup: cleanup))
    }
    func requestLinkIcon(url: String) { send(Wire.linkIcon(url: url)) }
    /// Set a duplicate's work status; a nil `status` clears it.
    func setWorkStatus(project: String, status: WorkStatusInput?) {
        send(Wire.setWorkStatus(project: project, status: status))
    }
    /// Set a project's own auto pull choice; a nil `value` follows the default.
    func setAutoPull(project: String, value: Bool?) {
        send(Wire.setAutoPull(project: project, value: value))
    }
    func requestClaudeAccounts() { send(Wire.claudeAccounts()) }
    /// Set a project's Claude account, first confirming `confirm` as the person's own.
    func setClaudeAccount(project: String, choice: ClaudeAccountChoice, confirm: [String], allow: [String]) {
        send(Wire.setClaudeAccount(project: project, choice: choice, confirm: confirm, allow: allow))
    }
    func requestCodexAccounts() { send(Wire.codexAccounts()) }
    func setCodexAccount(project: String, account: String?) {
        send(Wire.setCodexAccount(project: project, account: account))
    }
    func sidebarCreateFolder(name: String) { send(Wire.sidebarCreateFolder(name: name)) }
    func sidebarRenameFolder(id: String, name: String, newName: String) {
        send(Wire.sidebarRenameFolder(id: id, name: name, newName: newName))
    }
    func sidebarDeleteFolder(id: String, name: String) { send(Wire.sidebarDeleteFolder(id: id, name: name)) }
    func sidebarMoveProject(project: String, folder: String?, folderId: String?) {
        send(Wire.sidebarMoveProject(project: project, folder: folder, folderId: folderId))
    }
    func sidebarPin(project: String, pinned: Bool) { send(Wire.sidebarPin(project: project, pinned: pinned)) }
    func fileChunk(reqId: String, project: String, path: String, offset: Int64, length: Int64,
                   page: String? = nil, git: [String: Any]? = nil) {
        send(Wire.fileChunk(reqId: reqId, project: project, path: path, offset: offset, length: length,
                            page: page, git: git))
    }
    func sendApnsToken(token: String, env: String, key: String,
                       notifyWaiting: Bool, notifyDone: Bool, notifyError: Bool,
                       notifyAutomationStarted: Bool, notifyAutomationDone: Bool,
                       notifyAutomationError: Bool, notifyWeeklyRecap: Bool, notifyCi: Bool,
                       notifyDisk: Bool, notifyCount: Bool, notifyProjects: [String: String] = [:]) {
        send(Wire.apnsToken(token: token, env: env, key: key,
                            notifyWaiting: notifyWaiting, notifyDone: notifyDone,
                            notifyError: notifyError,
                            notifyAutomationStarted: notifyAutomationStarted,
                            notifyAutomationDone: notifyAutomationDone,
                            notifyAutomationError: notifyAutomationError,
                            notifyWeeklyRecap: notifyWeeklyRecap,
                            notifyCi: notifyCi,
                            notifyDisk: notifyDisk,
                            notifyCount: notifyCount,
                            notifyProjects: notifyProjects))
    }
    func answerAgent(_ answer: AgentAnswer, reqId: String) {
        send(Wire.answerAgent(answer, reqId: reqId), answering: answer.question, reqId: reqId)
    }
    func sendLiveActivity(on: Bool, token: String?, startToken: String? = nil, dismissed: Bool = false,
                          env: String) {
        send(Wire.liveActivity(on: on, token: token, startToken: startToken, dismissed: dismissed, env: env))
    }
    /// `liveActivity` as far as this Mac understands it: nothing to a Mac that
    /// predates Live Activities, and to one that can't start them no push-to-start
    /// token, with a swipe there just stopping its updates. False when there's
    /// nothing to send.
    @discardableResult
    func reportLiveActivity(on: Bool = true, token: String?, startToken: String?, dismissed: Bool = false,
                            env: String) -> Bool {
        guard hostFeatures.contains(Self.liveActivityFeature) else { return false }
        let start = hostFeatures.contains(Self.liveActivityStartFeature) ? startToken : nil
        guard token != nil || start != nil || dismissed else { return false }
        sendLiveActivity(on: on && !(dismissed && start == nil), token: token, startToken: start,
                         dismissed: dismissed, env: env)
        return true
    }
    func startProject(_ name: String, profile: String = "") { send(Wire.start(name: name, profile: profile)) }
    func checkStart(_ name: String, profile: String, service: String = "") {
        send(Wire.startCheck(project: name, profile: profile, service: service))
    }
    func fixStart(_ name: String, profile: String, id: String) {
        send(Wire.startFix(project: name, profile: profile, id: id))
    }
    func stopProject(_ name: String) { send(Wire.stop(name: name)) }
    func toggleService(_ name: String, service: String) { send(Wire.toggleService(name: name, service: service)) }
    func restartService(_ name: String, service: String) { send(Wire.restartService(name: name, service: service)) }
    func stopService(_ name: String, service: String) { send(Wire.stopService(name: name, service: service)) }
    func stopRestarting(_ name: String, service: String) { send(Wire.stopRestarting(name: name, service: service)) }

    // Project creation / discovery + config editing requests. The reads
    // (listDirs/listSshHosts/readConfig/serviceBody/actionBody) reply quickly; the
    // writes run on the Mac's worker thread and reply when done (cloneProject can
    // take a while — the model arms a longer timeout around it).
    func requestDirs(path: String) { send(Wire.listDirs(path: path)) }
    func makeDir(path: String, name: String) { send(Wire.makeDir(path: path, name: name)) }
    func requestSshHosts() { send(Wire.listSshHosts()) }
    func checkSshProject(reqId: String, ssh: SshTarget, trustHost: Bool) {
        send(Wire.checkSshProject(reqId: reqId, ssh: ssh, trustHost: trustHost))
    }
    func requestMachines() { send(Wire.machines()) }
    func requestMachinePair(slug: String) { send(Wire.machinePair(slug: slug)) }
    func requestMachineStep(slug: String, step: MachineTrouble.Step) {
        send(Wire.machineStep(slug: slug, step: step.rawValue))
    }
    func createProject(name: String, root: String) { send(Wire.createProject(name: name, root: root)) }
    func createSshProject(name: String, ssh: [String: Any]) {
        send(Wire.createSshProject(name: name, ssh: ssh))
    }
    func cloneProject(name: String, url: String, branch: String, destParent: String) {
        send(Wire.cloneProject(name: name, url: url, branch: branch, destParent: destParent))
    }
    func requestConfig(project: String, layer: String) { send(Wire.readConfig(project: project, layer: layer)) }
    func saveConfig(project: String, layer: String, content: String) {
        send(Wire.saveConfig(project: project, layer: layer, content: content))
    }
    func requestServiceBody(project: String, key: String) { send(Wire.serviceBody(project: project, key: key)) }
    func requestActionBody(project: String, key: String) { send(Wire.actionBody(project: project, key: key)) }
    func saveService(project: String, key: String, payload: [String: Any], previousKey: String?,
                     profiles: [String]?) {
        send(Wire.saveService(project: project, key: key, payload: payload, previousKey: previousKey,
                              profiles: profiles))
    }
    func deleteService(project: String, key: String) { send(Wire.deleteService(project: project, key: key)) }
    func saveProfile(project: String, name: String, services: [String], previousName: String?) {
        send(Wire.saveProfile(project: project, name: name, services: services, previousName: previousName))
    }
    func deleteProfile(project: String, name: String) { send(Wire.deleteProfile(project: project, name: name)) }
    func saveAction(project: String, key: String, payload: [String: Any], previousKey: String?, section: String?) {
        send(Wire.saveAction(project: project, key: key, payload: payload, previousKey: previousKey, section: section))
    }
    func deleteAction(project: String, key: String) { send(Wire.deleteAction(project: project, key: key)) }

    // Session memory + notes requests. All of them run on a worker thread on the
    // Mac, so their replies arrive out of order — match each one on the keys it
    // echoes back (project + name, chatId, message id, hash, query, beforeId).
    func requestMemory(project: String) { send(Wire.memory(project: project)) }
    func requestMemorySession(project: String, name: String) {
        send(Wire.memorySession(project: project, name: name))
    }
    /// Pass `baseline` to write only if the file still reads exactly like that;
    /// pass nil to overwrite unconditionally (an empty baseline means "must not
    /// exist yet", which is a different thing).
    func saveMemorySession(project: String, name: String, content: String, baseline: String?) {
        send(Wire.memorySave(project: project, name: name, content: content, baseline: baseline))
    }
    func searchMemory(project: String, query: String) {
        send(Wire.memorySearch(project: project, query: query))
    }
    func deleteMemorySession(project: String, name: String) {
        send(Wire.memoryDelete(project: project, name: name))
    }
    /// Any `lpmCommand*` request (built by the `Wire.lpmCommand…` helpers). Each
    /// carries a reqId, which its reply echoes.
    func sendLpmCommandRequest(_ frame: String) { send(frame) }
    func requestNotesChats(project: String) { send(Wire.notesChats(project: project)) }
    func notesCreateChat(project: String, title: String) {
        send(Wire.notesCreateChat(project: project, title: title))
    }
    func notesRenameChat(project: String, chatId: String, title: String) {
        send(Wire.notesRenameChat(project: project, chatId: chatId, title: title))
    }
    func notesPinChat(project: String, chatId: String, pinned: Bool) {
        send(Wire.notesPinChat(project: project, chatId: chatId, pinned: pinned))
    }
    func notesDeleteChat(project: String, chatId: String) {
        send(Wire.notesDeleteChat(project: project, chatId: chatId))
    }
    func requestNotesMessages(project: String, chatId: String, limit: Int, beforeId: String) {
        send(Wire.notesMessages(project: project, chatId: chatId, limit: limit, beforeId: beforeId))
    }
    func notesAddMessage(project: String, chatId: String, text: String, attachments: [[String: Any]]) {
        send(Wire.notesAddMessage(project: project, chatId: chatId, text: text, attachments: attachments))
    }
    func notesEditMessage(project: String, id: String, text: String) {
        send(Wire.notesEditMessage(project: project, id: id, text: text))
    }
    func notesDeleteMessage(project: String, id: String) {
        send(Wire.notesDeleteMessage(project: project, id: id))
    }
    func notesSearchOthers(project: String, query: String, limit: Int) {
        send(Wire.notesSearchOthers(project: project, query: query, limit: limit))
    }
    func notesMentions(project: String, query: String, limit: Int, reqId: String) {
        send(Wire.notesMentions(project: project, query: query, limit: limit, reqId: reqId))
    }
    func notesSearch(project: String, query: String, limit: Int) {
        send(Wire.notesSearch(project: project, query: query, limit: limit))
    }
    func requestNotesAttachment(project: String, hash: String) {
        send(Wire.notesAttachment(project: project, hash: hash))
    }

    // Git review requests. The fast ones (git/gitDiff/gitCommit) reply quickly;
    // push/generate/create-PR do real work on the Mac and can take a long while,
    // so the model arms generous timeouts around them.
    func requestGit(project: String) { send(Wire.git(project: project)) }
    func requestGitDiff(project: String, path: String) { send(Wire.gitDiff(project: project, path: path)) }
    func readFile(project: String, path: String) { send(Wire.readFile(project: project, path: path)) }
    func requestGitDiffs(project: String, paths: [String]) { send(Wire.gitDiffs(project: project, paths: paths)) }
    func gitCommit(project: String, _ commit: PendingCommit, skipHooks: Bool = false) {
        send(Wire.gitCommit(project: project, message: commit.message, files: commit.files, picks: commit.picks,
                            skipHooks: skipHooks))
    }
    func gitPush(project: String) { send(Wire.gitPush(project: project)) }
    /// The Mac sends a stop with its reply, and takes an account, agent or model
    /// to run on.
    var hasAILimit: Bool { hostFeatures.contains("aiLimit") }
    func gitGenMessage(project: String, files: [String], picks: [CommitPick] = [], retry: AIRetry? = nil) {
        send(Wire.gitGenMessage(project: project, files: files, picks: picks, retry: hasAILimit ? retry : nil))
    }
    func gitGenPr(project: String, retry: AIRetry? = nil) {
        send(Wire.gitGenPr(project: project, retry: hasAILimit ? retry : nil))
    }
    func gitCreatePr(project: String, title: String, body: String, draft: Bool, closeIssue: Bool?) {
        send(Wire.gitCreatePr(project: project, title: title, body: body, draft: draft, closeIssue: closeIssue))
    }
    func gitPull(project: String) { send(Wire.gitPull(project: project)) }
    func gitFetch(project: String) { send(Wire.gitFetch(project: project)) }
    func gitAutoPullUndo(project: String) { send(Wire.gitAutoPullUndo(project: project)) }
    func requestGitBranches(project: String) { send(Wire.gitBranches(project: project)) }
    func requestGitHistory(project: String, skip: Int, limit: Int) {
        send(Wire.gitHistory(project: project, skip: skip, limit: limit))
    }
    func searchGitHistory(project: String, query: String) {
        send(Wire.gitHistorySearch(project: project, query: query))
    }
    func requestGitBranchPulls(project: String) { send(Wire.gitBranchPulls(project: project)) }
    func requestGitChecks(project: String) { send(Wire.gitChecks(project: project)) }
    func requestGitCommitChecks(project: String) { send(Wire.gitCommitChecks(project: project)) }
    func requestGitChecksRerun(project: String, runIds: [String]) {
        send(Wire.gitChecksRerun(project: project, runIds: runIds))
    }
    func requestCiFixLoop(project: String, on: Bool, agent: String) {
        send(Wire.ciFixLoop(project: project, on: on, agent: agent))
    }
    func scanSecrets(project: String, files: [String], picks: [CommitPick] = []) {
        send(Wire.gitScanSecrets(project: project, files: files, picks: picks))
    }
    func requestFileParts(project: String, path: String, reqId: String) {
        send(Wire.gitFileParts(project: project, path: path, reqId: reqId))
    }
    func sendEnvSecret(_ frame: String) { send(frame) }
    func requestBranchFiles(project: String) { send(Wire.gitBranchFiles(project: project)) }
    func requestBranchDiffs(project: String, paths: [String]) { send(Wire.gitBranchDiffs(project: project, paths: paths)) }
    func requestTurnFiles(project: String) { send(Wire.gitTurnFiles(project: project)) }
    func requestTurnDiffs(project: String, turn: LastTurn, paths: [String]) {
        send(Wire.gitTurnDiffs(project: project, turn: turn, paths: paths))
    }
    func requestPrDiscussion(project: String) { send(Wire.gitPrDiscussion(project: project)) }
    func requestReviewThreads(project: String, number: Int) {
        send(Wire.gitReviewThreads(project: project, number: number))
    }
    func replyToReviewThread(project: String, number: Int, thread: String, body: String) {
        send(Wire.gitReviewReply(project: project, number: number, thread: thread, body: body))
    }
    func resolveReviewThread(project: String, number: Int, thread: String) {
        send(Wire.gitReviewResolve(project: project, number: number, thread: thread))
    }
    func requestPrReviewRequests(project: String) { send(Wire.prReviewRequests(project: project)) }
    func requestPr(_ verb: String, project: String, number: Int) {
        send(Wire.pr(verb, project: project, number: number))
    }
    /// Live only: a review or a change to a pull request must not go out by itself
    /// after the link comes back, when the screen has long stopped waiting on it.
    func actOnPr(_ verb: String, project: String, number: Int, _ extra: [String: Any] = [:]) {
        sendLive(Wire.pr(verb, project: project, number: number, extra))
    }
    func requestIssues(project: String, fresh: Bool = false, reqId: String? = nil) {
        send(Wire.gitIssues(project: project, fresh: fresh, reqId: reqId))
    }
    func startFromIssue(_ request: IssueStartRequest, reqId: String) {
        send(Wire.startFromIssue(request, reqId: reqId))
    }
    func requestIssue(project: String, number: Int, reqId: String) {
        send(Wire.gitIssue(project: project, number: number, reqId: reqId))
    }
    func talkPlan(reqId: String, text: String, can: [String] = Wire.talkCan, focus: TalkFocus? = nil,
                  current: TalkPlan? = nil) {
        send(Wire.talkPlan(reqId: reqId, text: text, can: can, focus: focus, current: current))
    }
    /// Live only: a plan approved before the link dropped must not run by itself
    /// once the link is back.
    func talkRun(reqId: String, plan: TalkPlan) { sendLive(Wire.talkRun(reqId: reqId, plan: plan)) }
    func requestCheckLog(project: String, url: String) { send(Wire.gitCheckLog(project: project, url: url)) }
    func writeFile(project: String, path: String, content: String, base: String, reqId: String) {
        send(Wire.writeFile(project: project, path: path, content: content, base: base, reqId: reqId))
    }
    func requestGitMergePr(project: String, number: Int, method: String, head: String, deleteBranch: Bool,
                           bypass: Bool = false) {
        send(Wire.gitMergePr(project: project, number: number, method: method, head: head, deleteBranch: deleteBranch,
                             bypass: bypass))
    }
    func requestGitMergePrWhenReady(project: String, watch: GitMergeWatch) {
        send(Wire.gitMergePrWhenReady(project: project, watch: watch))
    }
    func requestGitMergePrCancel(project: String) { send(Wire.gitMergePrCancel(project: project)) }
    func requestRunAfterList() { send(Wire.runAfterList()) }
    func requestRunAfterOptions(project: String, action: String) {
        send(Wire.runAfterOptions(project: project, action: action))
    }
    func runAfterArm(_ wait: RunAfterWait) { send(Wire.runAfterArm(wait)) }
    func runAfterCancel(project: String, action: String) { send(Wire.runAfterCancel(project: project, action: action)) }
    func tellWhen(project: String, terminal: String, run: String) {
        send(Wire.tellWhen(project: project, terminal: terminal, run: run))
    }
    func tellWhen(project: String, runId: String, label: String) {
        send(Wire.tellWhen(project: project, runId: runId, label: label))
    }
    func tellWhenCancel(terminal: String) { send(Wire.tellWhenCancel(terminal: terminal)) }
    func tellWhenCancel(runId: String) { send(Wire.tellWhenCancel(runId: runId)) }
    func requestTellWhenList() { send(Wire.tellWhenList()) }
    func requestTodos() { send(Wire.todos()) }
    func todoAdd(project: String, text: String, nextOn: String, pictures: [NoteAttachment] = []) {
        send(Wire.todoAdd(project: project, text: text, nextOn: nextOn, pictures: pictures))
    }
    func todoUpdate(id: String, status: String) { send(Wire.todoUpdate(id: id, status: status)) }
    func todoUpdate(id: String, project: String) { send(Wire.todoUpdate(id: id, project: project)) }
    func todoUpdate(id: String, nextOn: String) { send(Wire.todoUpdate(id: id, nextOn: nextOn)) }
    func todoMove(id: String, before: String?, after: String?) { send(Wire.todoMove(id: id, before: before, after: after)) }
    func todoRemove(id: String) { send(Wire.todoRemove(id: id)) }
    func todoResult(id: String) { send(Wire.todoResult(id: id)) }
    func requestQueued() { send(Wire.queued()) }
    func queuePrompt(project: String, terminalId: String, text: String, todo: String?, at: Double?,
                     draft: String?) {
        send(Wire.queuePrompt(project: project, terminalId: terminalId, text: text, todo: todo, at: at, draft: draft))
    }
    func queuePrompt(_ prompt: KeptPrompt, reqId: String) { send(Wire.queuePrompt(prompt, reqId: reqId)) }
    func queuedSendNow(id: String) { send(Wire.queuedSendNow(id: id)) }
    func queuedRemove(id: String) { send(Wire.queuedRemove(id: id)) }
    func queuedResume(tabKey: String) { send(Wire.queuedResume(tabKey: tabKey)) }
    func todoRun(id: String, agent: String, place: String) { send(Wire.todoRun(id: id, agent: agent, place: place)) }
    func todoRun(id: String, agent: String, tab: String) { send(Wire.todoRun(id: id, agent: agent, tab: tab)) }
    func todoRun(id: String, openTab: String, send now: Bool) {
        send(Wire.todoRun(id: id, openTab: openTab, send: now))
    }
    func requestGitCommitFiles(project: String, hash: String) {
        send(Wire.gitCommitFiles(project: project, hash: hash))
    }
    func requestGitCommitPatch(project: String, hash: String, path: String, oldPath: String?) {
        send(Wire.gitCommitPatch(project: project, hash: hash, path: path, oldPath: oldPath))
    }
    func gitCheckout(project: String, branch: String, remote: String) {
        send(Wire.gitCheckout(project: project, branch: branch, remote: remote))
    }
    func gitCreateBranch(project: String, name: String, issue: Int?) {
        send(Wire.gitCreateBranch(project: project, name: name, issue: issue))
    }
    func gitDiscardAll(project: String) { send(Wire.gitDiscardAll(project: project)) }
    func gitDiscardFiles(project: String, paths: [String]) {
        send(Wire.gitDiscardFiles(project: project, paths: paths))
    }
    /// Never queued: one that arrives late would undo what was resolved meanwhile.
    func gitConflict(project: String, _ op: GitConflictOp) {
        switch op {
        case .resolve: sendLive(Wire.gitMergeResolve(project: project))
        case .stop: sendLive(Wire.gitMergeStop(project: project))
        case .abort: sendLive(Wire.gitMergeAbort(project: project))
        case .commit: sendLive(Wire.gitMergeContinue(project: project))
        case .take(let path, let side):
            sendLive(Wire.gitConflictTake(project: project, path: path, side: side.rawValue))
        case .markResolved(let path): sendLive(Wire.gitConflictResolved(project: project, path: path))
        }
    }
    /// Read again once the link is back rather than queued: only the screen as it is then counts.
    func requestAgentDialog(project: String, terminalId: String, start: Bool = false) {
        sendLive(Wire.agentDialog(project: project, terminalId: terminalId, start: start))
    }
    func pickAgentDialog(_ read: AgentDialogRead, option: String, reqId: String) {
        send(Wire.pickAgentDialog(read, option: option, reqId: reqId), answering: read.question, reqId: reqId)
    }
    func actOnAgentDialog(_ read: AgentDialogRead, form: AgentDialogFormAction, reqId: String) {
        send(Wire.actOnAgentDialog(read, form: form, reqId: reqId), answering: read.question, reqId: reqId)
    }
    func actOnMcpForm(_ read: AgentDialogRead, _ action: McpFormAction, reqId: String) {
        send(Wire.actOnMcpForm(read, action, reqId: reqId), answering: read.question, reqId: reqId)
    }
    func writeAgentDialog(_ read: AgentDialogRead, option: String, text: String, approve: Bool, reqId: String) {
        send(Wire.writeAgentDialog(read, option: option, text: text, approve: approve, reqId: reqId),
             answering: read.question, reqId: reqId)
    }
    func rewindAgent(project: String, terminalId: String, plan: ConversationRewind.Plan, code: Bool,
                     stop: Bool = false, reqId: String) {
        send(Wire.rewindAgent(project: project, terminalId: terminalId, item: plan.item, prompt: plan.prompt,
                              skip: plan.skip, code: code, stop: stop, checkpoint: plan.checkpoint, paths: plan.paths,
                              whole: plan.files?.whole ?? true, reqId: reqId))
    }
    func stopAgent(project: String, terminalId: String, prompt: String, reqId: String) {
        send(Wire.stopAgent(project: project, terminalId: terminalId, prompt: prompt, reqId: reqId))
    }
    func takeBack(project: String, terminalId: String, queued: [String], at: Int, reqId: String) {
        send(Wire.takeBack(project: project, terminalId: terminalId, queued: queued, at: at, reqId: reqId))
    }
    func setAgentMode(project: String, terminalId: String, mode: String, reqId: String) {
        send(Wire.setAgentMode(project: project, terminalId: terminalId, mode: mode, reqId: reqId))
    }
    func chatModel(project: String, terminalId: String, reqId: String) {
        send(Wire.chatModel(project: project, terminalId: terminalId, reqId: reqId))
    }
    func setChatModel(project: String, terminalId: String, model: String, effort: String, reqId: String) {
        send(Wire.setChatModel(project: project, terminalId: terminalId, model: model, effort: effort, reqId: reqId))
    }
    func undoTurns(terminalId: String, reqId: String) {
        send(Wire.undoTurns(terminalId: terminalId, reqId: reqId))
    }
    func undoTurnPlan(checkpoint: String, paths: [String], since: Bool = false, reqId: String) {
        send(Wire.undoTurnPlan(checkpoint: checkpoint, paths: paths, since: since, reqId: reqId))
    }
    func undoTurn(terminalId: String, checkpoint: String, whole: Bool, reqId: String) {
        send(Wire.undoTurn(terminalId: terminalId, checkpoint: checkpoint, whole: whole, reqId: reqId))
    }
    func undoFilePlan(terminalId: String, checkpoint: String, path: String, reqId: String) {
        send(Wire.undoFilePlan(terminalId: terminalId, checkpoint: checkpoint, path: path, reqId: reqId))
    }
    func undoFile(terminalId: String, checkpoint: String, path: String, reqId: String) {
        send(Wire.undoFile(terminalId: terminalId, checkpoint: checkpoint, path: path, reqId: reqId))
    }
    func undoTurnRedo(terminalId: String, undo: String, reqId: String) {
        send(Wire.undoTurnRedo(terminalId: terminalId, undo: undo, reqId: reqId))
    }
    /// Any `mcpServer*` request (built by the `Wire.mcpServer…` helpers).
    func sendMcpRequest(_ frame: String) { send(frame) }
    func agentStatus(project: String, terminalId: String, reqId: String) {
        send(Wire.agentStatus(project: project, terminalId: terminalId, reqId: reqId))
    }
    func requestActionPopup(project: String, action: String, fresh: Bool) {
        send(Wire.actionPopup(project: project, action: action, fresh: fresh))
    }

    func requestActionApp(project: String, action: String, fresh: Bool) {
        send(Wire.actionApp(project: project, action: action, fresh: fresh))
    }
    func gitRestoreDiscarded(project: String, id: String) {
        send(Wire.gitRestoreDiscarded(project: project, id: id))
    }
    func gitAuto(project: String, kind: String, nonce: String) {
        send(Wire.gitAuto(project: project, kind: kind, nonce: nonce))
    }
    func gitAutoState(project: String) { send(Wire.gitAutoState(project: project)) }

    func updateCheck(force: Bool = false) { send(Wire.updateCheck(force: force)) }
    func updateInstall() { send(Wire.updateInstall()) }
    func updateCancel() { send(Wire.updateCancel()) }
    func updateSchedule() { send(Wire.updateSchedule()) }
    func updateUnschedule() { send(Wire.updateUnschedule()) }
    func keepAwake() { send(Wire.keepAwake()) }
    func keepAwakeSet(mode: String, minutes: Int?) { send(Wire.keepAwakeSet(mode: mode, minutes: minutes)) }
    func disk() { send(Wire.disk()) }
    func diskClean() { send(Wire.diskClean()) }
    func power() { send(Wire.power()) }
    func lockScreen() { send(Wire.lockScreen()) }
    func sleepNow() { send(Wire.sleepNow()) }
    func sleepWhenIdle(_ on: Bool) { send(Wire.sleepWhenIdle(on)) }
    func launchLpm() { send(Wire.launchLpm()) }
    func gitAutoCancel(project: String) { send(Wire.gitAutoCancel(project: project)) }
    func gitAutoSwitchBase(project: String, base: String) {
        send(Wire.gitAutoSwitchBase(project: project, base: base))
    }
    func watchGit(project: String) {
        watchedProjects.insert(project)
        sendLive(Wire.gitWatch(project: project))
    }
    func unwatchGit(project: String) {
        watchedProjects.remove(project)
        sendLive(Wire.gitUnwatch(project: project))
    }

    // Composer parity requests.
    func requestComposerActions() { send(Wire.composerActions()) }
    // Keystroke-frequency, so fire-and-forget: the seed reconciles the current
    // draft after a reconnect, and a dropped frame is superseded by the next edit.
    func sendComposerDraft(_ id: String, text: String) {
        sendLive(Wire.composerDraft(id: id, text: text))
    }
    func runTransform(reqId: String, project: String, instruction: String, text: String, variants: Int) {
        send(Wire.transform(reqId: reqId, project: project, instruction: instruction, text: text, variants: variants))
    }
    func requestServices(project: String) { send(Wire.services(project: project)) }
    func requestServiceLogs(project: String, paneIndex: Int, lines: Int) {
        send(Wire.serviceLogs(project: project, paneIndex: paneIndex, lines: lines))
    }
    /// Live like a terminal `sub`: dropped on a dead link rather than replayed,
    /// since the Mac forgets a connection's watches and the sheet re-watches on ready.
    func setServiceLogsWatch(project: String, paneIndex: Int, watch: Bool) {
        sendLive(Wire.serviceLogsWatch(project: project, paneIndex: paneIndex, watch: watch))
    }
    func requestHistoryQuery(project: String?, search: String?, favoritesOnly: Bool,
                             folder: String?, before: (at: Int, seq: Int, machine: String?)?) {
        send(Wire.historyQuery(project: project, search: search, favoritesOnly: favoritesOnly,
                               folder: folder, before: before))
    }
    func historySaveDraft(message: String, project: String?, id: String?,
                          label: String?, images: [String: String]?, draft: String?) {
        send(Wire.historySaveDraft(message: message, project: project, id: id, label: label, images: images,
                                   draft: draft))
    }
    func historyToggleFavorite(id: String, scope: String) { send(Wire.historyToggleFavorite(id: id, scope: scope)) }
    func historySetFolder(id: String, folder: String?, scope: String) {
        send(Wire.historySetFolder(id: id, folder: folder, scope: scope))
    }
    func historyDelete(id: String, scope: String) { send(Wire.historyDelete(id: id, scope: scope)) }
    func historyRestore(_ message: [String: Any]) { send(Wire.historyRestore(message)) }
    func requestHistoryFolders() { send(Wire.historyFolders()) }
    func historyCreateFolder(name: String) { send(Wire.historyCreateFolder(name: name)) }
    func historyRenameFolder(id: String, name: String) { send(Wire.historyRenameFolder(id: id, name: name)) }
    func historyDeleteFolder(id: String?, name: String?) { send(Wire.historyDeleteFolder(id: id, name: name)) }

    /// Subscribe with an empty emulator: the Mac replays the current screen.
    func subscribe(_ id: String) {
        subscribed.insert(id)
        streamOffset[id] = nil
        awaitingSeed.insert(id)
        sendLive(Wire.sub(id: id, chat: readsOnly(id)))
    }

    /// Catch a terminal already on screen back up (the app was backgrounded, or
    /// output went missing) without disturbing what it shows. Falls back to a
    /// replay when the Mac no longer holds the missed slice. A request in flight
    /// already covers this, and a send dropped on a dead link is covered by the
    /// re-subscribe on the next `ready`.
    func resync(_ id: String) {
        guard subscribed.contains(id), !awaitingSeed.contains(id) else { return }
        awaitingSeed.insert(id)
        sendLive(Wire.sub(id: id, from: streamOffset[id], chat: readsOnly(id)))
    }

    /// Switch a terminal between its chat and its terminal view. Only the terminal
    /// view holds control, as opening it does: a chat draws no screen to size.
    func showChat(_ id: String, _ chat: Bool) {
        unseen.remove(id)
        guard chatViews.contains(id) != chat else { return }
        if chat { chatViews.insert(id) } else { chatViews.remove(id) }
        guard subscribed.contains(id) else { return }
        sendLive(chat ? Wire.release(id: id) : Wire.claim(id: id))
    }
    func showsChat(_ id: String) -> Bool { chatViews.contains(id) }

    /// Nobody here sees the terminal any more, though its stream goes on: its size is
    /// up to whoever still shows it.
    func leave(_ id: String) {
        guard subscribed.contains(id), !readsOnly(id) else { return }
        unseen.insert(id)
        sendLive(Wire.release(id: id))
    }

    private func readsOnly(_ id: String) -> Bool { chatViews.contains(id) || unseen.contains(id) }

    func unsubscribe(_ id: String) {
        subscribed.remove(id)
        chatViews.remove(id)
        unseen.remove(id)
        streamOffset[id] = nil
        awaitingSeed.remove(id)
        sendLive(Wire.unsub(id: id))
    }

    /// Hand one output chunk to the terminal, using its stream position to keep
    /// the emulator consistent. Anything the pending seed will carry is dropped,
    /// and a chunk starting past where we are means output went missing — the
    /// desktop drops queued output for a phone that falls behind — so ask for the
    /// gap instead of applying an update the screen isn't ready for.
    private func deliverOutput(_ id: String, _ data: String, _ off: Int?) {
        guard !awaitingSeed.contains(id) else { return }
        if let off, let known = streamOffset[id] {
            if off <= known { return }
            guard off - data.utf8.count == known else { resync(id); return }
        }
        if let off { streamOffset[id] = off }
        onOutput?(id, data)
    }
    func claim(_ id: String) { send(Wire.claim(id: id)) }

    /// Whether the app is on screen. The Mac skips agent notifications for a phone
    /// with a live link, assuming it already shows the change — but a backgrounded
    /// or locked phone keeps its socket for minutes, so tell the Mac it's away.
    var inForeground = true {
        didSet { if inForeground != oldValue { sendLive(Wire.presence(active: inForeground)) } }
    }
    func sendInput(_ id: String, _ data: String) { sendLive(Wire.input(id: id, data: data)) }
    func sendEnter(_ id: String, again: Bool) { sendLive(Wire.enter(id: id, again: again)) }
    func resize(_ id: String, cols: Int, rows: Int) { sendLive(Wire.resize(id: id, cols: cols, rows: rows)) }

    // MARK: plumbing

    /// Reliable request send: queued while the link isn't ready, re-queued when
    /// the socket turns out to be dead, flushed on the next `ready`.
    private func send(_ text: String) { send(PendingSends.Frame(text: text)) }

    /// An answer to `question`, sent as `reqId`, which `withdraw` can take back.
    private func send(_ text: String, answering question: String, reqId: String) {
        send(PendingSends.Frame(text: text, answer: .init(reqId: reqId, question: question)))
    }

    private func send(_ frame: PendingSends.Frame) {
        if let demoServer { demoServer.receive(frame.text); return }
        pending.begin(frame)
        guard task != nil, case .ready = state else {
            enqueue(frame)
            return
        }
        transmit(frame, requeueOnFailure: true)
    }

    /// Takes back the answer sent as `reqId`, so it doesn't reach the Mac later on; one
    /// that has left the phone can't be.
    func withdraw(_ reqId: String) { pending.withdraw(reqId) }

    /// Whether another answer was given in `terminal` after the one sent as `reqId`.
    func answered(_ terminal: String, since reqId: String) -> Bool { pending.answered(terminal, since: reqId) }

    /// Whether the answer sent as `reqId` is still on the phone, to go out once the link is back.
    func holds(_ reqId: String) -> Bool { pending.holds(reqId) }

    /// Fire-and-forget send for live traffic (keystrokes, resizes, sub/unsub):
    /// dropped rather than replayed stale after a reconnect. Requires a live,
    /// authenticated link — a not-yet-`ready` socket would discard it silently.
    /// `sent` runs once the frame has left the phone.
    private func sendLive(_ text: String, sent: (@MainActor () -> Void)? = nil) {
        if let demoServer { demoServer.receive(text); return }
        guard task != nil, case .ready = state else { return }
        transmit(PendingSends.Frame(text: text), requeueOnFailure: false, sent: sent)
    }

    private func transmit(_ frame: PendingSends.Frame, requeueOnFailure: Bool, sent: (@MainActor () -> Void)? = nil) {
        if let demoServer { demoServer.receive(frame.text); return }
        guard let t = task else {
            if requeueOnFailure { enqueue(frame) }
            return
        }
        t.send(.string(frame.text)) { [weak self] err in
            guard err != nil else {
                if frame.answer != nil { self?.main { self?.pending.left(frame) } }
                if let sent { self?.main { MainActor.assumeIsolated { sent() } } }
                return
            }
            self?.main {
                guard let self else { return }
                if requeueOnFailure { self.enqueue(frame) }
                guard t === self.task else { return } // ignore a stale task's send
                self.transientFailure("send failed", error: err)
            }
        }
    }

    private func enqueue(_ frame: PendingSends.Frame) {
        guard wantConnected else { return pending.left(frame) }
        if !pending.queue(frame) { onSendQueueFull?() }
    }

    private func flushPending() {
        guard case .ready = state, !pending.isEmpty else { return }
        for frame in pending.take() { transmit(frame, requeueOnFailure: true) }
    }

    private func receiveLoop(_ task: URLSessionWebSocketTask) {
        task.receive { [weak self] result in
            guard let self else { return }
            switch result {
            case .failure(let error):
                self.main {
                    guard task === self.task else { return } // a superseded task's callback
                    self.transientFailure("disconnected", error: error)
                }
            case .success(let message):
                // Parse off the main thread — this completion runs on URLSession's
                // background serial callback queue, and parse (text → JSON → value
                // structs) touches nothing @MainActor. Then hop to main only to
                // dispatch the already-parsed frame. The serial callback queue plus
                // the ordered main.async preserves frame order exactly.
                let text: String? = { if case .string(let text) = message { return text } else { return nil } }()
                let frame = text.map(Wire.Inbound.parse)
                self.main {
                    guard task === self.task else { return } // a superseded task's callback
                    if let frame {
                        switch frame {
                        case .projects, .sidebar: if let text { self.onListFrame?(text) }
                        case .terminals(let project, let tabs): if let text { self.onTerminalsFrame?(project, tabs, text) }
                        default: break
                        }
                        if case .bye = frame {} else { self.noteStillThere() }
                        self.dispatch(frame)
                    }
                    self.receiveLoop(task)
                }
            }
        }
    }

    /// Dispatch one parsed inbound frame. Always called on the main queue.
    private func dispatch(_ frame: Wire.Inbound) {
        switch frame {
            case .paired(let deviceId, let token, let serverId, let serverName, let hosts, let platform, let build,
                         let features):
                self.hostFeatures = features
                self.credential = MacCredential(deviceId: deviceId, token: token)
                self.pinning.adoptObservedPin()
                self.pairingCode = nil
                self.pairRequestName = nil
                self.replacesDeviceId = nil
                self.pairGuard?.cancel(); self.pairGuard = nil
                self.set(.ready)
                self.onConnected()
                self.flushPending()
                // The model owns the Keychain (per-Mac) and the saved-Mac record.
                self.onPaired?(deviceId, token, serverId, serverName, hosts, platform)
                self.onBuild?(build)
                self.onProjectsChanged?()
            case .pairPending(let matchCode):
                self.onPairPending?(matchCode)
            case .pairDenied(let reason, let message):
                self.failPair(reason, message: message)
            case .ready(let serverId, let serverName, let hosts, let platform, let build, let features, let wake,
                        let launcher):
                self.hostFeatures = features
                if let sent = self.authSentAt {
                    self.authSentAt = nil
                    self.onLatency?(Int((Date().timeIntervalSince(sent) * 1000).rounded()))
                }
                self.set(.ready)
                self.onConnected()
                // A Mac that ignores the sign-in's `active` counts a new connection as on
                // screen, and the app may have come back since it signed in.
                if !self.inForeground || self.signedInAway {
                    self.sendLive(Wire.presence(active: self.inForeground))
                }
                // Re-subscribe to any terminals we were watching before a drop,
                // each from where its screen got to, so a reconnect resumes the
                // stream instead of rebuilding the screen from a replay.
                self.awaitingSeed.removeAll()
                for id in self.subscribed { self.resync(id) }
                // Re-watch git for any review screen that was open before a drop.
                for p in self.watchedProjects { self.sendLive(Wire.gitWatch(project: p)) }
                self.flushPending()
                self.onIdentity?(serverId, serverName, platform)
                if !hosts.isEmpty { self.onAdvertisedHosts?(serverId, hosts) }
                self.onWakeTargets?(serverId, wake)
                if !features.contains(Self.launchLpmFeature) { self.onLauncher?(serverId, launcher) }
                self.onBuild?(build)
            case .bye(let reason, let at):
                let when = at.map { Date(timeIntervalSince1970: Double($0) / 1000) } ?? Date()
                self.farewellPending = true
                self.onFarewell?(reason, when)
            case .error(let e) where e == Self.relayOfflineError:
                self.relayUnavailable()
            case .error(let e):
                // The Mac dropped this device's record (or removed this phone
                // outright): retrying is pointless, so stop and report it as the
                // sentinel the model turns into a "pair again" prompt.
                switch e {
                case "unauthorized": self.fatal(Self.unauthorizedError)
                case "revoked": self.fatal(Self.revokedError)
                default: self.fatal(e)
                }
            case .projects(let p, let statuses, let order, let autoPullMode, let seenAgentsShown,
                           let keepFinishedAgents, let videoQuality):
                self.onProjects?(p)
                self.onWorkStatusPalette?(statuses, order)
                self.onAutoPullMode?(autoPullMode)
                self.onSeenAgentsShown?(seenAgentsShown)
                self.onKeepFinishedAgents?(keepFinishedAgents)
                self.onVideoQuality?(videoQuality)
            case .sidebar(let order, let groups, let pins): self.onSidebar?(order, groups, pins)
            case .sidebarChanged: self.onSidebarChanged?()
            case .stats(let stats, let error): self.onStats?(stats, error)
            case .limits(let snapshot, let error): self.onLimits?(snapshot, error)
            case .weeklyRecap(let pick, let recap, let error): self.onWeeklyRecap?(pick, recap, error)
            case .limitsChanged(let snapshot): self.onLimitsChanged?(snapshot)
            case .limitReminders(let reminders, let error): self.onLimitReminders?(reminders, error)
            case .readUsage(let account, let error): self.onReadUsage?(account, error)
            case .generateRequests(let requests): self.onGenerateRequests?(requests)
            case .answerGenerate(let id, let error): self.onAnswerGenerate?(id, error)
            case .signinRequests(let requests): self.onSignInRequests?(requests)
            case .answerSignin(let id, let error): self.onAnswerSignIn?(id, error)
            case .stopSignins(let changed, let error): self.onStopSignins?(changed, error)
            case .wake(let ok): self.onWake?(ok)
            case .ttsSpeak(let reqId, let audio, let error): self.onSpeech?(reqId, audio, error)
            case .terminals(let proj, let t): self.onTerminals?(proj, t)
            case .slash(let id, let cmds): self.onSlash?(id, cmds)
            case .answers(_, let reqId, let answers, let error): self.onAnswers?(reqId, answers, error)
            case .conversation(let update): self.onConversation?(update)
            case .conversationPage(let reqId, let page, let error): self.onConversationPage?(reqId, page, error)
            case .conversationDetail(let reqId, let parts, let error): self.onConversationDetail?(reqId, parts, error)
            case .conversationImage(let reqId, let data, let error): self.onConversationImage?(reqId, data, error)
            case .answerVideos(let reqId, let videos, let error): self.onAnswerVideos?(reqId, videos, error)
            case .conversationPins(let reqId, let pins, let error): self.onConversationPins?(reqId, pins, error)
            case .upload(let id, let reqId, let path): self.onUpload?(id, reqId, path)
            case .uploadStep(let step): self.onUploadStep?(step)
            case .dictation(let event): self.onDictation?(event)
            case .mentions(let proj, let entries, let computers): self.onMentions?(proj, entries, computers)
            case .history(let proj, let rows): self.onHistory?(proj, rows)
            case .status(let proj, let s, let seen, let scheduled): self.onStatus?(proj, s, seen, scheduled)
            case .jobs(let jobs, let machines, let defaultAgent, let missingAgents, let error):
                self.onJobs?(jobs, machines, defaultAgent, missingAgents, error)
            case .jobHistory(let project, let jobId, let entries, let error):
                self.onJobHistory?(project, jobId, entries, error)
            case .mailPreview(let project, let jobId, let mail, let error):
                self.onMailPreview?(project, jobId, mail, error)
            case .jobLiveOutput(let project, let jobId, let live, let error):
                self.onJobLiveOutput?(project, jobId, live, error)
            case .automationsPause(let error): self.onAutomationsPause?(error)
            case .automationMutation(let project, let jobId, let error):
                self.onAutomationMutation?(project, jobId, error)
            case .automationFollowup(let project, let jobId, let error):
                self.onAutomationFollowup?(project, jobId, error)
            case .automationAnswer(let project, let jobId, let error):
                self.onAutomationAnswer?(project, jobId, error)
            case .jobConfig(let project, let jobId, let job, let error):
                self.onJobConfig?(project, jobId, job, error)
            case .jobSaved(let id, let error): self.onJobSaved?(id, error)
            case .jobDeleted(let id, let error): self.onJobDeleted?(id, error)
            case .jobsChanged: self.onJobsChanged?()
            case .seed(let id, let c, let r, let d, let owner, let draftText, let draftRev, let draftTodo, let off, let reset):
                self.streamOffset[id] = off
                self.awaitingSeed.remove(id)
                self.onControl?(id, owner)
                self.onSeed?(id, c, r, d, reset)
                if let draftText {
                    self.onComposerDraft?(id, draftText, draftRev, "mac", true, draftTodo)
                }
            case .control(let id, let owner): self.onControl?(id, owner)
            case .size(let id, let cols, let rows): self.onSize?(id, cols, rows)
            case .output(let id, let d, let off): self.deliverOutput(id, d, off)
            case .exit(let id, let code, let gone):
                self.streamOffset[id] = nil
                self.awaitingSeed.remove(id)
                self.onExit?(id, code, gone)
            // A duplicate/remove reply lands only after the desktop finished the
            // folder clone/delete and rewrote its config, so a re-request is
            // guaranteed to reflect it — don't rely on the projects-changed push
            // alone (it can race the multi-second clone that blocks this socket).
            case .duplicateDefaults(let excl, let reinstall, let pull):
                self.onDuplicateDefaults?(excl, reinstall, pull)
            case .duplicateProgress(let done, let total, let name):
                self.onDuplicateProgress?(done, total, name)
            case .duplicate(let reply):
                self.onDuplicateDone?(reply)
            case .remove(let error, let warning):
                if let error { self.onActionError?(error) } else { self.onProjectsChanged?() }
                if let warning { self.onRemoveWarning?(warning) }
            case .renameProject(let proj, let error): self.onRenameProject?(proj, error)
            case .setProjectAbout(let proj, let error): self.onSetProjectAbout?(proj, error)
            case .setCopyPorts(let proj, let error): self.onSetCopyPorts?(proj, error)
            case .copyScripts(let proj, let scripts, let error): self.onCopyScripts?(proj, scripts, error)
            case .linkIcon(let url, let icon): self.onLinkIcon?(url, icon)
            case .file(let project, let path, let text): self.onFile?(project, path, text)
            case .setWorkStatus(let proj, let error): self.onSetWorkStatus?(proj, error)
            case .setAutoPull(let proj, let error): self.onSetAutoPull?(proj, error)
            case .claudeAccounts(let accounts): self.onClaudeAccounts?(accounts)
            case .setClaudeAccount(let proj, let error): self.onSetClaudeAccount?(proj, error)
            case .codexAccounts(let accounts): self.onCodexAccounts?(accounts)
            case .setCodexAccount(let proj, let error): self.onSetCodexAccount?(proj, error)
            case .sidebarMutation(let order, let groups, let pins, let error):
                self.onSidebarMutation?(order, groups, pins, error)
            case .fileChunk(let chunk): self.onFileChunk?(chunk)
            case .actionFailed(let project, let error):
                self.onActionFailed?(project, error)
            case .revealTerminal(let error):
                if let error { self.onActionError?(error) }
            case .limitWayFailed(let error): self.onActionError?(error)
            case .openTab(let project, let id): self.onOpenTab?(project, id)
            case .agentOptions(let agents): self.onAgentOptions?(agents)
            case .agentSessions(let page): self.onAgentSessions?(page)
            case .chatSearch(let page): self.onChatSearch?(page)
            case .listDir(let contents): self.onListDir?(contents)
            case .locatePath(let located): self.onLocatePath?(located)
            case .serviceOp(let error):
                if let error { self.onActionError?(error) } else { self.onProjectsChanged?() }
            case .startReply(let project, let error): self.onStartReply?(project, error)
            case .toggleReply(let project, let service, let error): self.onToggleReply?(project, service, error)
            case .restartReply(let project, let service, let error):
                self.onRestartReply?(project, service, error)
                if error == nil { self.onProjectsChanged?() }
            case .projectsChanged: self.onProjectsChanged?()
            case .statusChanged(let proj): self.onStatusChanged?(proj)
            case .git(let proj, let snapshot, let error):
                self.onGit?(proj, snapshot, error)
            case .gitDiff(let proj, let path, let diff, let binary, let truncated, let error):
                let result = error == nil ? GitDiffResult(diff: diff, binary: binary, truncated: truncated) : nil
                self.onGitDiff?(proj, path, result, error)
            case .gitDiffs(let proj, let entries, let error):
                self.onGitDiffs?(proj, entries, error)
            case .gitCommit(let proj, let error, let hook): self.onGitCommit?(proj, error, hook)
            case .gitPush(let proj, let error): self.onGitPush?(proj, error)
            case .gitGenMessage(let proj, let message, let error, let limit, let retried):
                self.onGitGenMessage?(proj, message, error, limit, retried)
            case .gitGenPr(let proj, let title, let body, let error, let limit, let retried):
                self.onGitGenPr?(proj, title, body, error, limit, retried)
            case .gitCreatePr(let proj, let url, let error): self.onGitCreatePr?(proj, url, error)
            case .gitPull(let proj, let error): self.onGitPull?(proj, error)
            case .gitFetch(let proj, let error): self.onGitFetch?(proj, error)
            case .gitAutoPullUndo(let proj, let error): self.onGitAutoPullUndo?(proj, error)
            case .gitBranches(let proj, let current, let branches, let error):
                self.onGitBranches?(proj, current, branches, error)
            case .gitCheckout(let proj, let error): self.onGitCheckout?(proj, error)
            case .gitCreateBranch(let proj, let error): self.onGitCreateBranch?(proj, error)
            case .gitDiscardAll(let proj, let undo, let error): self.onGitDiscardAll?(proj, undo, error)
            case .gitRestoreDiscarded(let proj, let error): self.onGitRestoreDiscarded?(proj, error)
            case .gitConflict(let proj, let verb, let error): self.onGitConflict?(proj, verb, error)
            case .gitMergeRun(let run): self.onGitMergeRun?(run)
            case .gitDiscardFiles(let proj, let paths, let undo, let error):
                self.onGitDiscardFiles?(proj, paths, undo, error)
            case .agentDialog(let read): self.onAgentDialog?(read)
            case .actionPopup(let reply): self.onActionPopup?(reply)
            case .runAfter(let waits): self.onRunAfter?(waits)
            case .tellWhen(let event): self.onTellWhen?(event)
            case .todos(let rev, let items, let error): self.onTodos?(rev, items, error)
            case .todoResult(let result): self.onTodoResult?(result)
            case .queued(let rev, let items, let refused, let reqId):
                // A kept prompt that's refused stays kept, not put back in the field.
                self.onQueued?(rev, items, reqId == nil ? refused : nil)
                if let reqId { self.onPromptAnswer?(reqId, refused.map { .refused($0.error) } ?? .taken) }
            case .runAfterOptions(let proj, let action, let options, let error):
                self.onRunAfterOptions?(proj, action, options, error)
            case .runAfterArm(let proj, let error): self.onRunAfterArm?(proj, error)
            case .gitScanSecrets(let reply): self.onGitScanSecrets?(reply)
            case .gitFileParts(let reply): self.onGitFileParts?(reply)
            case .envSecret(let reply): self.onEnvSecret?(reply)
            case .gitBranchFiles(let reply): self.onGitBranchFiles?(reply)
            case .gitTurnFiles(let reply): self.onGitTurnFiles?(reply)
            case .gitTurnDiffs(let reply): self.onGitTurnDiffs?(reply)
            case .gitBranchDiffs(let proj, let entries, let error):
                self.onGitDiffs?(GitExtrasStore.branchKey(proj), entries, error)
            case .gitPrDiscussion(let reply): self.onGitPrDiscussion?(reply)
            case .gitReviewThreads(let reply): self.onGitReviewThreads?(reply)
            case .gitReviewThread(let change): self.onGitReviewThread?(change)
            case .prReview(let reply): self.onPrReview?(reply)
            case .mergedCopies(let copies): self.onMergedCopies?(copies)
            case .copyWork(let reply): self.onCopyWork?(reply)
            case .gitIssues(let reply): self.onGitIssues?(reply)
            case .gitIssue(let reply): self.onGitIssue?(reply)
            case .startFromIssue(let reply): self.onStartFromIssue?(reply)
            case .talkPlan(let reply): self.onTalkPlan?(reply)
            case .talkRun(let reply): self.onTalkRun?(reply)
            case .gitCheckLog(let reply): self.onGitCheckLog?(reply)
            case .writeFile(let reply): self.onWriteFile?(reply)
            case .gitChanged(let proj): self.onGitChanged?(proj)
            case .gitHistory(let proj, let skip, let page, let error): self.onGitHistory?(proj, skip, page, error)
            case .gitHistorySearch(let proj, let query, let page, let error):
                self.onGitHistorySearch?(proj, query, page, error)
            case .gitBranchPulls(let proj, let pulls): self.onGitBranchPulls?(proj, pulls)
            case .gitChecks(let proj, let checks, let error): self.onGitChecks?(proj, checks, error)
            case .ciFixLoop(let proj, let loop, let error): self.onCiFixLoop?(proj, loop, error)
            case .gitCommitChecks(let proj, let states): self.onGitCommitChecks?(proj, states)
            case .gitChecksRerun(let proj, let error): self.onGitChecksRerun?(proj, error)
            case .gitMergePr(let proj, let number, let deleted, let error):
                self.onGitMergePr?(proj, number, deleted, error)
            case .gitMergeWhenReady(let proj, let cancel, let error):
                self.onGitMergeWhenReady?(proj, cancel, error)
            case .gitMergeWatch(let proj, let watch):
                self.onGitMergeWatch?(proj, watch)
            case .gitCommitFiles(let proj, let hash, let files, let error):
                self.onGitCommitFiles?(proj, hash, files, error)
            case .gitCommitPatch(let proj, let hash, let path, let result, let error):
                self.onGitCommitPatch?(proj, hash, path, result, error)
            case .gitAuto(let proj, let run, let error): self.onGitAuto?(proj, run, error)
            case .updateCheck(let check): self.onUpdateCheck?(check)
            case .updateProgress(let step): self.onUpdateProgress?(step)
            case .updateInstall(let cancelled, let error): self.onUpdateInstall?(cancelled, error)
            case .updateCancel(let stopping): self.onUpdateCancel?(stopping)
            case .updateScheduled(let scheduled): self.onUpdateScheduled?(scheduled)
            case .updateSchedule(let scheduled, let error): self.onUpdateSchedule?(scheduled, error)
            case .updateUnschedule(let cancelled): self.onUpdateUnschedule?(cancelled)
            case .keepAwake(let state): self.onKeepAwake?(state)
            case .keepAwakeSet(let state, let error): self.onKeepAwakeSet?(state, error)
            case .disk(let state): self.onDisk?(state)
            case .diskClean(let state, let error): self.onDiskClean?(state, error)
            case .power(let state): self.onPower?(state)
            case .powerSet(let action, let state, let error): self.onPowerSet?(action, state, error)
            case .launchLpm(let error): self.onLaunchLpm?(error)
            case .gitAutoSwitchBase(let proj, let base, let error, let pullError):
                self.onGitAutoSwitchBase?(proj, base, error, pullError)
            case .apnsToken(let ok, let count): self.onApnsToken?(ok, count)
            case .answerAgent(let reqId, let error): self.onAnswerAgent?(reqId, error)
            case .rewindAgent(let reqId, let reply): self.onRewindAgent?(reqId, reply)
            case .startCheck(let project, let profile, let service, let items):
                self.onStartCheck?(project, profile, service, items)
            case .startFix(let project, let profile, let items, let open, let error):
                self.onStartFix?(project, profile, items, open, error)
            case .stopAgent(let reqId, let back, let error): self.onStopAgent?(reqId, back, error)
            case .takeBack(let reqId, let taken, let error): self.onTakeBack?(reqId, taken, error)
            case .setAgentMode(let reqId, let mode, let error): self.onAgentMode?(reqId, mode, error)
            case .chatModel(let reqId, let model, let error): self.onChatModel?(reqId, model, error)
            case .undoTurns(let reqId, let turns, let error): self.onUndoTurns?(reqId, turns, error)
            case .undoTurnPlan(let reqId, let plan, let error): self.onUndoTurnPlan?(reqId, plan, error)
            case .undoTurn(let reqId, let undo, let error): self.onUndoTurn?(reqId, undo, error)
            case .undoTurnRedo(let reqId, let error): self.onUndoTurnRedo?(reqId, error)
            case .mcpServersReply(let reply): self.onMcpServersReply?(reply)
            case .mcpServersChanged(let project): self.onMcpServersChanged?(project)
            case .tabShares(let shares): self.onTabShares?(shares)
            case .shareChange(let shares, let error): self.onShareChange?(shares, error)
            case .shareTyped(let guest): self.onShareTyped?(guest)
            case .agentStatus(let reqId, let reply): self.onAgentStatus?(reqId, reply)
            case .liveActivity(let ok): self.onLiveActivity?(ok)
            case .composerActions(let actions): self.onComposerActions?(actions)
            case .transformVariant(let reqId, let idx, let text, let error):
                self.onTransformVariant?(reqId, idx, text, error)
            case .transformDone(let reqId, let ok): self.onTransformDone?(reqId, ok)
            case .composerDraft(let id, let text, let rev, let origin, let todo):
                self.onComposerDraft?(id, text, rev, origin, false, todo)
            case .services(let proj, let running, let services, let error):
                self.onServices?(proj, running, services, error)
            case .serviceLogs(let proj, let pane, let text, let error):
                self.onServiceLogs?(proj, pane, text, error)
            case .actionBgOutput(let runId, let snapshot):
                self.onActionBgOutput?(runId, snapshot)
            case .actionBgStartFailed(let runId, let error):
                self.onActionBgStartFailed?(runId, error)
            case .backgroundRuns(let proj, let runs):
                self.onBackgroundRuns?(proj, runs)
            case .historyQuery(let items, let hasMore): self.onHistoryQuery?(items, hasMore)
            case .historySaveDraft(let ok): self.onHistorySaveDraft?(ok)
            case .historyToggleFavorite(let id, let favorite, let error):
                self.onHistoryToggleFavorite?(id, favorite, error)
            case .historyMutated(let ok, let error): self.onHistoryMutated?(ok, error)
            case .historyDeleted(let message, let error): self.onHistoryDeleted?(message, error)
            case .historyRestored(let error): self.onHistoryRestored?(error)
            case .historyFolders(let folders): self.onHistoryFolders?(folders)
            case .historyCreateFolder(let folder, let error): self.onHistoryCreateFolder?(folder, error)
            case .listDirs(let listing, let error): self.onListDirs?(listing, error)
            case .makeDir(let listing, let error): self.onMakeDir?(listing, error)
            case .listSshHosts(let hosts, let error): self.onListSshHosts?(hosts, error)
            case .checkSshProject(let reqId, let answer): self.onCheckSshProject?(reqId, answer)
            case .machines(let machines): self.onMachines?(machines)
            case .machinePair(let slug, let offer, let error): self.onMachinePair?(slug, offer, error)
            case .createProject(let name, let error): self.onCreateProject?(name, error)
            case .createSshProject(let name, let error): self.onCreateSshProject?(name, error)
            case .cloneProject(let name, let error): self.onCloneProject?(name, error)
            case .readConfig(let project, let layer, let content, let available, let shared, let error):
                self.onReadConfig?(project, layer, content, available, shared, error)
            case .saveConfig(let project, let layer, let name, let error):
                self.onSaveConfig?(project, layer, name, error)
            case .serviceBody(let project, let key, let body, let source, let error):
                self.onServiceBody?(project, key, body, source, error)
            case .actionBody(let project, let key, let body, let section, let source, let error):
                self.onActionBody?(project, key, body, section, source, error)
            case .saveService(let project, let key, let error): self.onSaveService?(project, key, error)
            case .deleteService(let project, let key, let error): self.onDeleteService?(project, key, error)
            case .saveProfile(let project, let name, let error): self.onSaveProfile?(project, name, error)
            case .deleteProfile(let project, let name, let error): self.onDeleteProfile?(project, name, error)
            case .saveAction(let project, let key, let error): self.onSaveAction?(project, key, error)
            case .deleteAction(let project, let key, let error): self.onDeleteAction?(project, key, error)
            case .memory(let project, let list, let error): self.onMemory?(project, list, error)
            case .memorySession(let project, let name, let session, let error):
                self.onMemorySession?(project, name, session, error)
            case .memorySave(let project, let name, let error): self.onMemorySave?(project, name, error)
            case .memoryDelete(let project, let name, let error): self.onMemoryDelete?(project, name, error)
            case .memoryChanged(let project): self.onMemoryChanged?(project)
            case .memorySearch(let project, let query, let hits, let error):
                self.onMemorySearch?(project, query, hits, error)
            case .lpmCommandReply(let reply): self.onLpmCommandReply?(reply)
            case .lpmCommandsChanged(let project): self.onLpmCommandsChanged?(project)
            case .notesChats(let project, let chats, let error): self.onNotesChats?(project, chats, error)
            case .notesCreateChat(let project, let chat, let error):
                self.onNotesCreateChat?(project, chat, error)
            case .notesRenameChat(let project, let chatId, let error):
                self.onNotesRenameChat?(project, chatId, error)
            case .notesPinChat(let project, let chatId, let pinned, let error):
                self.onNotesPinChat?(project, chatId, pinned, error)
            case .notesDeleteChat(let project, let chatId, let error):
                self.onNotesDeleteChat?(project, chatId, error)
            case .notesMessages(let project, let chatId, let beforeId, let messages, let error):
                self.onNotesMessages?(project, chatId, beforeId, messages, error)
            case .notesAddMessage(let project, let chatId, let message, let error):
                self.onNotesAddMessage?(project, chatId, message, error)
            case .notesEditMessage(let project, let id, let error):
                self.onNotesEditMessage?(project, id, error)
            case .notesDeleteMessage(let project, let id, let error):
                self.onNotesDeleteMessage?(project, id, error)
            case .notesSearch(let project, let query, let hits, let error):
                self.onNotesSearch?(project, query, hits, error)
            case .notesMentions(let reqId, let notes, let error):
                self.onNotesMentions?(reqId, notes, error)
            case .notesSearchOthers(let project, let query, let hits):
                self.onNotesSearchOthers?(project, query, hits)
            case .notesAttachment(let project, let hash, let data, let error):
                self.onNotesAttachment?(project, hash, data, error)
            case .pong, .unknown: break
        }
    }

    private func noteStillThere() {
        lastHeard = Date()
        guard farewellPending else { return }
        farewellPending = false
        onFarewellWithdrawn?()
    }

    private func set(_ s: State) {
        state = s
        onState?(s)
    }

    private func main(_ block: @escaping () -> Void) {
        DispatchQueue.main.async(execute: block)
    }
}

/// Evaluates the server's TLS trust for the wss:// link with trust-on-first-use
/// certificate pinning. The desktop serves a self-signed cert, so default trust
/// evaluation always fails; instead the identity is the SHA-256 of the leaf
/// certificate's DER bytes, matched against a per-Mac pin.
///
/// - `expected` (QR pairing): the fingerprint the QR advertised — accept iff the
///   observed cert matches it, else abort the pairing.
/// - `pinProvider` (reconnect): the stored pin for this Mac, read fresh each
///   handshake — accept iff it matches; a nil pin is a first/migration connect,
///   accepted so the model can pin the observed fingerprint after auth (TOFU).
///
/// `@unchecked Sendable`: the mutable `observed` is guarded by the lock, and the
/// immutable config is set before the session issues any challenge.
final class PinningDelegate: NSObject, URLSessionDelegate, URLSessionWebSocketDelegate, @unchecked Sendable {
    weak var client: LpmClient?

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask,
                    didOpenWithProtocol protocolName: String?) {
        client?.noteOpened(webSocketTask)
    }
    private let pinProvider: (() -> String?)?
    private let expected: String?
    private let lock = NSLock()
    private var _observed: String?
    // The certificate this connection paired over. The pairing client stays on as
    // the session's, so without it a later reconnect would still trust the way
    // pairing did — anything, or the QR's fingerprint — until the app restarts.
    private var _pinned: String?

    var observed: String? {
        lock.lock(); defer { lock.unlock() }
        return _observed
    }

    func adoptObservedPin() {
        lock.lock(); _pinned = _observed; lock.unlock()
    }

    init(pinProvider: (() -> String?)?, expected: String?) {
        self.pinProvider = pinProvider
        self.expected = expected
    }

    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              let trust = challenge.protectionSpace.serverTrust,
              let fingerprint = CertPinning.leafFingerprint(trust) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }
        lock.lock(); _observed = fingerprint; let pinned = _pinned; lock.unlock()

        let accept = { completionHandler(.useCredential, URLCredential(trust: trust)) }

        if let pinned {
            if fingerprint == pinned { accept() }
            else {
                completionHandler(.cancelAuthenticationChallenge, nil)
                client?.notePinMismatch(pairing: false)
            }
            return
        }
        if let expected {
            if fingerprint == expected { accept() }
            else {
                completionHandler(.cancelAuthenticationChallenge, nil)
                client?.notePinMismatch(pairing: true)
            }
            return
        }
        if let pin = pinProvider?() {
            if fingerprint == pin { accept() }
            else {
                completionHandler(.cancelAuthenticationChallenge, nil)
                client?.notePinMismatch(pairing: false)
            }
            return
        }
        // No pin yet (fresh pair, or a Mac paired before TLS existed): accept and
        // let the model pin the observed fingerprint once auth/pair succeeds.
        accept()
    }
}
