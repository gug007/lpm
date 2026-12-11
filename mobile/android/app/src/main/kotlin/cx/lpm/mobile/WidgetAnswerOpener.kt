package cx.lpm.mobile

import android.content.Intent
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.lock.AppLock
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.widget.WidgetAnswers
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.feature.widgets.WidgetAnswerExtra
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * An option pressed on the Agents widget while lpm Link locks itself (iOS
 * `WidgetAnswerUnlockIntent`): it opened the app, which sends the answer once its owner has
 * unlocked it.
 */
@Singleton
class WidgetAnswerOpener @Inject constructor(
    private val startup: AppStartup,
    private val lock: AppLock,
    private val answers: WidgetAnswers,
    private val session: MacSession,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    private var opening: Job? = null

    fun open(intent: Intent) {
        val answer = WidgetAnswerExtra.from(intent) ?: return
        opening?.cancel()
        opening = scope.launch {
            if (unlocked()) send(answer)
        }
    }

    private suspend fun unlocked(): Boolean = withTimeoutOrNull(UNLOCK_MS) {
        startup.ready.first { it }
        lock.opened()
    } != null

    private suspend fun send(answer: AgentWidgetAnswer) {
        val error = when (val outcome = answers.send(answer)) {
            is AgentWidgetAnswer.Outcome.Refused -> outcome.error
            is AgentWidgetAnswer.Outcome.Unreachable -> outcome.error
            AgentWidgetAnswer.Outcome.Sent, null -> return
        }
        session.alerts.showError("Not sent: $error")
    }

    private companion object {
        /** An answer left behind the lock longer than this isn't sent any more. */
        const val UNLOCK_MS = 2 * 60 * 1_000L
    }
}
