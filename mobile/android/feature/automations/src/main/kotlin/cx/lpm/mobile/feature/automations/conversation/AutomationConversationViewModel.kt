package cx.lpm.mobile.feature.automations.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.automations.automationKey
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.core.navigation.AutomationRunKey
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationReplyWatch
import cx.lpm.mobile.feature.automations.format.automationMatching
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.runningFold
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

/**
 * One run of an automation as a conversation (iOS `AutomationConversationView`): what
 * it was asked, what it said, and the replies that continued it.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = AutomationConversationViewModel.Factory::class)
class AutomationConversationViewModel @AssistedInject constructor(
    @Assisted val key: AutomationRunKey,
    private val sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    private val session: MacSession? get() = sessions[key.session]
    private val store: AutomationsStore? get() = session?.store()

    /** The project as the projects list names it, for a reply read aloud. */
    val projectLabel: String get() = label(key.project)

    /** The reply to show at the end: sent from here, or under way when the page opened. */
    private val watch = MutableStateFlow(AutomationReplyWatch())

    private val asked = MutableStateFlow(AutomationRunAsked())

    /** When the run opened on [AUTOMATION_LIVE_RUN] started; the run it lands in ends after it. */
    private val liveSince: Long = store?.state?.value
        ?.let { automationMatching(it.jobs, key.project, key.jobId)?.runHere(key.project)?.since }
        ?: 0

    val uiState: StateFlow<AutomationConversationUiState> = sessions.session(key.session)
        .flatMapLatest { s ->
            s?.let(::conversationState) ?: flowOf(AutomationConversationUiState())
        }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            AutomationConversationUiState()
        )

    init {
        // The reply shows as sent until the Mac's answer lands in the history, or fails.
        val failure = automationKey(key.project, key.jobId)
        store?.state
            ?.onEach { a ->
                val thread = a.thread(key.project, key.jobId, key.rootAt, liveSince)
                val scene = a.replyScene(key.project, key.jobId, thread)
                watch.update {
                    (if (failure in a.followupError) it.failed() else it).seeing(scene)
                }
                val here = automationMatching(a.jobs, key.project, key.jobId)?.runHere(key.project)
                asked.update {
                    it.seeing(
                        running = here?.running == true,
                        pending = failure in a.pending,
                        failed = a.error != null,
                        reached = session?.state?.value?.isReady == true
                    )
                }
            }
            ?.launchIn(viewModelScope)
        // A run that ends lands in the history, which the page then shows.
        store?.state
            ?.map { a ->
                automationMatching(a.jobs, key.project, key.jobId)?.runHere(key.project)
                    ?.takeIf { it.running }?.let { it.since ?: 0 }
            }
            ?.distinctUntilChanged()
            ?.runningFold(null as Long? to null as Long?) { (_, last), now -> last to now }
            ?.onEach { (was, _) ->
                if (was != null) store?.loadHistory(key.project, key.jobId)
            }
            ?.launchIn(viewModelScope)
    }

    private fun conversationState(s: MacSession) = combine(
        s.store<AutomationsStore>().state,
        watch,
        asked,
        s.store<ProjectsStore>().state
            .map { it.project(key.project) != null }
            .distinctUntilChanged()
    ) { a, watch, asked, listed ->
        a.conversationState(
            key.project,
            key.jobId,
            key.rootAt,
            watch,
            AutomationClock(clock.instant(), clock.zone),
            liveSince,
            asked,
            ::label,
            canFix = listed && s.store<AgentLaunchStore>().canLaunchAgents
        )
    }

    private fun label(project: String): String =
        session?.store<ProjectsStore>()?.state?.value?.projectLabel(project) ?: project

    /**
     * Opening a run reads it, and everything under it. Arriving on the automation's
     * page reads nothing, so its list keeps pointing at what hasn't been looked at.
     */
    fun load() {
        val s = store ?: return
        val state = s.state.value
        val job = automationMatching(state.jobs, key.project, key.jobId)
        val thread = state.thread(key.project, key.jobId, key.rootAt, liveSince)
        if (job != null && thread != null && thread.unread) {
            s.markSeen(job, upTo = thread.tail.at, project = key.project)
        }
        s.loadHistory(key.project, key.jobId)
        s.loadLiveOutput(key.project, key.jobId)
    }

    fun loadLiveOutput() {
        store?.loadLiveOutput(key.project, key.jobId)
    }

    /** Continue the conversation from its latest turn, with the automation's agent. */
    fun send(message: String) {
        val s = store ?: return
        val state = s.state.value
        val job = automationMatching(state.jobs, key.project, key.jobId) ?: return
        val thread = state.thread(key.project, key.jobId, key.rootAt, liveSince) ?: return
        watch.value = AutomationReplyWatch.sending(message, after = thread)
        s.sendFollowup(
            key.project,
            key.jobId,
            thread.tail.at,
            message,
            job.agent,
            job.model,
            job.effort
        )
    }

    /** Stops the run going here: this conversation's own. */
    fun stop() {
        uiState.value.job?.let { store?.stop(it, key.project) }
    }

    /** Another go at a run that went wrong or was stopped, in this project only. */
    fun runAgain() {
        val job = uiState.value.job ?: return
        asked.update { it.copy(again = true) }
        store?.run(job, key.project)
    }

    /** The page of the run started from here has been opened. */
    fun openedStarted() {
        asked.update { it.copy(started = false) }
    }

    /** Opens the conversation in a terminal on the Mac. */
    fun continueInTerminal() {
        val s = store ?: return
        val state = s.state.value
        val job = automationMatching(state.jobs, key.project, key.jobId) ?: return
        val thread = state.thread(key.project, key.jobId, key.rootAt, liveSince) ?: return
        s.continueRun(job, key.project, thread.tail.at)
        val sent = automationKey(key.project, key.jobId) in s.state.value.pending
        asked.update { it.copy(continuing = sent, continued = false) }
    }

    fun dismissError() {
        store?.dismissError()
    }

    /** Answer the run's question; the first answer from any device wins. */
    fun answer(askId: String, answers: JsonObject) {
        store?.answerQuestion(key.project, key.jobId, askId, answers)
    }

    fun dismiss(askId: String) {
        store?.dismissQuestion(key.project, key.jobId, askId)
    }

    fun dismissFollowupError() {
        store?.dismissFollowupError(key.project, key.jobId)
    }

    @AssistedFactory
    interface Factory {
        fun create(key: AutomationRunKey): AutomationConversationViewModel
    }
}
