package cx.lpm.mobile.feature.projects.ci

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.actions.ActionMemory
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.projects.ActionRunStep
import cx.lpm.mobile.feature.projects.newtab.NewTabPickMemory
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

@Immutable
data class MemoryContinueUiState(
    /** The Mac starts agents in new tabs. */
    val offered: Boolean = false,
    /** What a session can continue in; null until the Mac says which agents it has. */
    val options: List<LaunchpadOption>? = null,
    /** The one the button starts. */
    val lead: LaunchpadOption? = null,
    /** Its tab is on its way: a second press would open a second one. */
    val starting: Boolean = false,
    val step: ActionRunStep? = null
)

/**
 * Continue in … on a memory session's page (iOS `MemoryContinueBar`): an agent of
 * [project] in a new tab, told the prompt given with it.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = MemoryContinueViewModel.Factory::class)
class MemoryContinueViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions,
    actionMemory: ActionMemory,
    private val picks: MemoryContinuePicks,
    private val newTab: NewTabPickMemory
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(project: String, session: SessionKey): MemoryContinueViewModel
    }

    private val session: MacSession? get() = sessions[sessionKey]

    private var prompt: String? = null
    private val starter = AgentFixer(
        project,
        { session },
        actionMemory,
        beforeStart = { picks.remember(project, it) }
    ) { prompt }

    val uiState: StateFlow<MemoryContinueUiState> = sessions.session(sessionKey)
        .flatMapLatest { s ->
            if (s == null) return@flatMapLatest flowOf(MemoryContinueUiState())
            combine(
                fixTabs(s, project, actionMemory),
                picks.last(project),
                s.store<TerminalsStore>().state,
                starter.step
            ) { tabs, last, terminals, step ->
                MemoryContinueUiState(
                    offered = s.store<AgentLaunchStore>().canLaunchAgents,
                    options = tabs?.flatMap { it.options },
                    lead = continueLead(tabs.orEmpty(), last, newTab.loadOption()),
                    starting = project in terminals.creatingTerminals,
                    step = step
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), MemoryContinueUiState())

    fun loadAgents() {
        session?.store<AgentLaunchStore>()?.takeIf { it.canLaunchAgents }?.loadOptions()
    }

    /** [option] in a new tab, told [prompt], once any inputs or confirmation are in. */
    fun start(option: LaunchpadOption, prompt: String, onSpawn: (TerminalInfo) -> Unit): Boolean {
        this.prompt = prompt
        return starter.fix(option, onSpawn)
    }

    fun submitInputs(values: Map<String, String>, onSpawn: (TerminalInfo) -> Unit): Boolean =
        starter.submitInputs(values, onSpawn)

    fun confirm(onSpawn: (TerminalInfo) -> Unit) = starter.confirm(onSpawn)

    fun dismissStep(shown: ActionRunStep) = starter.dismissStep(shown)
}
