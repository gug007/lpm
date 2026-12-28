package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.data.agents.WriteOutcome
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.amendBox
import cx.lpm.mobile.core.model.answerBox
import cx.lpm.mobile.core.model.clears
import cx.lpm.mobile.core.model.currentTab
import cx.lpm.mobile.core.model.isAnswerTooLong
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * A terminal's message box writing the answer to a question's text box (see
 * [AskAnswerStore]; the desktop's useComposerAskAnswer): it starts from what the box
 * already holds, ends when the question leaves the screen or the agent moves on, and
 * [send] writes the message into the question in place of sending it as a prompt. Another
 * question of the same form can be looked at meanwhile: the answer goes to its own. A
 * message sent while the question waits with no answer begun is its box's answer too, or
 * waits ([reply]). A picture goes as its file's path, as it does in a prompt.
 */
@OptIn(ExperimentalCoroutinesApi::class)
internal class ComposerAskAnswer(
    private val termId: String,
    private val project: String,
    session: MacSession?,
    private val store: ComposerStore?,
    private val scope: CoroutineScope,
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

    private val offered = MutableStateFlow<AskChoice?>(null)

    /** A message sent waits for the reader to say which answer it goes with. */
    val choice: StateFlow<AskChoice?> = offered.asStateFlow()

    private var started: AskAnswerTarget? = null

    private var goingBack: Job? = null

    init {
        if (dialogs != null && projects != null) {
            scope.launch {
                offered.flatMapLatest { choice ->
                    if (choice == null) {
                        flowOf(true)
                    } else {
                        combine(dialogs.state, projects.state) { d, p ->
                            asked(d, p) { choice.asks(it) } != null
                        }
                    }
                }.collect { asks -> if (!asks) offered.value = null }
            }
        }
        if (answers != null && dialogs != null && projects != null) {
            scope.launch {
                answers.targets.map { it[termId] }.distinctUntilChanged()
                    .flatMapLatest { target ->
                        if (target == null) {
                            flowOf(null)
                        } else {
                            combine(dialogs.state, projects.state) { d, p ->
                                target to asked(d, p) {
                                    target.answers(it) || target.sharesForm(it)
                                }
                            }
                        }
                    }
                    .collect { pair -> show(pair?.first, pair?.second) }
            }
            scope.launch {
                answers.handedBack.filter { it.terminal == termId }.collect {
                    if (isEmpty()) prefill(it.text)
                }
            }
        }
    }

    val active: Boolean get() = shown.value != null

    /** The agent's name while what it asks on screen is [ours]; null once it isn't. */
    private fun asked(
        dialogs: AgentDialogState,
        projects: ProjectsState,
        ours: (AgentDialogRead) -> Boolean
    ): String? = dialogs.reads[termId]?.takeIf(ours)?.let { asking(it, projects) }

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
            offered.value = null
            val held = target.option.text.orEmpty()
            if (held.isNotEmpty() && isEmpty()) prefill(held)
        }
    }

    private fun isEmpty(): Boolean =
        store?.current?.tabs?.all { it.text.isBlank() && it.attachments.isEmpty() } == true

    /** The message box came on screen, or left it. */
    fun composerShown(on: Boolean, words: () -> BoxedWords) {
        answers?.composerShown(termId, on, words)
    }

    /**
     * Writes the [tab]'s message, as [state] composes it, in the question's box, with a yes
     * when [approve]; true once it's on its way. The message leaves the box once the Mac
     * took it, and stays when it didn't, with why. A question that changed or has gone
     * puts the answer away too. Nothing happens while another answer is on its way.
     */
    fun send(state: SendState, tab: ComposerTab, approve: Boolean): Boolean {
        val target = shown.value?.target ?: return false
        return write(target, state, tab, approve)
    }

    /**
     * What a message sent now does, with no answer begun: while the agent's question waits,
     * as the Mac read it for the report standing now or before the agent starts, it answers
     * the question's text box ([answerBox]), or with none goes with its yes or its no where
     * they take one, or else waits.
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
        if (!writes) return AskReply.Wait
        dialog.answerBox()?.let { return AskReply.Answer(AskAnswerTarget(read, dialog, it)) }
        val agent = projects?.state?.value?.let { asking(read, it) }
        if (agent == null || dialogs?.amendAvailable != true) return AskReply.Wait
        val choice = AskChoice(read, dialog, agent)
        return if (choice.answers.isEmpty()) AskReply.Wait else AskReply.Choose(choice)
    }

    /** Asks which answer a message goes with, and keeps it meanwhile. Always false. */
    fun offer(choice: AskChoice): Boolean {
        failure.value = null
        offered.value = choice
        return false
    }

    /** Sends the message with [answer], as its note; true once it's on its way. */
    fun sendWith(answer: AgentDialogOption, state: SendState, tab: ComposerTab): Boolean {
        val choice = offered.value ?: return false
        offered.value = null
        val box = answer.amendBox(choice.agent)
        return sendToQuestion(AskAnswerTarget(choice.read, choice.dialog, box), state, tab)
    }

    /** The message stays, with no answer to go with. */
    fun cancelChoice() {
        offered.value = null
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
        val body = words(target, state) ?: return false
        val dialogs = dialogs ?: return false
        val now = dialogs.state.value
        if (termId in now.picking || termId in now.acting || goingBack?.isActive == true) {
            return false
        }
        failure.value = null
        val written = Written(target, body, SentDraft(tab), tab.draft, approve)
        val read = now.reads[termId]
        if (read != null && target.answers(read)) return write(written, read)
        if (read == null || !dialogs.formAvailable || !target.sharesForm(read)) {
            changed()
            return false
        }
        goingBack = scope.launch { goBack(written, read) }
        return true
    }

    /** What a message says as an answer; null when it can't go, which the message box says. */
    private fun words(target: AskAnswerTarget, state: SendState): String? {
        val text = when (state) {
            is SendState.Ready -> state.body

            is SendState.DroppedFailures -> {
                warn(R.string.composer_dropped_failures)
                state.body
            }

            SendState.Pending -> {
                warn(R.string.composer_still_uploading)
                return null
            }

            SendState.Empty -> if (target.option.clears) "" else return null
        }
        if (isAnswerTooLong(text)) {
            failure.value = AskAnswerProblem.TooLong
            return null
        }
        return text
    }

    /** The own choice in [tab], as the card sends the question it's written for. */
    fun boxed(state: SendState, tab: ComposerTab): BoxedWords {
        val target = shown.value?.target ?: return BoxedWords.None
        if (state == SendState.Empty && !target.option.clears) return BoxedWords.None
        val body = words(target, state) ?: return BoxedWords.Held
        failure.value = null
        val written = Written(target, body, SentDraft(tab), tab.draft, approve = false)
        return BoxedWords.Words(
            AskWords(target.option, body) { landed(written, target.read, it) }
        )
    }

    private class Written(
        val target: AskAnswerTarget,
        val body: String,
        val sent: SentDraft,
        val draft: String?,
        val approve: Boolean
    )

    /** Puts what was [written] in its question's box, on screen in [read]. */
    private fun write(written: Written, read: AgentDialogRead): Boolean {
        val went = dialogs?.write(
            written.target.option,
            written.body,
            written.approve,
            read
        ) { landed(written, read, it) } == true
        if (!went) changed()
        return went
    }

    private fun landed(written: Written, read: AgentDialogRead, outcome: WriteOutcome) {
        when (outcome) {
            WriteOutcome.Taken -> {
                answers?.answered(read, written.target.option, written.body)
                answers?.clear(termId)
                settle(written.sent)
                if (written.body.isNotEmpty()) onSent(written.body, written.draft)
            }

            is WriteOutcome.Refused -> if (outcome.gone) {
                changed()
            } else {
                failure.value = AskAnswerProblem.Failed(outcome.error)
            }

            is WriteOutcome.Unreached -> failure.value = AskAnswerProblem.Failed(outcome.error)
        }
    }

    /** Another question of the form is on screen in [read]: back to its own, to answer that. */
    private suspend fun goBack(written: Written, read: AgentDialogRead) {
        val dialogs = dialogs ?: return
        val target = written.target
        dialogs.act(AgentFormAction.Tab(target.dialog.currentTab), read)
        val now = withTimeoutOrNull(BACK_MS) {
            dialogs.state.first {
                val shown = it.reads[termId]
                val settled = shown == null || target.answers(shown) || !target.sharesForm(shown)
                termId !in it.acting && (settled || it.errors[termId] != null)
            }
        }
        // Put away meanwhile, it isn't sent after all.
        if (answers?.targets?.value?.get(termId) != target) return
        val back = now?.reads?.get(termId)?.takeIf(target::answers)
        val error = now?.errors?.get(termId)
        when {
            back != null -> write(written, back)
            error != null -> failure.value = AskAnswerProblem.Failed(error)
            else -> changed()
        }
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

    private companion object {
        // The Mac has ten seconds to say it went back, and a moment to read the screen again.
        const val BACK_MS = 12_000L
    }
}
