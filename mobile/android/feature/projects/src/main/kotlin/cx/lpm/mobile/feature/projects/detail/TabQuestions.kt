package cx.lpm.mobile.feature.projects.detail

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.designsystem.component.LocalSidebarToggle
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.projects.list.DeckAsking
import cx.lpm.mobile.feature.projects.list.asks
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

/** What a project's waiting agents ask, by status key, and the haptic of the last answer. */
data class TabAsks(val byRow: Map<String, AgentAsk>, val feedback: HapticCue? = null)

/**
 * The questions a project's waiting agents ask, to answer under their tabs as in the
 * projects list. Null on a Mac whose dialogs the phone can't read.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class TabQuestions(
    private val key: ProjectKey,
    private val sessions: MacSessions,
    tabs: Flow<List<TabEntry>?>,
    scope: CoroutineScope
) {
    private val store: AgentDialogStore? get() = sessions[key.session]?.store()

    val asks: StateFlow<TabAsks?> = sessions.session(key.session)
        .flatMapLatest { s ->
            val dialogs = s?.store<AgentDialogStore>() ?: return@flatMapLatest flowOf(null)
            combine(tabs, dialogs.state) { shown, state ->
                if (!dialogs.available) return@combine null
                val agents = shown.orEmpty().mapNotNull { it.agent }
                TabAsks(
                    agents.asks(state, dialogs.inputAvailable, dialogs.formAvailable),
                    state.feedback
                )
            }
        }
        .stateIn(scope, SharingStarted.WhileSubscribed(5_000), null)

    fun answering(asks: TabAsks) = DeckAsking(
        asks = asks.byRow,
        follow = { row, terminal -> store?.follow(key.project, terminal, row.id) },
        pick = { read, option, adding -> store?.pick(option, read, adding) },
        write = { read, option, text, approve -> store?.write(option, text, approve, read) },
        form = { read, action -> store?.act(action, read) }
    )
}

@Composable
internal fun TabQuestions.asking(): DeckAsking? {
    val asks by asks.collectAsStateWithLifecycle()
    // With the projects list beside it, the list plays it.
    val listBeside = LocalSidebarToggle.current?.hidden == false
    asks?.takeUnless { listBeside }?.let { HapticEffect(it.feedback) }
    return remember(asks, this) { asks?.let(::answering) }
}
