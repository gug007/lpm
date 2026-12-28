package cx.lpm.mobile.core.push

import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.outbox.KeptPromptsSender
import cx.lpm.mobile.core.data.outbox.KeptPromptsStore
import cx.lpm.mobile.core.data.session.MacSession
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/**
 * Sends the prompts kept for Macs that were away whenever the app comes back or the
 * link does, or the agent one waits for asks something, and leaves them to
 * [KeptPromptsWorker] while it's closed (iOS `KeptPromptsSender`).
 */
@Singleton
class KeptPromptsPublisher @Inject constructor(
    private val session: MacSession,
    private val sender: KeptPromptsSender,
    private val notices: KeptPromptNotices,
    private val schedule: KeptPromptsSchedule,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    fun start() {
        scope.launch {
            session.state.map { it.isReady }.distinctUntilChanged().filter { it }.collect { send() }
        }
        scope.launch { session.store<KeptPromptsStore>().held().filter { it }.collect { send() } }
        scope.launch { session.foreground.collect { if (it) send() else schedule.update() } }
    }

    private fun send() {
        scope.launch { sender.sendWaiting(notices::show) }
    }
}
