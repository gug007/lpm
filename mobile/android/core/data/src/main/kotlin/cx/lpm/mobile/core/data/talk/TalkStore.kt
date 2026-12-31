package cx.lpm.mobile.core.data.talk

import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.talkPlan
import cx.lpm.mobile.core.data.client.talkRun
import cx.lpm.mobile.core.data.client.watchTalkPlan
import cx.lpm.mobile.core.data.dictation.plusDictated
import cx.lpm.mobile.core.data.push.WaitingHeadsUp
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.TalkFocus
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.model.TalkWhenChoice
import cx.lpm.mobile.core.model.addingStep
import cx.lpm.mobile.core.model.dropping
import cx.lpm.mobile.core.model.editing
import cx.lpm.mobile.core.model.editingStep
import cx.lpm.mobile.core.model.movingStep
import cx.lpm.mobile.core.model.next
import cx.lpm.mobile.core.model.pickWhen
import cx.lpm.mobile.core.model.talkChangeSummary
import cx.lpm.mobile.core.model.togglingService
import cx.lpm.mobile.core.model.trimmed
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.core.model.withAgent
import cx.lpm.mobile.core.model.withModel
import cx.lpm.mobile.core.protocol.TalkPlanReply
import cx.lpm.mobile.core.protocol.TalkRunReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The Talk button's one request (iOS `TalkStore`): a sentence said or typed, the plan
 * the Mac makes of it (or its answer to a question), changes said to that plan, and
 * the run once it's approved. Nothing reaches `talkRun` that wasn't on screen when
 * Approve was tapped.
 */
class TalkStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(TalkState())
    val state: StateFlow<TalkState> = mutable.asStateFlow()

    private val plans = MacRequests<TalkPlanReply>(PLAN_TIMEOUT_MS)
    private val runs = MacRequests<TalkRunReply>(RUN_TIMEOUT_MS)

    // lpm Link on the watch asks apart from the sheet: closing the sheet leaves these be.
    private val watchPlans = MacRequests<TalkPlanReply>(PLAN_TIMEOUT_MS)
    private val watchRuns = MacRequests<TalkRunReply>(RUN_TIMEOUT_MS)

    // Bumped whenever the request on screen is left, so a late reply is dropped.
    private var turn = 0

    private var projectOnScreen: String? = null

    private val agentOptions get() = session.store<AgentLaunchStore>().state.value.options.orEmpty()

    override fun wire(client: LpmClient) {
        client.onTalkPlan = {
            if (client === session.client) {
                plans.deliver(it.reqId, it)
                watchPlans.deliver(it.reqId, it)
            }
        }
        client.onTalkRun = {
            if (client === session.client) {
                runs.deliver(it.reqId, it)
                watchRuns.deliver(it.reqId, it)
            }
        }
    }

    override fun reset() {
        turn += 1
        failRequests()
        failWatchRequests()
        mutable.value = TalkState()
    }

    override fun onReady(client: LpmClient) {
        val features = client.hostFeatures
        mutable.update {
            it.copy(
                available = features.contains(LpmClient.TALK_FEATURE),
                changeable = features.contains(LpmClient.TALK_CHANGE_FEATURE)
            )
        }
    }

    override fun onConnectionReset() {
        failRequests()
        failWatchRequests()
    }

    private fun failRequests() {
        plans.failAll()
        runs.failAll()
    }

    private fun failWatchRequests() {
        watchPlans.failAll()
        watchRuns.failAll()
    }

    /** lpm Link on the watch: the live Mac's plan for `sentence`; null when none came. */
    suspend fun watchPlan(sentence: String): TalkPlanReply? =
        watchPlans.request { session.client?.watchTalkPlan(it, sentence) }

    /** lpm Link on the watch: runs an approved plan; null once the Mac started it, else why not. */
    suspend fun watchRun(plan: TalkPlan): String? =
        when (val answer = watchRuns.ask { session.client?.talkRun(it, plan) }) {
            is MacAnswer.Reply -> answer.value.error
            is MacAnswer.None -> answer.why.message
        }

    fun begin() {
        mutable.update { it.fresh().copy(open = true) }
        session.store<AgentLaunchStore>().loadOptions()
    }

    fun close() {
        if (!state.value.open) return
        leave()
        mutable.update { it.copy(open = false, running = false) }
    }

    /** Cancel: a change on its way or being said goes back to the plan as it was, else the sheet goes. */
    fun cancel() {
        val phase = state.value.phase
        if (state.value.base != null && phase != TalkPhase.Plan &&
            phase != TalkPhase.Answer
        ) {
            backToPlan()
        } else {
            close()
        }
    }

    private fun leave() {
        turn += 1
        failRequests()
    }

    /** A project's screen came up on the live Mac, for "here" and "this project". */
    fun showProject(name: String) {
        projectOnScreen = name
    }

    fun hideProject(name: String) {
        if (projectOnScreen == name) projectOnScreen = null
    }

    /** What the phone shows: the agent's tab in front, else the project's screen. */
    val focus: TalkFocus
        get() {
            val id = session.store<WaitingHeadsUp>().terminalOnScreen
            val terminal = id?.let { shown ->
                session.store<TerminalsStore>().state.value.terminals.values.asSequence().flatten()
                    .firstOrNull { it.id == shown }
            }
            if (terminal != null) {
                return TalkFocus(
                    terminal.project,
                    if (terminal.cli.isEmpty()) "" else terminal.tabKey
                )
            }
            return TalkFocus(projectOnScreen.orEmpty())
        }

    /** Back to the field: the sentence again, or from a change that failed, the change. */
    fun editSentence() {
        mutable.update { it.copy(phase = TalkPhase.Ask) }
    }

    /** The same with the field empty, for a new take. */
    fun sayAgain() {
        mutable.update { it.copy(phase = TalkPhase.Ask, text = "") }
    }

    /** "Ask something else": the field again, empty. */
    fun askAgain() {
        leave()
        mutable.update { it.fresh() }
    }

    /** Change: the plan stays as it is while a change to it is said, then made. */
    fun startChange() {
        val s = state.value
        val plan = s.plan ?: return
        if (!s.changeable || s.phase != TalkPhase.Plan || s.running) return
        mutable.update {
            it.copy(
                phase = TalkPhase.Ask,
                text = "",
                runError = null,
                base = TalkBase(s.text, plan, s.candidates, s.tabs)
            )
        }
    }

    private fun backToPlan() {
        val base = state.value.base ?: return
        leave()
        mutable.update {
            it.copy(
                phase = TalkPhase.Plan,
                text = base.text,
                plan = base.plan,
                candidates = base.candidates,
                tabs = base.tabs,
                base = null
            )
        }
    }

    fun setText(text: String) {
        mutable.update { it.copy(text = text) }
    }

    fun setProject(name: String, part: Int? = null) = editPlan(part) { it.copy(project = name) }

    fun setAgent(id: String, part: Int? = null) = editPlan(part) { it.withAgent(id, agentOptions) }

    fun setModel(value: String, part: Int? = null) = editPlan(part) {
        it.withModel(value, agentOptions)
    }

    fun setEffort(value: String, part: Int? = null) = editPlan(part) { it.copy(effort = value) }

    fun setLabel(label: String, part: Int? = null) = editPlan(part) { it.copy(label = label) }

    fun setPrompt(prompt: String, part: Int? = null) = editPlan(part) { it.copy(prompt = prompt) }

    fun setTab(key: String, part: Int? = null) {
        val tab = state.value.tabs.firstOrNull { it.key == key } ?: return
        editPlan(part) { it.copy(tab = key, project = tab.project, agent = tab.agent) }
    }

    fun setWhen(choice: TalkWhenChoice, part: Int? = null) = editPlan(part) {
        it.pickWhen(choice, System.currentTimeMillis())
    }

    fun setAt(at: Long, part: Int? = null) = editPlan(part) { it.copy(at = at) }

    fun setStepVerb(index: Int, verb: TalkVerb, part: Int? = null) = editPlan(part) { plan ->
        plan.editingStep(index) { it.copy(verb = verb) }
    }

    /** Every service of the step's project, or ticks [name] in or out of its list of [all]. */
    fun toggleStepService(index: Int, name: String?, all: List<String>, part: Int? = null) =
        editPlan(part) { plan ->
            plan.editingStep(index) { step: TalkStep ->
                if (name ==
                    null
                ) {
                    step.copy(services = emptyList())
                } else {
                    step.togglingService(name, all)
                }
            }
        }

    fun moveStep(from: Int, to: Int, part: Int? = null) = editPlan(part) { it.movingStep(from, to) }

    fun addStep(part: Int? = null) = editPlan(part) { it.addingStep() }

    fun removeStep(index: Int, part: Int? = null) = editPlan(part) { plan ->
        plan.copy(steps = plan.steps.filterIndexed { i, _ -> i != index })
    }

    /** A part dropped from a plan of several; the one left becomes the plan. */
    fun dropPart(index: Int) {
        val s = state.value
        val plan = s.plan ?: return
        if (s.phase != TalkPhase.Plan || s.running || index !in plan.parts.indices) return
        val (left, candidates) = plan.dropping(index)
        mutable.update { it.copy(plan = left, candidates = candidates ?: it.candidates) }
    }

    private fun editPlan(part: Int?, change: (TalkPlan) -> TalkPlan) {
        mutable.update { it.copy(plan = it.plan?.editing(part, change)) }
    }

    /** A take's words go in the field and then to the Mac, as if Make a plan was tapped. */
    fun insertDictated(words: String) {
        val s = state.value
        if (!s.open || s.phase != TalkPhase.Ask) return
        mutable.update { it.copy(text = it.text.plusDictated(words)) }
        if (words.trimmingWhitespace().isNotEmpty()) makePlan(spoken = true)
    }

    fun makePlan(spoken: Boolean = false) {
        val s = state.value
        val sentence = s.text.trimmingWhitespace()
        if (s.phase != TalkPhase.Ask || sentence.isEmpty()) return
        val current = s.base?.plan?.trimmed()
        val shown = focus
        mutable.update { it.copy(phase = TalkPhase.Planning, spoken = spoken) }
        val turn = turn
        session.scope.launch {
            val answer = plans.ask { session.client?.talkPlan(it, sentence, shown, current) }
            if (turn != this@TalkStore.turn) return@launch
            mutable.update { it.planned(answer, sentence) }
        }
    }

    fun approve() {
        val s = state.value
        val shown = s.plan?.takeIf { it.canRun } ?: return
        if (s.phase != TalkPhase.Plan || s.running) return
        if (!session.link.isReady) {
            mutable.update { it.copy(runError = MacRequestError.Disconnected.message) }
            return
        }
        val plan = shown.trimmed()
        mutable.update { it.copy(running = true, runError = null) }
        val turn = turn
        session.scope.launch {
            val answer = runs.ask { session.client?.talkRun(it, plan) }
            if (turn != this@TalkStore.turn) return@launch
            val failure = when (answer) {
                is MacAnswer.Reply -> answer.value.error
                is MacAnswer.None -> answer.why.message
            }
            mutable.update {
                it.copy(
                    running = false,
                    runError = failure,
                    feedback = it.feedback.next(
                        if (failure == null) Haptic.Success else Haptic.Error
                    )
                )
            }
            if (failure == null) close()
        }
    }

    /** A new request: what the Mac offers, what the phone has open and the sheet stay. */
    private fun TalkState.fresh(): TalkState = TalkState(
        available = available,
        changeable = changeable,
        open = open,
        feedback = feedback
    )

    private fun TalkState.planned(answer: MacAnswer<TalkPlanReply>, sentence: String): TalkState {
        val reply = when (answer) {
            is MacAnswer.Reply -> answer.value
            is MacAnswer.None -> return copy(phase = TalkPhase.Failed(false, answer.why.message))
        }
        reply.answer?.let {
            return copy(phase = TalkPhase.Answer, answer = it, plan = null, base = null)
        }
        val plan = reply.plan
            ?: return copy(phase = TalkPhase.Failed(reply.unsupported, reply.error))
        val base = base
        return copy(
            phase = TalkPhase.Plan,
            plan = plan,
            candidates = reply.candidates,
            tabs = reply.tabs,
            runError = null,
            text = base?.text ?: text,
            changes = if (base == null) emptyList() else changes + sentence,
            changed = base?.let { talkChangeSummary(it.plan, plan) }.orEmpty(),
            base = null
        )
    }

    private companion object {
        const val PLAN_TIMEOUT_MS = 120_000L
        const val RUN_TIMEOUT_MS = 30_000L
    }
}
