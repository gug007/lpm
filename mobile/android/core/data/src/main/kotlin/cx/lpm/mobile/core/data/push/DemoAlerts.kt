package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.data.client.demoWatchAlerts
import cx.lpm.mobile.core.data.session.MacSession
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map

/**
 * Demo Mode's part of the watch's list (iOS `WatchDemoItems`): no push comes from the
 * demo Mac, so its alerts are read off it as their pushes would read, and answered over
 * the demo link. None outside Demo Mode.
 */
@Singleton
class DemoAlerts @Inject constructor(private val session: MacSession) {
    /** Demo Mode starting or ending, which changes the list. */
    val switched: Flow<Boolean> = session.state.map { it.demoMode }.distinctUntilChanged().drop(1)

    fun current(): List<PushAlert> {
        if (!session.state.value.demoMode) return emptyList()
        return session.client?.demoWatchAlerts().orEmpty()
    }
}
