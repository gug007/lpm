package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.data.client.demoWatchAlerts
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull

/**
 * Demo Mode's part of the watch's list (iOS `WatchDemoItems`): no push comes from the
 * demo Mac, so its alerts are read off it as their pushes would read, and answered over
 * the demo link. None outside Demo Mode.
 */
@Singleton
class DemoAlerts @Inject constructor(private val session: MacSession) {
    /**
     * Demo Mode starting or ending, which changes the list. It has started once the demo
     * Mac has sent its projects: before that there is nothing to list.
     */
    val switched: Flow<Boolean>
        get() = combine(session.state, session.store<ProjectsStore>().state) { state, listed ->
            when {
                !state.demoMode -> false
                state.isReady && listed.projects.isNotEmpty() -> true
                else -> null
            }
        }.filterNotNull().distinctUntilChanged().drop(1)

    fun current(): List<PushAlert> {
        if (!session.state.value.demoMode) return emptyList()
        return session.client?.demoWatchAlerts().orEmpty()
    }
}
