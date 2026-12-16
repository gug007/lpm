package cx.lpm.mobile.core.data.tellwhen

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestTellWhenList
import cx.lpm.mobile.core.data.client.tellWhen
import cx.lpm.mobile.core.data.client.tellWhenAction
import cx.lpm.mobile.core.data.client.tellWhenCancel
import cx.lpm.mobile.core.data.client.tellWhenCancelAction
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.TellWhenNews
import cx.lpm.mobile.core.model.TellWhenWait
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.protocol.TellWhenAnswer
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class TellWhenState(
    /** The Mac tells when a command or a background action ends. */
    val available: Boolean = false,
    /** What runs in each plain terminal open here, by terminal id. */
    val runs: Map<String, TerminalRun> = emptyMap(),
    /** What the Mac will tell of, by [TellWhenWait.id]. */
    val waits: Map<String, TellWhenWait> = emptyMap()
) {
    /**
     * The command this terminal's menu offers to tell of: never an agent, which says
     * itself when it finishes.
     */
    fun run(terminal: TerminalInfo): TerminalRun? =
        if (available && terminal.cli.isEmpty()) runs[terminal.id] else null

    fun isArmed(id: String): Boolean = id in waits
}

/**
 * "Tell Me When It Finishes" (iOS `TellWhenStore`): what runs in the plain terminals
 * open here, and what the Mac will tell this phone the end of. The Mac watches and
 * tells, once: as a notification, or as [news] while the app is open.
 */
class TellWhenStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(TellWhenState())
    val state: StateFlow<TellWhenState> = mutable.asStateFlow()

    private val mutableNews = MutableSharedFlow<TellWhenNews>(
        extraBufferCapacity = NEWS_BUFFER,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )

    /** What's over, for `:core:push` to post over the open app. */
    val news: SharedFlow<TellWhenNews> = mutableNews.asSharedFlow()

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onTerminalRun = { frame ->
            if (client === session.client) {
                val run = frame.run
                mutable.update {
                    it.copy(
                        runs = if (run == null) {
                            it.runs - frame.terminal
                        } else {
                            it.runs + (frame.terminal to run)
                        }
                    )
                }
            }
        }
        client.onTellWhens = { if (client === session.client) apply(it.waits) }
        client.onTellWhen = { if (client === session.client) applyAnswer(it) }
        client.onTellWhenDone = { if (client === session.client) applyNews(it.news) }
    }

    override fun reset() {
        mutable.value = TellWhenState()
    }

    override fun onReady(client: LpmClient) {
        val available = client.hostFeatures.contains(LpmClient.TELL_WHEN_FEATURE)
        mutable.update {
            it.copy(available = available, waits = if (available) it.waits else emptyMap())
        }
        if (available) client.requestTellWhenList()
    }

    /**
     * The Mac keeps its list through a lost connection, and says what runs again once
     * the terminal is open on the new one.
     */
    override fun onConnectionReset() {
        mutable.update { it.copy(runs = emptyMap()) }
    }

    fun tell(run: TerminalRun, terminal: TerminalInfo) {
        arm(TellWhenWait(terminal.id, terminal.project, run.name))
        client?.tellWhen(terminal.project, terminal.id, run.run)
    }

    fun tellAction(project: String, runId: String, label: String) {
        arm(TellWhenWait(runId, project, label))
        client?.tellWhenAction(project, runId, label)
    }

    fun cancel(terminal: String) {
        drop(terminal)
        client?.tellWhenCancel(terminal)
    }

    fun cancelAction(runId: String) {
        drop(runId)
        client?.tellWhenCancelAction(runId)
    }

    /** The phone doesn't let lpm Link post notifications, which only Settings can change. */
    fun notificationsDenied() = session.alerts.showNotice(DENIED)

    /** [news] can't be posted, so the open app says it in an alert. */
    fun showInApp(news: TellWhenNews) = session.alerts.showNotice(news.body)

    private fun arm(wait: TellWhenWait) = mutable.update {
        it.copy(waits = it.waits + (wait.id to wait))
    }

    private fun drop(id: String) = mutable.update { it.copy(waits = it.waits - id) }

    private fun apply(list: List<TellWhenWait>) {
        mutable.update { s -> s.copy(waits = list.associateBy { it.id }) }
    }

    private fun applyAnswer(answer: TellWhenAnswer) {
        val error = answer.error
        val over = answer.over
        if (error != null) {
            drop(answer.id)
            session.alerts.showError(error)
        } else if (over != null) {
            drop(answer.id)
            if (over.isNotEmpty()) session.alerts.showNotice(over)
        }
    }

    private fun applyNews(news: TellWhenNews) {
        drop(news.id)
        if (news.body.isNotEmpty()) mutableNews.tryEmit(news)
    }

    private companion object {
        const val NEWS_BUFFER = 8
        const val DENIED =
            "Allow notifications for lpm Link in Settings to be told while the app is closed."
    }
}
