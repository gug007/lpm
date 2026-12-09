package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.client.LpmClientFactory
import cx.lpm.mobile.core.data.client.answerJobQuestion
import cx.lpm.mobile.core.data.link.HostProber
import cx.lpm.mobile.core.data.mac.CredentialStore
import cx.lpm.mobile.core.data.mac.MacStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.session.MacSession
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.json.JsonObject

/** One answer from a button on an automation question's notification. */
data class JobAnswer(
    val serverId: String?,
    val project: String,
    val jobId: String,
    val askId: String,
    val answers: JsonObject,
    /** Words written, which aren't sent twice. */
    val written: Boolean = false
)

/**
 * Sends an automation question's answer from its notification or the watch to its Mac
 * (iOS `JobAnswerSender`, PROTOCOL.md "Answering an automation's question from a
 * notification"): on the live link when the app talks to that Mac right now, through
 * the Automations screen's own store so it shows the answer too, else on a short-lived
 * connection of its own. The first answer from any device wins.
 */
@Singleton
class JobAnswers @Inject constructor(
    private val session: MacSession,
    private val prefs: AppPreferences,
    private val credentials: CredentialStore,
    private val macStore: MacStore,
    clients: LpmClientFactory,
    prober: HostProber,
    device: ThisDevice
) {
    private val errand = MacErrand(clients, prober, credentials, device.name)

    suspend fun send(answer: JobAnswer): AnswerOutcome {
        if (!prefs.isLoaded) prefs.load()
        if (!credentials.isLoaded) credentials.load()
        overLive(answer)?.let { return it }
        val mac = macStore.loadRecords().firstOrNull {
            it.via == null && !answer.serverId.isNullOrEmpty() && it.serverId == answer.serverId
        } ?: return AnswerOutcome.UnknownMac
        val reply = errand.run<Reply>(mac, BUDGET_MS) { c, done ->
            c.onAutomationAnswer = { project, jobId, error ->
                if (project == answer.project && jobId == answer.jobId) done(Reply(error))
            }
            c.answerJobQuestion(answer.project, answer.jobId, answer.askId, answer.answers)
        } ?: return AnswerOutcome.Unreachable(mac.displayName)
        return reply.error?.let(AnswerOutcome::Refused) ?: AnswerOutcome.Sent
    }

    /**
     * The Mac's word over the live link, when that is with the alert's Mac (iOS
     * `answerJobLive`). Null means it isn't, or that the link went quiet on a press,
     * which a connection of its own can safely try again; written words aren't sent twice.
     */
    private suspend fun overLive(answer: JobAnswer): AnswerOutcome? {
        val state = session.state.value
        val record = state.activeRecord ?: return null
        if (!state.isReady || record.via != null || session.client == null) return null
        if (answer.serverId.isNullOrEmpty() || record.serverId != answer.serverId) return null
        return session.store<AutomationsStore>().answerAwaiting(
            answer.project,
            answer.jobId,
            answer.askId,
            answer.answers,
            LIVE_MS
        ) ?: AnswerOutcome.Unreachable(record.displayName).takeIf { answer.written }
    }

    private data class Reply(val error: String?)

    private companion object {
        // The phone may have to find the Mac first; past this the user is told it failed.
        const val BUDGET_MS = 25_000L

        // A live link that says nothing for this long is likely dead.
        const val LIVE_MS = 10_000L
    }
}
