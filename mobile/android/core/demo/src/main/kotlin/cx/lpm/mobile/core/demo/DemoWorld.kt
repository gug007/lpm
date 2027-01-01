package cx.lpm.mobile.core.demo

import java.time.Clock

/**
 * All mutable state of the simulated Mac behind Demo Mode, grouped per domain. The
 * domain handlers (DemoProjects, DemoTerminals, …) read and mutate these values and
 * turn them into wire frames through the builders in DemoWorldPayloads.
 *
 * Swift keeps these as value types; here they are mutable classes whose collections
 * are replaced rather than mutated, so `copy()` is a value copy wherever Swift copies.
 */
internal class DemoWorld(val clock: Clock) {
    // Projects

    data class Svc(
        var name: String,
        var cmd: String,
        var port: Int,
        var running: Boolean,
        // Started, but its command ended: its pane, and so its logs, stay until it's
        // restarted or stopped.
        var exited: Boolean = false,
        var exitCode: Int? = null,
        // Times it was started again since it last stayed up, and when the next one is
        // due (unix millis) while it waits for it.
        var tries: Int = 0,
        var restartAt: Long? = null,
        var gaveUp: Boolean = false
    )

    data class Profile(var name: String, var services: List<String>)

    data class Status(
        val key: String,
        // Running | Done | Waiting | Error
        val value: String,
        val priority: Int,
        // unix millis
        val timestamp: Long,
        // the terminal reporting it
        val paneID: String,
        // unix millis; 0 when never seen starting
        val turnStart: Long = 0,
        // unix millis; 0 while it runs
        val endedAt: Long = 0,
        // unix millis; only on a seen agent
        val seenAt: Long = 0
    )

    data class Project(
        var name: String,
        var label: String,
        var about: String = "",
        var running: Boolean,
        var isRemote: Boolean = false,
        var sshHost: String? = null,
        var parentName: String = "",
        var worktree: Boolean = false,
        // The person-set work status, as the raw wire dict the Mac would send.
        var workStatus: Dict? = null,
        var autoPull: Boolean? = null,
        // An original's `copyPorts` (the step between copies' ports), and a copy's
        // `copySlot`, as their YAML would hold them (DemoCopyPorts).
        var copyPorts: Int? = null,
        // An original's `copySetup` and `copyCleanup` (DemoCopyScripts).
        var copySetup: String = "",
        var copyCleanup: String = "",
        // While a new copy's setup script runs, as the wire says it.
        var setup: Dict? = null,
        var copySlot: Int? = null,
        // The project's own Claude account keys, as its YAML would hold them.
        var claudeAccount: String? = null,
        var claudeAccounts: List<String>? = null,
        // … and its Codex account.
        var codexAccount: String? = null,
        var services: List<Svc> = emptyList(),
        var profiles: List<Profile> = emptyList(),
        var activeProfile: String = "",
        var lastProfile: String = "",
        // Action mappings kept as raw wire dicts: the shape is recursive and largely
        // inert data, so structuring it would only add friction.
        var actions: List<Dict> = emptyList(),
        // Zones as the Mac sends them (ZoneInfo), sorted by position.
        var zones: List<Dict> = emptyList(),
        var status: List<Status> = emptyList(),
        // Finished agents already opened, kept until archived.
        var seen: List<Status> = emptyList(),
        // Terminals whose agent has something scheduled.
        var scheduled: List<String> = emptyList(),
        // A synced copy still on its way, as the wire says it.
        var unfinishedSync: Dict? = null
    ) {
        fun deepCopy() = copy(
            services = services.map { it.copy() },
            profiles = profiles.map { it.copy() }
        )
    }

    var projects = mutableListOf<Project>()
    val claude = ClaudeDemo()
    val codex = CodexDemo()

    data class TerminalRun(
        val run: String,
        val name: String,
        val startedAt: Long,
        // How it went, once it's over.
        var over: String? = null,
        val line: String = "",
        // Its exit code and when it ended.
        var end: Pair<Int, Long>? = null
    )

    data class BgRunLine(val at: Double, val text: String)

    data class BgRun(
        val runId: String,
        val project: String,
        val label: String,
        val startedAt: Long,
        val startedRef: Double,
        val duration: Double,
        val lines: List<BgRunLine>,
        var cancelledAt: Double? = null,
        // The action it runs, by name.
        val action: String = ""
    )

    // In-flight and recently finished background action runs (reaped after ~5 min,
    // mirroring the desktop registry's retention).
    val backgroundRuns = mutableListOf<BgRun>()

    // Actions waiting to run after something, as the Mac holds them (run_after.rs).
    val runAfterWaits = mutableListOf<Dict>()

    // What the phone asked to be told the end of, as the Mac lists it (DemoTellWhen).
    val tellWhenWaits = mutableListOf<Dict>()

    // The command at work in each plain terminal, or the last one there.
    val terminalRuns = mutableMapOf<String, TerminalRun>()
    var terminalRunSeq = 0

    // Limit reminders set from the Usage screen.
    val limitReminders = mutableListOf<Dict>()

    // The Mac's to-dos (todos.rs), with the rev each change bumps.
    val todos = DemoTodo.seed(clock)
    var todoRev = 0
    var todoSeq = 0

    // Prompts held for a tab until its agent is done (send_later.rs).
    val queued = mutableListOf<DemoQueuedPrompt>()
    var queuedRev = 0
    var queuedSeq = 0

    // Keep awake: the demo Mac starts kept awake while its agents work.
    var keepAwakeMode = "agents"
    var keepAwakeEndsAt: Long? = null

    /** A set time picked while it follows agents goes back to them. */
    var keepAwakeAgentsAfter = false

    /** Lock or Sleep: whether the demo Mac sleeps once its agents finish. */
    var powerArmed = false

    /** The disk: which item a cleanup is on, and whether one made room. */
    var diskStep: Int? = null
    var diskCleaned = false

    // The Mac mini this Mac connects to (DemoMachines).
    var macMiniTrouble: Dict =
        mapOf("text" to "Not responding", "tone" to "error", "step" to "wake")
    var macMiniSeen = false

    // lpm commands: the global list, and each project's own once it's asked for.
    var commandsGlobal = globalCommandsSeed()
    val commandsByProject = mutableMapOf<String, DemoCommandList>()
    val skillSources = skillSourcesSeed()
    var skillsCheckedAt: Long? = null

    // Poll counters ("project\nservice") so service logs grow between polls.
    val serviceLogTicks = mutableMapOf<String, Int>()
    val serviceLogWatches = mutableMapOf<String, Int>() // project + "\n" + pane -> watch token
    var serviceLogWatchSeq = 0

    // Sidebar

    data class Folder(
        val id: String,
        var name: String,
        val collapsed: Boolean,
        var members: List<String>
    )

    var sidebarOrder = mutableListOf<String>()
    var folders = mutableListOf<Folder>()
    var pins = mutableListOf<String>()

    // The desktop's persisted duplicate-modal toggle defaults.
    var duplicateExcludeUncommitted = false
    var duplicateReinstallDeps = false
    var duplicatePullLatest = true

    // Terminals

    data class Terminal(
        var id: String,
        var label: String,
        var project: String,
        var cols: Int = 80,
        var rows: Int = 24,
        val remote: Boolean = false,
        var pinned: Boolean = false,
        val emoji: String = "",
        val cli: String = "",
        // The project action that opened it, by name.
        var action: String = "",
        // Recent scrollback replayed on subscribe; the terminal engine appends to it.
        var buffer: String = "",
        // Set once a per-terminal live script (dev log / Claude session) has begun, so a
        // re-subscribe doesn't replay it from the start.
        var scriptStarted: Boolean = false,
        var scriptFinished: Boolean = false,
        var subscribed: Boolean = false,
        var pendingInput: String = "",
        // Input submitted while the Claude script or an ack is still streaming, replayed
        // at the next idle prompt instead of being dropped.
        var queuedInput: String = "",
        var queuedSubmit: Boolean = false,
        var logTickArmed: Boolean = false,
        var responding: Boolean = false,
        var ackCount: Int = 0,
        // Its turns stopped, as Esc stops one: what the sample run or a reply had still
        // to come from before a stop never lands.
        var stops: Int = 0,
        // Its shell ran `exit`: the tab stays, as on the Mac, until it is restarted.
        var exited: Boolean = false,
        // The Claude account a Claude tab runs as, and while it moves to another: that
        // account's name and the terminal it ran before.
        var claudeAccount: String = CLAUDE_MAIN_LOGIN,
        var switchingTo: String? = null,
        var switchedFrom: String? = null,
        // The tab's own identity, kept when it moves to a new terminal; its id until then.
        var tabKey: String? = null,
        // A Claude tab whose turn stopped at a usage limit, as the Mac lists it.
        var limitStop: Dict? = null,
        // The permission mode its Claude is in.
        var mode: String = "default",
        // The model and level its agent runs on; empty for the ones it starts with.
        var model: String = "",
        var effort: String = "",
        // Where its chat and a fork of it part, as forking it here set them (`ForkMark`).
        var forks: List<Dict> = emptyList(),
        // On a fork: its number among the forks of its conversation, and the tab that
        // conversation began in.
        var fork: Int? = null,
        var forkRoot: String? = null,
        // Waits for its agent, then closes.
        var closesWhenDone: Boolean = false,
        // Waits for its agent, then starts it again.
        var restartsWhenDone: Boolean = false
    )

    val terminals = mutableMapOf<String, MutableList<Terminal>>() // project -> terminals

    /** The tabs the demo Mac shares (DemoTabShare.kt). */
    val tabShares = mutableListOf<DemoTabShare>()
    var tabShareSeq = 0

    data class AgentAnswer(
        val text: String,
        val at: Long, // unix millis
        // The pictures and videos it names, as the Mac reads them.
        val media: List<Dict> = emptyList()
    )

    // Terminal id -> the answers its scripted agent has printed, oldest first, as
    // the markdown a real transcript would hold.
    val agentAnswers = mutableMapOf<String, MutableList<AgentAnswer>>()

    /** [todo] is the to-do the prompt is, if it is one. */
    data class ComposerDraft(val text: String, val rev: Int, val todo: String? = null) {
        val wire: Dict
            get() = buildMap {
                put("text", text)
                put("rev", rev)
                if (todo != null) put("todo", todo)
            }
    }

    // Mirrored composer drafts keyed by terminal id. `composerDraftRev` is globally
    // monotonic (like the Mac hub's) so a re-typed draft always outranks a prior one.
    val composerDrafts = mutableMapOf<String, ComposerDraft>()
    var composerDraftRev = 0
    val uploadNames = mutableMapOf<String, String>() // chunked uploadId -> file name

    // Git

    data class GitFile(
        val path: String,
        // added | deleted | renamed | modified | untracked
        val status: String,
        val staged: Boolean = false,
        val stamp: String,
        val diff: String = ""
    )

    data class GitBranch(val name: String, val committerDate: String, val remote: String = "")

    data class GitRepo(
        var isRepo: Boolean = true,
        // Its .git is broken, so Git fails on it.
        var unreadable: Boolean = false,
        var branch: String,
        var detached: Boolean = false,
        var hasUpstream: Boolean = true,
        var ahead: Int = 0,
        var behind: Int = 0,
        val defaultBranch: String = "main",
        val ghCli: Boolean = true,
        var files: List<GitFile> = emptyList(),
        var branches: List<GitBranch> = emptyList(),
        var watched: Boolean = false,
        // Per-branch ahead counts so a checkout restores the branch it left.
        var aheadByBranch: Map<String, Int> = emptyMap(),
        // The commits of its own each branch has pushed.
        var pushedByBranch: Map<String, Int> = emptyMap(),
        // The issue each branch was started from.
        var issueByBranch: Map<String, Int> = emptyMap(),
        // The last auto pull, as the raw wire dict, while it can be undone.
        var autoPulled: Dict? = null,
        // The copies Discard all kept, by the id its reply named for Undo.
        var discarded: Map<String, List<GitFile>> = emptyMap(),
        // A merge that stopped on conflicts.
        var merge: GitMerge? = null
    )

    data class GitConflict(
        val path: String,
        val conflicts: Int,
        val firstLine: Int,
        val resolved: Boolean = false
    )

    class GitMerge(
        val source: String,
        var files: List<GitConflict>,
        // What the AI at it is doing; null when none is.
        var run: String? = null
    )

    val git = mutableMapOf<String, GitRepo>() // project -> repo
    val copyMerged = mutableMapOf<String, Int>() // copy -> its commits its original took
    val setupOutput = mutableMapOf<String, String>() // copy -> what its setup printed
    val gitAutoRuns = mutableMapOf<String, GitAutoRun>() // project -> last Auto Commit / PR run
    var gitAutoNextId = 1
    val ciRerunAt = mutableMapOf<String, Long>() // project -> when its failed CI ran again, millis
    val ciMerged = mutableSetOf<String>() // projects whose pull request was merged from the phone
    val ciCreated = mutableMapOf<String, DemoCreatedPr>() // project -> its PR opened here

    // storefront's open review comments, as Reply and Resolve leave them.
    var reviewThreads = DemoReviewThread.seed

    // storefront's pull requests still waiting on your review (DemoPrReview.kt), who #42
    // asks to review it, and whether #42 already has main's new commits.
    val prWaiting = mutableListOf(418, 423, 421)
    var prReviewersAsked = listOf("samlee")
    var prBranchUpdated = false
    val ciMergeWatch = mutableMapOf<String, Dict>() // project -> its armed Merge When Checks Pass
    val ciFixLoops = mutableMapOf<String, DemoFixLoop>() // project -> its Keep fixing run
    var ciFixLoopNextId = 1

    // What the blog is missing before it can start, and the fixes at work.
    val startMissing = mutableListOf("packages:", "env:.env")
    val startFixing = mutableSetOf<String>()

    val fileEdits = mutableMapOf<String, String>() // "project\npath" -> what the editor saved

    // The tab each resumed agent session runs in, by "provider:sessionId".
    val sessionTabs = mutableMapOf("claude:7c1e4f2a-tax" to "demo-storefront-claude")
    var gitDiscardNextId = 1

    // Each agent turn that edited files, by lpm's checkpoint of it, and what an undo
    // took back, by the id its Undo names (DemoUndoTurn.kt).
    val turnFiles = mutableMapOf<String, TurnFiles>()
    val turnUndos = mutableMapOf<String, TurnUndone>()
    var turnUndoNextId = 1

    // What each tab's agent waits for a yes to (DemoApprovals.kt).
    val approvals = mutableMapOf<String, DemoApproval>()

    // MCP servers (DemoMcpServers.kt): the global ones, each project's own once one is
    // changed, and the servers Claude Code is switched off for in each project.
    var mcpGlobal: List<DemoMcpServer> = MCP_GLOBAL_SEED
    val mcpProjects = mutableMapOf<String, List<DemoMcpServer>>()
    val mcpClaudeOff = mutableMapOf<String, Set<String>>()

    // Terminals whose sample question was answered: they wait on no dialog since.
    var answeredDialogs: Set<String> = emptySet()

    // The form of questions Claude asks on a terminal, while it waits on it.
    var askForms: Map<String, DemoAskForm> = emptyMap()

    // Terminal id -> its conversation's entries, oldest first, and the terminals the
    // phone watches.
    val conversations = mutableMapOf<String, MutableList<Dict>>()
    val conversationWatches = mutableSetOf<String>()

    /** The messages pinned in each tab's conversation, in its order. */
    val conversationPins = mutableMapOf<String, List<Dict>>()

    /** The videos made of each tab's answers, and how many there have been. */
    val answerVideos = mutableMapOf<String, List<Dict>>()
    var answerVideosMade = 0

    /** The finished video each new one took the place of, back if that one is stopped. */
    val answerVideosBefore = mutableMapOf<String, Dict>()

    /** The videos each tab's agent was asked for. */
    val agentVideos = mutableMapOf<String, List<Dict>>()

    /** The subagents' own conversations watched, as "terminal/call". */
    val agentConversationWatches = mutableSetOf<String>()

    // Jobs (automations)

    data class JobRun(
        val at: Long,
        val result: String,
        val count: Int = 1,
        val copy: String = "",
        val output: String = "",
        val durationSecs: Int? = null,
        val costUsd: Double? = null,
        val question: String = "",
        val session: String = "",
        val resumed: String = "",
        val follows: Long? = null,
        // Questions the run put to the user, in the Mac's JobAsk shape.
        val asks: List<Dict> = emptyList(),
        val answerTo: String = "",
        // What started it, when it wasn't its schedule.
        val startedBy: String = "",
        val failedCheck: FailedCheck? = null
    )

    /** The check that failed after a run. */
    data class FailedCheck(val command: String, val exitCode: Int, val said: String)

    data class Job(
        val id: String,
        var project: String,
        // A global job's projects: null is every one, and none is standalone.
        var targets: List<String>? = emptyList(),
        var label: String,
        var emoji: String = "",
        var enabled: Boolean = true,
        var source: String = "project",
        var duplicate: Boolean = false,
        // action | cmd | prompt
        var runKind: String = "cmd",
        // the prompt, command, or action name
        var summary: String = "",
        // interval | calendar
        var scheduleMode: String = "calendar",
        var everySecs: Int = 0,
        var everyMaxSecs: Int = 0,
        var atMinutes: Int = 0,
        var untilMinutes: Int? = null,
        var times: Int = 1,
        var days: List<String> = emptyList(),
        var pickDays: Int = 0,
        var lastRunAt: Long? = null,
        var lastResult: String = "",
        var nextFireAt: Long? = null,
        var skips: Long? = null,
        var running: Boolean = false,
        var runningSince: Long? = null,
        // The entry the run is a reply to, with its message unless that's an answer.
        var liveFollows: Long? = null,
        var liveQuestion: String = "",
        var liveStartedBy: String = "",
        var agent: String = "",
        var model: String = "",
        var effort: String = "",
        var history: List<JobRun> = emptyList(),
        // Live output of an in-flight simulated run (null when idle).
        var liveStartedAt: Long? = null,
        var liveText: String = "",
        // The stored YAML-shaped body (label/emoji/schedule/run/…) the editor
        // round-trips through jobConfig/saveJob.
        var body: Dict = emptyMap(),
        // Bumped on every run start so a stopped run's stale timers no-op.
        var runSeq: Int = 0,
        // When this automation was last read: runs after it are the unread ones.
        var seenAt: Long = 0
    )

    var jobs = mutableListOf<Job>()

    /** Every automation paused, until then when it's known. */
    data class JobsPause(val until: Long? = null)

    var jobsPause: JobsPause? = null

    // Config

    // Raw YAML per "<project>\n<layer>" (layer ∈ project|repo|global). A missing key
    // reads back as an empty, available layer.
    val configText = mutableMapOf<String, String>()

    // Managed service fields the typed `Svc` can't hold (cwd, portConflict, env,
    // dependsOn), keyed "<project>\n<service>", so structured edits round-trip.
    val serviceExtras = mutableMapOf<String, Dict>(
        "storefront\napi" to mapOf(
            "env" to mapOf(
                "NODE_ENV" to "development",
                "STRIPE_SECRET_KEY" to "op://Dev/Stripe/secret key",
                "DATABASE_URL" to "keychain://storefront/DATABASE_URL"
            )
        )
    )

    // References to secrets that were read, or kept in the Keychain.
    val keptSecrets = mutableSetOf("keychain://storefront/DATABASE_URL")

    // History (message history screen)

    data class HistoryMessage(
        val id: String,
        var text: String,
        // unix millis
        var timestamp: Long,
        var favorite: Boolean = false,
        var folder: String? = null,
        var kind: String = "sent",
        var project: String,
        var at: Long,
        val seq: Int
    )

    var historyMessages = mutableListOf<HistoryMessage>()

    data class HistoryFolder(val id: String, var name: String)

    var historyFolders = mutableListOf<HistoryFolder>()

    // Session memory

    data class MemoryDoc(
        val name: String,
        var title: String,
        var content: String,
        // unix SECONDS; every Notes timestamp below is millis
        var updatedAt: Long
    )

    // Session logs keyed by the folder that owns them, which for a duplicate is its
    // original's. A missing key is the empty state (`exists: false`); an empty list is
    // a folder whose logs were all deleted.
    val memoryDocs = mutableMapOf<String, MutableList<MemoryDoc>>()

    // Notes

    data class NoteAttachmentRec(
        val hash: String,
        val name: String,
        val size: Int,
        val mimeType: String
    )

    data class NoteRec(
        val id: String,
        val chatId: String,
        // Paging order: `beforeId` resolves to a seq and older notes are the ones below
        // it. Ids stay opaque on the wire.
        val seq: Int,
        // unix millis
        val ts: Long,
        var text: String,
        var editedAt: Long? = null,
        val attachments: List<NoteAttachmentRec> = emptyList()
    )

    data class NoteChatRec(
        val id: String,
        var title: String,
        // unix millis
        var createdAt: Long,
        // unix millis
        var updatedAt: Long,
        var pinned: Boolean = false
    )

    val noteChats = mutableMapOf<String, MutableList<NoteChatRec>>() // project -> chats
    val noteMessages = mutableMapOf<String, MutableList<NoteRec>>() // project -> notes
    var noteBlobs = mutableMapOf<String, String>() // attachment hash -> base64 bytes
    var noteSeq = 0

    init {
        val now = clock.instant()
        val nowMs = now.toEpochMilli()
        val nowS = now.epochSecond
        seedProjects()
        seedSidebar()
        seedTerminals()
        seedGit(nowS)
        seedJobs(nowS)
        seedConfig()
        seedHistory(nowMs)
        seedSeenAgents(nowMs)
        seedModelStop(nowMs)
        seedAgentAtWork(nowMs)
    }

    fun project(named: String): Project? = projects.firstOrNull { it.name == named }

    fun projectIndex(name: String): Int? =
        projects.indexOfFirst { it.name == name }.takeIf { it >= 0 }

    /**
     * Whose history a project reads as "this project": a copy's original's,
     * shared with every other copy of it, or its own.
     */
    fun originalName(of: String): String = project(of)?.parentName?.ifEmpty { null } ?: of

    companion object {
        /**
         * The title the demo's Claude conversation would have; a tab that doesn't show
         * it offers "Use Conversation Title".
         */
        const val CONVERSATION_TITLE = "Two-step checkout"
    }
}
