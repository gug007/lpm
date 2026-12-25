package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.WriteOutcome
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.answerBox
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** The question the message box writes an answer for, and the agent asking it, by name. */
data class ComposerAsk(val target: AskAnswerTarget, val agent: String)

/** Why an answer written in the message box didn't go. */
sealed interface AskAnswerProblem {
    /** The question on screen is no longer the one the box was answering. */
    data object Changed : AskAnswerProblem

    /** It didn't reach the agent, for this reason. */
    data class Failed(val error: String) : AskAnswerProblem

    /** A message waits: Enter would pick the question's highlighted answer. */
    data object Unanswered : AskAnswerProblem
}

/**
 * What a message sent now from a terminal's message box does while its agent waits on a
 * question and no answer is being written there (PROTOCOL.md, Answering in words; iOS
 * AskReply). Pasted into the question it would only pick the highlighted answer.
 */
internal sealed interface AskReply {
    /** It goes out as a prompt: no question is known, or the Mac writes no answers. */
    data object Prompt : AskReply

    /** It is the answer of the question's text box. */
    data class Answer(val target: AskAnswerTarget) : AskReply

    /** It stays in the message box until the question is answered. */
    data object Wait : AskReply
}

/**
 * A terminal's message box writing the answer to a question's text box (see
 * [AskAnswerStore]; the desktop's useComposerAskAnswer): it starts from what the box
 * already holds, ends when the question leaves the screen or the agent moves on, and
 * [send] writes the message into the question in place of sending it as a prompt. A
 * message sent while the question waits with no answer begun is its box's answer too, or
 * waits ([reply]). A picture goes as its file's path, as it does in a prompt.
 */
@OptIn(ExperimentalCoroutinesApi::class)
internal class ComposerAskAnswer(
    private val termId: String,
    private val project: String,
    session: MacSession?,
    private val store: ComposerStore?,
    scope: CoroutineScope,
    private val prefill: (String) -> Unit,
    private val warn: (Int) -> Unit,
    /** The answer went in: it leaves the message box. */
    private val settle: (SentDraft) -> Unit,
    /** The answer went in: it's remembered as a sent prompt is. */
    private val onSent: (text: String, draft: String?) -> Unit
) {
    private val answers = session?.store<AskAnswerStore>()
    private val dialogs = session?.store<AgentDialogStore>()
    private val projects = session?.store<ProjectsStore>()

    private val shown = MutableStateFlow<ComposerAsk?>(null)
    val state: StateFlow<ComposerAsk?> = shown.asStateFlow()

    private val failure = MutableStateFlow<AskAnswerProblem?>(null)
    val problem: StateFlow<AskAnswerProblem?> = failure.asStateFlow()

    private var started: AskAnswerTarget? = null

    init {
        if (answers != null && dialogs != null && projects != null) {
            scope.launch {
                answers.targets.map { it[termId] }.distinctUntilChanged()
                    .flatMapLatest { target ->
                        if (target == null) {
                            flowOf(null)
                        } else {
                            combine(dialogs.state, projects.state) { d, p ->
                                target to asked(target, d, p)
                            }
                        }
                    }
                    .collect { pair -> show(pair?.first, pair?.second) }
            }
        }
    }

    val active: Boolean get() = shown.value != null

    /** The agent's name while it still asks [target]'s question on screen; null once it doesn't. */
    private fun asked(
        target: AskAnswerTarget,
        dialogs: AgentDialogState,
        projects: ProjectsState
    ): String? {
        val read = dialogs.reads[termId]
        if (read?.key != target.read.key || read.dialog?.id != target.dialog.id) return null
        return asking(read, projects)
    }

    /** The agent's name while it waits on [read]'s report; null once it doesn't. */
    private fun asking(read: AgentDialogRead, projects: ProjectsState): String? {
        val agent = projects.project(project)?.let {
            agentRow(it, termId, System.currentTimeMillis())
        }
        if (agent?.state != AgentState.NeedsYou || agent.id != read.key) return null
        return providerMeta(agent.provider).short
    }

    private fun show(target: AskAnswerTarget?, agent: String?) {
        if (target != null && agent == null) {
            answers?.clear(termId)
            return
        }
        shown.value = if (target != null && agent != null) ComposerAsk(target, agent) else null
        if (target == null) {
            started = null
        } else if (target != started) {
            started = target
            val held = target.option.text.orEmpty()
            val empty = store?.current?.tabs?.all { it.text.isBlank() && it.attachments.isEmpty() }
            if (held.isNotEmpty() && empty == true) prefill(held)
        }
    }

    /** The message box came on screen, or left it. */
    fun composerShown(on: Boolean) {
        answers?.composerShown(termId, on)
    }

    /**
     * Writes the [tab]'s message, as [state] composes it, in the question's box, with a yes
     * when [approve]; true once it's on its way. The message leaves the box once the Mac
     * took it, and stays when it didn't, with why: a refusal means the question changed, and
     * puts the answer away. Nothing happens while another answer is on its way.
     */
    fun send(state: SendState, tab: ComposerTab, approve: Boolean): Boolean {
        val target = shown.value?.target ?: return false
        return write(target, state, tab, approve)
    }

    /**
     * What a message sent now does, with no answer begun: while the agent's question waits,
     * as the Mac read it for the report standing now or before the agent starts, it answers
     * the question's text box ([answerBox]), or with none it waits.
     */
    fun reply(): AskReply {
        val dialogs = dialogs ?: return AskReply.Prompt
        val now = projects?.state?.value
        val read = dialogs.state.value.reads[termId]?.takeIf {
            dialogs.inputAvailable && now != null && asking(it, now) != null && now.standing(it)
        }
        if (read != null) return answering(read, writes = true)
        val start = dialogs.asksBeforeStart(termId) ?: return AskReply.Prompt
        return answering(start, dialogs.inputAvailable)
    }

    /** The key bar offers no replies while the agent asks before it starts. */
    val asksBeforeStart: Flow<Boolean> = dialogs?.let { d ->
        d.state.map { d.asksBeforeStart(termId) != null }.distinctUntilChanged()
    } ?: flowOf(false)

    private fun answering(read: AgentDialogRead, writes: Boolean): AskReply {
        val dialog = read.dialog?.takeUnless { it.aside } ?: return AskReply.Prompt
        val box = dialog.answerBox()?.takeIf { writes } ?: return AskReply.Wait
        return AskReply.Answer(AskAnswerTarget(read, dialog, box))
    }

    /**
     * Sends a message into [target]'s box as one picked in the card would be, the box marked
     * as the one answered. True once it's on its way.
     */
    fun sendToQuestion(target: AskAnswerTarget, state: SendState, tab: ComposerTab): Boolean {
        answers?.answerInComposer(target.read, target.option)
        return write(target, state, tab, approve = false)
    }

    /** Keeps a message from a waiting question, saying to answer it first. Always false. */
    fun hold(): Boolean {
        failure.value = AskAnswerProblem.Unanswered
        return false
    }

    /** Whether [read] names the report the terminal waits on now, not an earlier wait's. */
    private fun ProjectsState.standing(read: AgentDialogRead): Boolean =
        project(project)?.statusEntries.orEmpty().any {
            it.key == read.key && it.timestamp == read.ts
        }

    private fun write(
        target: AskAnswerTarget,
        state: SendState,
        tab: ComposerTab,
        approve: Boolean
    ): Boolean {
        val body = when (state) {
            is SendState.Ready -> state.body

            is SendState.DroppedFailures -> {
                warn(R.string.composer_dropped_failures)
                state.body
            }

            SendState.Pending -> {
                warn(R.string.composer_still_uploading)
                return false
            }

            SendState.Empty -> return false
        }
        val dialogs = dialogs ?: return false
        val now = dialogs.state.value
        if (termId in now.picking || termId in now.acting) return false
        val read = now.reads[termId]?.takeIf {
            it.key == target.read.key && it.dialog?.id == target.dialog.id
        }
        failure.value = null
        val sent = SentDraft(tab)
        val went = read != null &&
            dialogs.write(target.option, body, approve, read) { outcome ->
                when (outcome) {
                    WriteOutcome.Taken -> {
                        answers?.clear(termId)
                        settle(sent)
                        onSent(body, tab.draft)
                    }

                    is WriteOutcome.Refused -> changed()

                    is WriteOutcome.Unreached ->
                        failure.value = AskAnswerProblem.Failed(outcome.error)
                }
            }
        if (!went) changed()
        return went
    }

    private fun changed() {
        answers?.clear(termId)
        failure.value = AskAnswerProblem.Changed
    }

    /** Puts the answer away; what's written stays. */
    fun cancel() {
        answers?.clear(termId)
    }

    fun dismissProblem() {
        failure.value = null
    }
}
