package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.core.data.automations.automationKey
import cx.lpm.mobile.core.model.AutomationAsk
import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationLiveRun
import cx.lpm.mobile.core.model.AutomationRunHere
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.core.model.runningRunAsks
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationReplyScene
import cx.lpm.mobile.feature.automations.format.AutomationReplyWatch
import cx.lpm.mobile.feature.automations.format.AutomationThread
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.format.automationAgentAddressed
import cx.lpm.mobile.feature.automations.format.automationCheckExit
import cx.lpm.mobile.feature.automations.format.automationCheckPrompt
import cx.lpm.mobile.feature.automations.format.automationCurrencyText
import cx.lpm.mobile.feature.automations.format.automationDurationText
import cx.lpm.mobile.feature.automations.format.automationEntryLabel
import cx.lpm.mobile.feature.automations.format.automationEntryTone
import cx.lpm.mobile.feature.automations.format.automationFixPrompt
import cx.lpm.mobile.feature.automations.format.automationIsCommandOutput
import cx.lpm.mobile.feature.automations.format.automationMatching
import cx.lpm.mobile.feature.automations.format.automationOffersFix
import cx.lpm.mobile.feature.automations.format.automationOffersRunAgain
import cx.lpm.mobile.feature.automations.format.automationResultTone
import cx.lpm.mobile.feature.automations.format.automationRunAgainBlocked
import cx.lpm.mobile.feature.automations.format.automationRunPlaceText
import cx.lpm.mobile.feature.automations.format.automationRunStartText
import cx.lpm.mobile.feature.automations.format.automationStoppingNote
import cx.lpm.mobile.feature.automations.format.automationThreadAnswered
import cx.lpm.mobile.feature.automations.format.automationThreads
import cx.lpm.mobile.feature.automations.ui.automationAskWhen

/** One turn of the conversation: what it was asked, how it went, what it said. */
@Immutable
data class MessageUi(
    val at: Long,
    val question: String,
    val output: String,
    /** What a command printed, in place of an agent's words. */
    val command: Boolean = false,
    /** A reply that simply finished keeps its status line under the answer, quietly. */
    val quiet: Boolean,
    val label: String,
    val tone: AutomationTone,
    /** What started the run: "Run by hand", "Started by itself". */
    val startedBy: String? = null,
    /** The computer that made this run when it wasn't this Mac. */
    val ranOn: String? = null,
    val duration: String?,
    val cost: String?,
    val condensed: Boolean,
    val clock: String,
    /** What the run asked the user, with how each ended. */
    val asks: List<AutomationAsk> = emptyList(),
    /** Why the run's own check of its work failed. */
    val check: CheckFailureUi? = null
)

@Immutable
data class AutomationConversationUiState(
    val job: AutomationJob? = null,
    val messages: List<MessageUi> = emptyList(),
    /**
     * A reply sent and not in the history yet. Empty when it carries an answer, which its
     * question already shows.
     */
    val pendingMessage: String? = null,
    /** The run going now, as this conversation's project sees it. */
    val here: AutomationRunHere = AutomationRunHere(),
    /** Opened on the run still going, which hasn't landed in a run of its own yet. */
    val liveRunGoes: Boolean = false,
    /** When the live run started and what started it. */
    val liveStarted: String? = null,
    /** What the live run is doing or where it is, or what stopping it comes to. */
    val liveNote: String? = null,
    /** The run going now is another one: this page takes no reply until it ends. */
    val otherRun: AutomationLiveRun? = null,
    /** The conversation [otherRun] is a reply in; null for a run of its own. */
    val otherRoot: Long? = null,
    /** The run going now is this conversation's, and the Mac says so. */
    val canStop: Boolean = false,
    /** What an agent is told to fix the failed command with; null when it can't take it on. */
    val fixPrompt: String? = null,
    /** What the ended run offers; null while its automation or conversation is under way. */
    val runActions: RunActionsUi? = null,
    /** The run asked for from here goes: its page is next. */
    val startedAgain: Boolean = false,
    val error: String? = null,
    /** The run's output so far. */
    val live: String = "",
    /** Replies wait while one is out or the automation runs. */
    val sending: Boolean = false,
    val followupError: String? = null,
    /** An answer is out and not acknowledged yet. */
    val answering: Boolean = false,
    val askError: String? = null,
    /** Per question, measured now: what happens if nobody answers in time, or when it settled. */
    val askWhen: Map<String, String> = emptyMap(),
    /** The questions the run going now asked, shown after what it has said. */
    val runAsks: List<AutomationAsk> = emptyList()
) {
    /** The run going now may be this conversation's, so its output is worth asking for. */
    val running: Boolean get() = here.running && otherRun == null

    /** Only an agent's run can be answered. */
    val showsComposer: Boolean get() = job?.runKind == "prompt"

    /** A question in the conversation still waits for an answer. */
    val waiting: Boolean get() = messages.any { m -> m.asks.any { it.isOpen } }
}

/** Where a run still going is opened: it has no entry of its own until it ends. */
const val AUTOMATION_LIVE_RUN = -1L

/** The run opened on [AUTOMATION_LIVE_RUN] is still the one going. */
private fun AutomationRunHere.stillLive(liveSince: Long): Boolean =
    running && (run == null || (since ?: 0) == liveSince)

/**
 * The conversation opened, by its root's `at`. Opened on [AUTOMATION_LIVE_RUN], it's
 * the run that started at [liveSince] once it has landed: the newest one since.
 */
internal fun AutomationsState.thread(
    project: String,
    jobId: String,
    rootAt: Long,
    liveSince: Long
): AutomationThread? {
    val threads = automationThreads(history[automationKey(project, jobId)].orEmpty())
    if (rootAt != AUTOMATION_LIVE_RUN) return threads.firstOrNull { it.root.at == rootAt }
    val here = automationMatching(jobs, project, jobId)?.runHere(project)
    if (here?.stillLive(liveSince) == true) return null
    return threads.filter { it.tail.at >= liveSince }.maxByOrNull { it.tail.at }
}

/** What the conversation can see of its reply right now. */
internal fun AutomationsState.replyScene(
    project: String,
    jobId: String,
    thread: AutomationThread?
): AutomationReplyScene = AutomationReplyScene.of(
    thread = thread,
    here = automationMatching(jobs, project, jobId)?.runHere(project) ?: AutomationRunHere(),
    historyReads = historyReads[automationKey(project, jobId)] ?: 0
)

internal fun AutomationsState.conversationState(
    project: String,
    jobId: String,
    rootAt: Long,
    watch: AutomationReplyWatch,
    clock: AutomationClock,
    liveSince: Long,
    asked: AutomationRunAsked = AutomationRunAsked(),
    projectLabel: (String) -> String = { it },
    /** The Mac starts agents in this project. */
    canFix: Boolean = false
): AutomationConversationUiState {
    val key = automationKey(project, jobId)
    val job = automationMatching(jobs, project, jobId)
    val thread = thread(project, jobId, rootAt, liveSince)
    val entries = thread?.entries.orEmpty()
    val here = job?.runHere(project) ?: AutomationRunHere()
    val liveRunGoes = rootAt == AUTOMATION_LIVE_RUN && here.stillLive(liveSince)
    val scene = replyScene(project, jobId, thread)
    val pendingMessage = watch.reply(scene)?.text
    // An older Mac doesn't say that the run going now is another one's.
    val otherRun =
        here.run.takeIf { thread != null && scene.live == null && pendingMessage == null }
    val runAsks = if (liveRunGoes || pendingMessage != null) {
        job?.runningRunAsks(project).orEmpty()
    } else {
        emptyList()
    }
    val askWhen = (entries.flatMap { it.asks } + runAsks).associate {
        it.id to automationAskWhen(it, clock.now.epochSecond, clock::clock)
    }
    val ended = thread.takeIf {
        pendingMessage == null && scene.live == null && !here.running
    }
    return AutomationConversationUiState(
        job = job,
        messages = entries.map {
            // A failed check goes back to the agent while it's the last word: once
            // something followed it, what it said may no longer be so.
            val answerable = job?.runKind == "prompt" && pendingMessage == null &&
                it.at == thread?.tail?.at
            it.message(isRoot = it.at == thread?.root?.at, job?.runKind.orEmpty(), clock)
                .copy(check = it.failedCheck(job?.agent.orEmpty(), answerable))
        },
        pendingMessage = pendingMessage,
        here = here,
        liveRunGoes = liveRunGoes,
        liveStarted = automationRunStartText(here, clock).takeIf { liveRunGoes },
        liveNote = if (here.stopping) {
            automationStoppingNote(here, job?.runKind.orEmpty())
        } else {
            automationRunPlaceText(here).takeIf { liveRunGoes }
        },
        otherRun = otherRun,
        otherRoot = otherRun?.let {
            automationThreadAnswered(it, automationThreads(history[key].orEmpty()))?.root?.at
        },
        canStop = here.run != null && (liveRunGoes || scene.live != null),
        fixPrompt = if (job == null || ended == null || !canFix) {
            null
        } else {
            automationFixPrompt(job, ended.root).takeIf {
                automationOffersFix(job, automationThreads(history[key].orEmpty()), ended)
            }
        },
        runActions = if (job == null || ended == null) {
            null
        } else {
            val again = automationOffersRunAgain(automationThreads(history[key].orEmpty()), ended)
            val terminalIn = ended.tail.terminalIn
            RunActionsUi(
                runAgain = again,
                blocked = if (again) automationRunAgainBlocked(job, project) else null,
                terminal = terminalIn.isNotEmpty(),
                continuedIn = projectLabel(terminalIn).takeIf { asked.continued },
                pending = key in pending
            ).takeIf { it.runAgain || it.terminal }
        },
        startedAgain = asked.started,
        error = error,
        live = liveOutput[key]?.text.orEmpty(),
        sending = pendingMessage != null || here.running || key in pending,
        followupError = followupError[key],
        answering = key in pending,
        askError = askError[key],
        askWhen = askWhen,
        runAsks = runAsks
    )
}

private fun AutomationHistoryEntry.failedCheck(agent: String, answerable: Boolean) =
    if (!checkFailed) {
        null
    } else {
        CheckFailureUi(
            command = verifyCommand.trim(),
            exit = automationCheckExit(this),
            said = verifyOutput.trim(),
            agent = automationAgentAddressed(agent),
            prompt = if (answerable) automationCheckPrompt(this) else null
        )
    }

private fun AutomationHistoryEntry.message(
    isRoot: Boolean,
    runKind: String,
    clock: AutomationClock
) = MessageUi(
    at = at,
    // An answer to a question shows on the question itself.
    question = if (answerTo.isEmpty()) question else "",
    output = output,
    command = automationIsCommandOutput(this, runKind),
    quiet = !isRoot && result == "completed" && !checkFailed,
    label = automationEntryLabel(this),
    tone = automationEntryTone(this),
    startedBy = startedBy.ifEmpty { null },
    ranOn = ranOn.ifEmpty { null }?.let { "on $it" },
    duration = durationSecs?.let(::automationDurationText),
    cost = costUsd?.let(::automationCurrencyText),
    condensed = compacted,
    clock = clock.clock(at),
    asks = asks
)
