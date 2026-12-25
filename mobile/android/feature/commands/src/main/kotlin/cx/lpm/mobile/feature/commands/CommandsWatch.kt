package cx.lpm.mobile.feature.commands

import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.commands.ui.SkillsReading
import cx.lpm.mobile.feature.commands.ui.reading
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/**
 * A screen's hold on [project]'s lists in its session's store: watched while it shows,
 * so a change push or a reconnect refreshes them, and fetched again on a pull.
 */
internal class CommandsWatch(
    private val sessions: MacSessions,
    private val session: SessionKey,
    val project: String
) {
    val store: LpmCommandsStore? get() = sessions[session]?.store()

    fun open() {
        store?.open(project)
    }

    fun close() {
        store?.close(project)
    }

    /** Whether [project]'s lists have been read, kept while a screen watches it. */
    @OptIn(ExperimentalCoroutinesApi::class)
    fun reading(viewModelScope: CoroutineScope): StateFlow<SkillsReading> =
        sessions.session(session)
            .flatMapLatest { s ->
                s?.store<LpmCommandsStore>()?.state?.map { it.reading(project) }
                    ?: flowOf(SkillsReading())
            }
            .stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                store?.state?.value?.reading(project) ?: SkillsReading()
            )

    /** Pull to refresh asks again and keeps its spinner up a moment. */
    suspend fun refresh() {
        store?.load(project)
        delay(REFRESH_SETTLE_MS)
    }

    private companion object {
        const val REFRESH_SETTLE_MS = 600L
    }
}
