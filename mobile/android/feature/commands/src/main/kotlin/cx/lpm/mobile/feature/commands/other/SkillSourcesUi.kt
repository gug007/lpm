package cx.lpm.mobile.feature.commands.other

import cx.lpm.mobile.core.data.commands.LpmCommandsState
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SkillSource
import cx.lpm.mobile.core.model.SkillUpdates
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** What a list's screens show of its skills' sources: the global list's only. */
data class SkillSourcesUi(
    val updates: SkillUpdates? = null,
    val updating: Set<String> = emptySet()
) {
    fun source(name: String): SkillSource? = updates?.source(name)

    fun updateAvailable(name: String): Boolean = updates?.updateAvailable(name) == true
}

internal fun LpmCommandsState.sourcesUi(scope: CommandScope) = SkillSourcesUi(
    updates = updates.takeIf { scope == CommandScope.Global },
    updating = updating
)

/** The session's [sourcesUi] for a screen's view model, kept while it is watched. */
@OptIn(ExperimentalCoroutinesApi::class)
internal fun MacSessions.sourcesUi(
    session: SessionKey,
    scope: CommandScope,
    viewModelScope: CoroutineScope
): StateFlow<SkillSourcesUi> = session(session)
    .flatMapLatest { s ->
        s?.store<LpmCommandsStore>()?.state?.map { it.sourcesUi(scope) } ?: flowOf(SkillSourcesUi())
    }
    .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SkillSourcesUi())
