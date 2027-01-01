package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.ActionBgOutput
import cx.lpm.mobile.core.model.ActionPopupReply
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.AgentSessionsPage
import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.AutoPullMode
import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationLiveOutput
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationMail
import cx.lpm.mobile.core.model.BackgroundRunSummary
import cx.lpm.mobile.core.model.ChatSearchPage
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.CiFixLoop
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.model.CodexAccounts
import cx.lpm.mobile.core.model.CommitFile
import cx.lpm.mobile.core.model.CommitHookFailure
import cx.lpm.mobile.core.model.ComposerAction
import cx.lpm.mobile.core.model.ControlOwner
import cx.lpm.mobile.core.model.ConversationUpdate
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CustomWorkStatus
import cx.lpm.mobile.core.model.DictationEvent
import cx.lpm.mobile.core.model.DirListing
import cx.lpm.mobile.core.model.FileChunk
import cx.lpm.mobile.core.model.GenerateRequest
import cx.lpm.mobile.core.model.GitAutoRun
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitDiffEntry
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitMergeRun
import cx.lpm.mobile.core.model.GitMergeWatch
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.HistoryFolder
import cx.lpm.mobile.core.model.HistoryItem
import cx.lpm.mobile.core.model.HistoryPage
import cx.lpm.mobile.core.model.HistoryRow
import cx.lpm.mobile.core.model.LimitReminder
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.LocatedPath
import cx.lpm.mobile.core.model.MacBuild
import cx.lpm.mobile.core.model.MacDisk
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.core.model.MacPower
import cx.lpm.mobile.core.model.MacUpdateCheck
import cx.lpm.mobile.core.model.MacUpdateStep
import cx.lpm.mobile.core.model.MachinePairOffer
import cx.lpm.mobile.core.model.MemoryList
import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.MemorySession
import cx.lpm.mobile.core.model.MentionComputer
import cx.lpm.mobile.core.model.MentionEntry
import cx.lpm.mobile.core.model.MentionNote
import cx.lpm.mobile.core.model.NoteChat
import cx.lpm.mobile.core.model.NoteMessage
import cx.lpm.mobile.core.model.NoteSearchHit
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectDirContents
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.RemoteMachine
import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.core.model.ServiceInfo
import cx.lpm.mobile.core.model.SharedStart
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.core.model.SlashCommand
import cx.lpm.mobile.core.model.SshCheckAnswer
import cx.lpm.mobile.core.model.SshHostInfo
import cx.lpm.mobile.core.model.StatusEntry
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TodoResult
import cx.lpm.mobile.core.model.UploadStep
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.model.WakeTarget
import cx.lpm.mobile.core.model.WeeklyRecap
import cx.lpm.mobile.core.protocol.AnswerVideosReply
import cx.lpm.mobile.core.protocol.AnswersReply
import cx.lpm.mobile.core.protocol.ConversationDetailReply
import cx.lpm.mobile.core.protocol.ConversationImageReply
import cx.lpm.mobile.core.protocol.ConversationPageReply
import cx.lpm.mobile.core.protocol.ConversationPinsReply
import cx.lpm.mobile.core.protocol.CopyWorkReply
import cx.lpm.mobile.core.protocol.EnvSecretReply
import cx.lpm.mobile.core.protocol.Inbound
import cx.lpm.mobile.core.protocol.LpmCommandsInbound
import cx.lpm.mobile.core.protocol.McpServersInbound
import cx.lpm.mobile.core.protocol.MergedCopiesReply
import cx.lpm.mobile.core.protocol.QueuedList
import cx.lpm.mobile.core.protocol.RunAfterArmReply
import cx.lpm.mobile.core.protocol.RunAfterList
import cx.lpm.mobile.core.protocol.RunAfterOptionsReply
import cx.lpm.mobile.core.protocol.StartCheckReply
import cx.lpm.mobile.core.protocol.StartFixReply
import cx.lpm.mobile.core.protocol.TabShareInbound
import cx.lpm.mobile.core.protocol.TakeBackReply
import cx.lpm.mobile.core.protocol.TalkPlanReply
import cx.lpm.mobile.core.protocol.TalkRunReply
import cx.lpm.mobile.core.protocol.TellWhenAnswer
import cx.lpm.mobile.core.protocol.TellWhenDone
import cx.lpm.mobile.core.protocol.TellWhenList
import cx.lpm.mobile.core.protocol.TerminalRunFrame
import cx.lpm.mobile.core.protocol.TodoList
import cx.lpm.mobile.core.protocol.UndoTurnPlanReply
import cx.lpm.mobile.core.protocol.UndoTurnRedoReply
import cx.lpm.mobile.core.protocol.UndoTurnReply
import cx.lpm.mobile.core.protocol.UndoTurnsReply
import java.time.Instant
import kotlinx.serialization.json.JsonObject

/**
 * Where [LpmClient] hands what the Mac said, one callback per frame kind, always on
 * the main thread. Each session store assigns the ones its area owns in
 * `SessionStore.wire`; replies to requests carry `error` null on success.
 */
@Suppress("ktlint:standard:max-line-length")
abstract class LpmClientCallbacks {
    var onState: ((LpmClient.State) -> Unit)? = null
    var onOutput: ((id: String, data: String) -> Unit)? = null

    /** A terminal drew, after [onOutput] or [onSeed]: for what reads its screen again. */
    var onDrew: ((id: String) -> Unit)? = null
    var onSeed: ((id: String, cols: Int, rows: Int, data: String, reset: Boolean) -> Unit)? = null
    var onControl: ((id: String, owner: ControlOwner?) -> Unit)? = null
    var onSize: ((id: String, cols: Int, rows: Int) -> Unit)? = null
    var onExit: ((id: String, code: Int, gone: Boolean) -> Unit)? = null
    var onProjects: ((List<Project>) -> Unit)? = null

    // The Mac's work-status palette and auto pull setting, with every projects reply.
    var onWorkStatusPalette: (
        (
            statuses: List<CustomWorkStatus>,
            order: List<String>
        ) -> Unit
    )? = null
    var onAutoPullMode: ((AutoPullMode) -> Unit)? = null

    // How many seen agents a project lists before folding the rest, also with every
    // projects reply.
    var onSeenAgentsShown: ((Int) -> Unit)? = null

    // Whether the Mac keeps finished agents as seen once opened, likewise.
    var onKeepFinishedAgents: ((Boolean) -> Unit)? = null

    // What the Mac starts a new video with, likewise; null where it can't be asked for one.
    var onVideoQuality: ((VideoQuality?) -> Unit)? = null
    var onSidebar: (
        (order: List<String>, groups: List<ProjectFolder>, pins: List<String>?) -> Unit
    )? =
        null

    // The Mac's folders, order or pins changed.
    var onSidebarChanged: (() -> Unit)? = null
    var onStats: ((stats: AgentStats?, error: String?) -> Unit)? = null
    var onLimits: ((snapshot: LimitsSnapshot?, error: String?) -> Unit)? = null
    var onWeeklyRecap: (
        (week: String, period: String, recap: WeeklyRecap?, error: String?) -> Unit
    )? = null
    var onLimitsChanged: ((snapshot: LimitsSnapshot) -> Unit)? = null
    var onLimitReminders: ((reminders: List<LimitReminder>, error: String?) -> Unit)? = null
    var onReadUsage: ((account: String, error: String?) -> Unit)? = null
    var onGenerateRequests: ((requests: List<GenerateRequest>) -> Unit)? = null
    var onAnswerGenerate: ((id: String, error: String?) -> Unit)? = null
    var onSignInRequests: ((requests: List<SignInRequest>) -> Unit)? = null
    var onAnswerSignIn: ((id: String, error: String?) -> Unit)? = null
    var onStopSignins: ((changed: Int, error: String?) -> Unit)? = null
    var onWake: ((ok: Boolean) -> Unit)? = null
    var onSpeech: ((reqId: String, audio: String?, error: String?) -> Unit)? = null
    var onTerminals: ((project: String, terminals: List<TerminalInfo>) -> Unit)? = null
    var onSlash: ((id: String, commands: List<SlashCommand>) -> Unit)? = null
    var onUpload: ((id: String, reqId: String, path: String) -> Unit)? = null
    var onUploadStep: ((UploadStep) -> Unit)? = null
    var onDictation: ((DictationEvent) -> Unit)? = null
    var onMentions: (
        (project: String, entries: List<MentionEntry>, computers: List<MentionComputer>) -> Unit
    )? = null
    var onHistory: ((project: String, rows: List<HistoryRow>) -> Unit)? = null
    var onStatus: (
        (
            project: String,
            entries: List<StatusEntry>,
            seen: List<StatusEntry>,
            scheduled: List<String>?
        ) -> Unit
    )? = null
    var onJobs: (
        (
            jobs: List<AutomationJob>,
            machines: List<AutomationMachine>,
            defaultAgent: String?,
            missingAgents: List<String>,
            error: String?
        ) -> Unit
    )? = null
    var onJobHistory: (
        (
            project: String,
            jobId: String,
            entries: List<AutomationHistoryEntry>,
            error: String?
        ) -> Unit
    )? = null
    var onJobLiveOutput: (
        (project: String, jobId: String, live: AutomationLiveOutput?, error: String?) -> Unit
    )? = null
    var onMailPreview: (
        (project: String, jobId: String, mail: AutomationMail?, error: String?) -> Unit
    )? = null
    var onAutomationsPause: ((error: String?) -> Unit)? = null
    var onAutomationMutation: ((project: String, jobId: String, error: String?) -> Unit)? = null
    var onAutomationFollowup: ((project: String, jobId: String, error: String?) -> Unit)? = null
    var onAutomationAnswer: ((project: String, jobId: String, error: String?) -> Unit)? = null
    var onJobConfig: (
        (
            project: String,
            jobId: String,
            job: JsonObject?,
            error: String?
        ) -> Unit
    )? = null
    var onJobSaved: ((id: String, error: String?) -> Unit)? = null
    var onJobDeleted: ((id: String, error: String?) -> Unit)? = null
    var onJobsChanged: (() -> Unit)? = null
    var onDuplicateDefaults: (
        (excludeUncommitted: Boolean, reinstallDeps: Boolean, pullLatest: Boolean) -> Unit
    )? = null
    var onDuplicateProgress: ((done: Int, total: Int, name: String) -> Unit)? = null
    var onDuplicateDone: ((Inbound.Duplicate) -> Unit)? = null
    var onProjectsChanged: (() -> Unit)? = null
    var onStatusChanged: ((project: String) -> Unit)? = null

    // A duplicate/remove failed; success is silent (projects-changed refreshes the list).
    var onActionError: ((message: String) -> Unit)? = null

    // The offline send queue is full, so a new request was dropped.
    var onSendQueueFull: (() -> Unit)? = null

    // A runAction/newTerminal/resumeSession the Mac couldn't execute.
    var onStartReply: ((project: String?, error: String?) -> Unit)? = null
    var onToggleReply: ((project: String?, service: String?, error: String?) -> Unit)? = null
    var onRestartReply: ((project: String?, service: String?, error: String?) -> Unit)? = null
    var onActionFailed: ((project: String, message: String) -> Unit)? = null

    // The Mac's Open on <phone>: a tab to open here.
    var onOpenTab: ((project: String, id: String) -> Unit)? = null

    // The agents a new tab can start, past conversations to resume, one folder for Files.
    var onAgentOptions: ((agents: List<AgentOption>) -> Unit)? = null
    var onAgentSessions: ((page: AgentSessionsPage) -> Unit)? = null
    var onChatSearch: ((page: ChatSearchPage) -> Unit)? = null
    var onListDir: ((contents: ProjectDirContents) -> Unit)? = null
    var onLocatePath: ((located: LocatedPath) -> Unit)? = null

    // Git review replies; a null `snapshot` means the `git` request hard-failed.
    var onGit: ((project: String, snapshot: GitSnapshot?, error: String?) -> Unit)? = null
    var onGitDiff: (
        (project: String, path: String, result: GitDiffResult?, error: String?) -> Unit
    )? = null
    var onGitDiffs: ((project: String, entries: List<GitDiffEntry>, error: String?) -> Unit)? = null

    // `hook` when a git hook stopped the commit.
    var onGitCommit: (
        (project: String, error: String?, hook: CommitHookFailure?) -> Unit
    )? = null
    var onGitPush: ((project: String, error: String?) -> Unit)? = null
    var onGitGenMessage: (
        (
            project: String,
            message: String?,
            error: String?,
            limit: AILimitReply?,
            retried: AIRetried?
        ) -> Unit
    )? = null
    var onGitGenPr: (
        (
            project: String,
            title: String?,
            body: String?,
            error: String?,
            limit: AILimitReply?,
            retried: AIRetried?
        ) -> Unit
    )? = null
    var onGitCreatePr: ((project: String, url: String?, error: String?) -> Unit)? = null
    var onGitPull: ((project: String, error: String?) -> Unit)? = null
    var onGitFetch: ((project: String, error: String?) -> Unit)? = null
    var onGitAutoPullUndo: ((project: String, error: String?) -> Unit)? = null
    var onGitBranches: (
        (project: String, current: String, branches: List<GitBranch>, error: String?) -> Unit
    )? = null
    var onGitCheckout: ((project: String, error: String?) -> Unit)? = null
    var onGitDiscardAll: ((project: String, undo: String?, error: String?) -> Unit)? = null
    var onGitRestoreDiscarded: ((project: String, error: String?) -> Unit)? = null
    var onGitDiscardFiles: (
        (project: String, paths: List<String>, undo: String?, error: String?) -> Unit
    )? = null
    var onGitConflict: ((project: String, verb: String, error: String?) -> Unit)? = null
    var onGitMergeRun: ((GitMergeRun) -> Unit)? = null
    var onGitChanged: ((project: String) -> Unit)? = null

    // `pulls` is null when they couldn't be read.
    var onGitBranchPulls: ((project: String, pulls: List<GitBranchPull>?) -> Unit)? = null
    var onGitHistorySearch: (
        (project: String, query: String, page: HistoryPage?, error: String?) -> Unit
    )? = null

    // Commit history: a page of commits, one commit's files, one file's patch in it.
    var onGitHistory: ((project: String, skip: Int, page: HistoryPage?, error: String?) -> Unit)? =
        null

    // CI: how the branch stands (null when it has none to show), and the failed jobs
    // run again.
    var onGitChecks: ((project: String, checks: GitChecks?, error: String?) -> Unit)? = null
    var onGitCommitChecks: ((project: String, states: Map<String, CiCheck.State>) -> Unit)? = null
    var onGitChecksRerun: ((project: String, error: String?) -> Unit)? = null

    // Keep fixing until green, as a reply or as any change after it.
    var onCiFixLoop: ((project: String, loop: CiFixLoop?, error: String?) -> Unit)? = null

    // The review's extras: secrets, branch scope, the PR review, check logs, saves.
    var onGitExtras: ((frame: cx.lpm.mobile.core.protocol.Inbound) -> Unit)? = null

    // A service's secrets: any of the four answers, paired by its `reqId`.
    var onEnvSecret: ((reply: EnvSecretReply) -> Unit)? = null

    // Reviewing pull requests: the ones waiting on you, one opened, a review sent.
    var onPrReview: ((frame: cx.lpm.mobile.core.protocol.Inbound) -> Unit)? = null

    // An agent tab's conversation, its earlier entries, and what one tool call held.
    var onConversation: ((update: ConversationUpdate) -> Unit)? = null
    var onConversationPage: ((reply: ConversationPageReply) -> Unit)? = null
    var onAnswerVideos: ((reply: AnswerVideosReply) -> Unit)? = null
    var onConversationPins: ((reply: ConversationPinsReply) -> Unit)? = null
    var onConversationDetail: ((reply: ConversationDetailReply) -> Unit)? = null
    var onConversationImage: ((reply: ConversationImageReply) -> Unit)? = null

    // The Talk button: the plan the Mac made of a sentence, and whether it ran it.
    var onTalkPlan: ((reply: TalkPlanReply) -> Unit)? = null
    var onTalkRun: ((reply: TalkRunReply) -> Unit)? = null

    // Run after: every wait the Mac holds (pushed), what an action can wait for, and
    // whether arming one went through.
    var onRunAfter: ((reply: RunAfterList) -> Unit)? = null
    var onRunAfterOptions: ((reply: RunAfterOptionsReply) -> Unit)? = null
    var onRunAfterArm: ((reply: RunAfterArmReply) -> Unit)? = null

    // Tell Me When It Finishes: what runs in a terminal open here, everything the Mac
    // will tell of, its answer to being asked, and the news.
    var onTerminalRun: ((frame: TerminalRunFrame) -> Unit)? = null
    var onTellWhens: ((reply: TellWhenList) -> Unit)? = null
    var onTellWhen: ((reply: TellWhenAnswer) -> Unit)? = null
    var onTellWhenDone: ((frame: TellWhenDone) -> Unit)? = null

    // To-dos: the Mac's whole list, as the answer to every change and as a push.
    var onTodos: ((reply: TodoList) -> Unit)? = null
    var onTodoResult: ((result: TodoResult) -> Unit)? = null

    // Every tab's queued prompts, as the answer to every request and as a push.
    var onQueued: ((reply: QueuedList) -> Unit)? = null

    // The answer to a kept prompt, by the `reqId` it was sent with.
    var onPromptAnswer: ((reply: QueuedList) -> Unit)? = null

    // The copies whose pull request has merged.
    var onMergedCopies: ((reply: MergedCopiesReply) -> Unit)? = null

    // About a copy's setup, or merging it into its original.
    var onCopyWork: ((reply: CopyWorkReply) -> Unit)? = null

    // The open pull request merged, and whether its branch went with it.
    var onGitMergePr: (
        (project: String, number: Int, deletedBranch: Boolean, error: String?) -> Unit
    )? = null

    // Merge When Checks Pass armed or stopped, and how a wait stands (pushed).
    var onGitMergeWhenReady: ((project: String, cancel: Boolean, error: String?) -> Unit)? = null
    var onGitMergeWatch: ((project: String, watch: GitMergeWatch) -> Unit)? = null
    var onGitCommitFiles: (
        (project: String, hash: String, files: List<CommitFile>?, error: String?) -> Unit
    )? = null
    var onGitCommitPatch: (
        (
            project: String,
            hash: String,
            path: String,
            result: GitDiffResult?,
            error: String?
        ) -> Unit
    )? = null

    // A fresh pairing succeeded: the credential plus the Mac's advertised identity and
    // its current candidate addresses (empty on older Macs).
    var onPaired: (
        (
            deviceId: String,
            token: String,
            serverId: String?,
            serverName: String?,
            hosts: List<String>,
            platform: String?
        ) -> Unit
    )? = null

    // Approve-on-Mac pairing: the dialog is up showing `matchCode`, or it was refused.
    var onPairPending: ((matchCode: String) -> Unit)? = null
    var onPairDenied: ((reason: String, message: String?) -> Unit)? = null

    // The Mac said why it's closing the connection, just before it does; then
    // answered again after all.
    var onFarewell: ((reason: String, at: Instant) -> Unit)? = null
    var onFarewellWithdrawn: (() -> Unit)? = null

    // The raw text of every `projects` and `sidebar` frame, for the saved list.
    var onListFrame: ((text: String) -> Unit)? = null
    var onTerminalsFrame: ((frame: Inbound.Terminals, text: String) -> Unit)? = null

    var onAnswers: ((reply: AnswersReply) -> Unit)? = null

    // The raw text of every frame, for a short link that reads its replies itself (a share).
    var onFrameText: ((text: String) -> Unit)? = null

    // `ready` carried the Mac's identity / candidate addresses (keyed by the frame's
    // serverId — a pairing connection has no active record yet) / lpm build.
    var onIdentity: ((serverId: String?, serverName: String?, platform: String?) -> Unit)? = null
    var onAdvertisedHosts: ((serverId: String?, hosts: List<String>) -> Unit)? = null
    var onWakeTargets: ((serverId: String?, targets: List<WakeTarget>) -> Unit)? = null

    /** The login helper's port that can open lpm while it's closed; null when it's off. */
    var onLauncher: ((serverId: String?, port: Int?) -> Unit)? = null
    var onLaunchLpm: ((error: String?) -> Unit)? = null
    var onBuild: ((build: MacBuild?) -> Unit)? = null
    var onUpdateCheck: ((check: MacUpdateCheck) -> Unit)? = null
    var onUpdateProgress: ((step: MacUpdateStep) -> Unit)? = null
    var onUpdateInstall: ((cancelled: Boolean, error: String?) -> Unit)? = null
    var onUpdateCancel: ((stopping: Boolean) -> Unit)? = null
    var onUpdateScheduled: ((scheduled: ScheduledUpdate?) -> Unit)? = null
    var onUpdateSchedule: ((scheduled: ScheduledUpdate?, error: String?) -> Unit)? = null
    var onUpdateUnschedule: ((cancelled: Boolean) -> Unit)? = null

    var onKeepAwake: ((state: MacKeepAwake) -> Unit)? = null
    var onKeepAwakeSet: ((state: MacKeepAwake?, error: String?) -> Unit)? = null
    var onDisk: ((state: MacDisk) -> Unit)? = null
    var onDiskClean: ((state: MacDisk?, error: String?) -> Unit)? = null
    var onPower: ((state: MacPower) -> Unit)? = null
    var onPowerSet: ((action: MacPower.Action, state: MacPower?, error: String?) -> Unit)? = null
    var onApnsToken: ((ok: Boolean) -> Unit)? = null
    var onPushToken: ((ok: Boolean) -> Unit)? = null
    var onAnswerAgent: ((reqId: String, error: String?) -> Unit)? = null
    var onRewindAgent: ((reply: Inbound.RewindAgent) -> Unit)? = null
    var onStartCheck: ((reply: StartCheckReply) -> Unit)? = null
    var onStartFix: ((reply: StartFixReply) -> Unit)? = null
    var onStopAgent: ((reqId: String, back: Boolean?) -> Unit)? = null
    var onTakeBack: ((reply: TakeBackReply) -> Unit)? = null
    var onAgentMode: ((reply: Inbound.AgentMode) -> Unit)? = null
    var onChatModel: ((reply: Inbound.ChatModelReply) -> Unit)? = null
    var onUndoTurns: ((reply: UndoTurnsReply) -> Unit)? = null
    var onUndoTurnPlan: ((reply: UndoTurnPlanReply) -> Unit)? = null
    var onUndoTurn: ((reply: UndoTurnReply) -> Unit)? = null
    var onUndoTurnRedo: ((reply: UndoTurnRedoReply) -> Unit)? = null
    var onAgentStatus: ((reqId: String, reply: AgentStatusReply) -> Unit)? = null

    // The dialogs agents wait on, and the replies to picks from them: an `answerAgent`
    // reply goes to [onAnswerAgent] unless [onAgentDialogAnswer] takes it as its own.
    var onAgentDialog: ((read: AgentDialogRead) -> Unit)? = null
    var onAgentDialogAnswer: ((reqId: String, error: String?) -> Boolean)? = null
    var onLiveActivity: ((ok: Boolean) -> Unit)? = null
    var onComposerActions: ((actions: List<ComposerAction>) -> Unit)? = null
    var onTransformVariant: (
        (
            reqId: String,
            idx: Int,
            text: String?,
            error: String?
        ) -> Unit
    )? = null
    var onTransformDone: ((reqId: String, ok: Boolean) -> Unit)? = null

    // A composer draft mirrored from the Mac; `isSeed` marks one carried by a `seed`, and
    // `todo` is the to-do the prompt is, if it is one.
    var onComposerDraft: (
        (
            id: String,
            text: String,
            rev: Int,
            origin: String,
            isSeed: Boolean,
            todo: String?
        ) -> Unit
    )? = null
    var onServices: (
        (project: String, running: Boolean, services: List<ServiceInfo>, error: String?) -> Unit
    )? = null
    var onServiceLogs: (
        (
            project: String,
            paneIndex: Int,
            text: String?,
            error: String?
        ) -> Unit
    )? = null
    var onActionBgOutput: ((runId: String, snapshot: ActionBgOutput?) -> Unit)? = null
    var onActionPopup: ((reply: ActionPopupReply) -> Unit)? = null
    var onActionBgStartFailed: ((runId: String, error: String) -> Unit)? = null
    var onBackgroundRuns: ((project: String, runs: List<BackgroundRunSummary>) -> Unit)? = null
    var onHistoryQuery: ((items: List<HistoryItem>, hasMore: Boolean) -> Unit)? = null
    var onHistorySaveDraft: ((ok: Boolean) -> Unit)? = null
    var onHistoryToggleFavorite: ((id: String, favorite: Boolean, error: String?) -> Unit)? = null
    var onHistoryMutated: ((ok: Boolean, error: String?) -> Unit)? = null

    /**
     * The message a delete took, for Undo to hand back unchanged; null when there's none to
     * put back. Then the answer to that Undo.
     */
    var onHistoryDeleted: ((message: JsonObject?, error: String?) -> Unit)? = null
    var onHistoryRestored: ((error: String?) -> Unit)? = null
    var onHistoryFolders: ((folders: List<HistoryFolder>) -> Unit)? = null
    var onHistoryCreateFolder: ((folder: HistoryFolder?, error: String?) -> Unit)? = null
    var onRenameProject: ((project: String, error: String?) -> Unit)? = null
    var onSetProjectAbout: ((project: String, error: String?) -> Unit)? = null
    var onSetCopyPorts: ((project: String, error: String?) -> Unit)? = null
    var onCopyScripts: ((project: String, scripts: CopyScripts?, error: String?) -> Unit)? = null
    var onRemoveWarning: ((warning: String) -> Unit)? = null
    var onLinkIcon: ((url: String, icon: String?) -> Unit)? = null
    var onFile: ((project: String, path: String, text: String?) -> Unit)? = null
    var onSetWorkStatus: ((project: String, error: String?) -> Unit)? = null
    var onSetAutoPull: ((project: String, error: String?) -> Unit)? = null
    var onClaudeAccounts: ((accounts: ClaudeAccounts?) -> Unit)? = null
    var onSetClaudeAccount: ((project: String, error: String?) -> Unit)? = null
    var onCodexAccounts: ((accounts: CodexAccounts?) -> Unit)? = null
    var onSetCodexAccount: ((project: String, error: String?) -> Unit)? = null
    var onGitCreateBranch: ((project: String, error: String?) -> Unit)? = null
    var onGitAuto: ((project: String, run: GitAutoRun?, error: String?) -> Unit)? = null
    var onGitAutoSwitchBase: (
        (project: String, base: String, error: String?, pullError: String?) -> Unit
    )? = null

    // A folder or pin mutation settled, carrying the fresh layout on success.
    var onSidebarMutation: (
        (
            order: List<String>,
            groups: List<ProjectFolder>,
            pins: List<String>?,
            error: String?
        ) -> Unit
    )? = null
    var onFileChunk: ((chunk: FileChunk) -> Unit)? = null
    var onListDirs: ((listing: DirListing?, error: String?) -> Unit)? = null
    var onMakeDir: ((listing: DirListing?, error: String?) -> Unit)? = null
    var onListSshHosts: ((hosts: List<SshHostInfo>, error: String?) -> Unit)? = null
    var onCheckSshProject: ((reqId: String, answer: SshCheckAnswer) -> Unit)? = null
    var onMachines: ((machines: List<RemoteMachine>) -> Unit)? = null
    var onMachinePair: ((slug: String, offer: MachinePairOffer?, error: String?) -> Unit)? = null
    var onCreateProject: ((name: String, error: String?) -> Unit)? = null
    var onCreateSshProject: ((name: String, error: String?) -> Unit)? = null
    var onCloneProject: ((name: String, error: String?) -> Unit)? = null
    var onReadConfig: (
        (
            project: String,
            layer: String,
            content: String,
            available: Boolean,
            shared: SharedStart?,
            error: String?
        ) -> Unit
    )? = null
    var onSaveConfig: (
        (
            project: String,
            layer: String,
            name: String,
            error: String?
        ) -> Unit
    )? = null
    var onServiceBody: (
        (project: String, key: String, body: JsonObject?, source: String, error: String?) -> Unit
    )? = null
    var onActionBody: (
        (
            project: String,
            key: String,
            body: JsonObject?,
            section: String,
            source: String,
            error: String?
        ) -> Unit
    )? = null
    var onSaveService: ((project: String, key: String, error: String?) -> Unit)? = null
    var onDeleteService: ((project: String, key: String, error: String?) -> Unit)? = null
    var onSaveProfile: ((project: String, name: String, error: String?) -> Unit)? = null
    var onDeleteProfile: ((project: String, name: String, error: String?) -> Unit)? = null
    var onSaveAction: ((project: String, key: String, error: String?) -> Unit)? = null
    var onDeleteAction: ((project: String, key: String, error: String?) -> Unit)? = null

    // Session memory; `onMemoryChanged` carries the OWNER folder (a duplicate's original).
    var onMemory: ((project: String, list: MemoryList?, error: String?) -> Unit)? = null
    var onMemorySession: (
        (project: String, name: String, session: MemorySession?, error: String?) -> Unit
    )? = null
    var onMemorySave: ((project: String, name: String, error: String?) -> Unit)? = null
    var onMemoryDelete: ((project: String, name: String, error: String?) -> Unit)? = null
    var onMemoryChanged: ((project: String) -> Unit)? = null
    var onMemorySearch: (
        (project: String, query: String, hits: List<MemorySearchHit>?, error: String?) -> Unit
    )? = null

    // lpm commands: every reply and the `lpmCommandsChanged` push.
    var onLpmCommands: ((frame: LpmCommandsInbound) -> Unit)? = null
    var onMcpServers: ((frame: McpServersInbound) -> Unit)? = null
    var onTabShares: ((frame: TabShareInbound) -> Unit)? = null

    // Notes replies, each carrying the keys its request was addressed by (out of order).
    var onNotesChats: ((project: String, chats: List<NoteChat>, error: String?) -> Unit)? = null
    var onNotesCreateChat: ((project: String, chat: NoteChat?, error: String?) -> Unit)? = null
    var onNotesRenameChat: ((project: String, chatId: String, error: String?) -> Unit)? = null
    var onNotesPinChat: (
        (project: String, chatId: String, pinned: Boolean, error: String?) -> Unit
    )? = null
    var onNotesDeleteChat: ((project: String, chatId: String, error: String?) -> Unit)? = null
    var onNotesMessages: (
        (
            project: String,
            chatId: String,
            beforeId: String,
            messages: List<NoteMessage>,
            error: String?
        ) -> Unit
    )? = null
    var onNotesAddMessage: (
        (project: String, chatId: String, message: NoteMessage?, error: String?) -> Unit
    )? = null
    var onNotesEditMessage: ((project: String, id: String, error: String?) -> Unit)? = null
    var onNotesDeleteMessage: ((project: String, id: String, error: String?) -> Unit)? = null
    var onNotesSearch: (
        (project: String, query: String, hits: List<NoteSearchHit>, error: String?) -> Unit
    )? = null
    var onNotesMentions: ((reqId: String, notes: List<MentionNote>?) -> Unit)? = null
    var onNotesSearchOthers: (
        (project: String, query: String, hits: List<NoteSearchHit>) -> Unit
    )? = null
    var onNotesAttachment: (
        (
            project: String,
            hash: String,
            data: String?,
            error: String?
        ) -> Unit
    )? = null
}
