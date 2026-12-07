package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.data.client.LpmClientFactory
import cx.lpm.mobile.core.data.client.answerJobQuestion
import cx.lpm.mobile.core.data.link.HostProber
import cx.lpm.mobile.core.data.mac.CredentialStore
import cx.lpm.mobile.core.data.mac.MacStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.json.JsonObject

/** One answer from a button on an automation question's notification. */
data class JobAnswer(
    val serverId: String?,
    val project: String,
    val jobId: String,
    val askId: String,
    val answers: JsonObject
)

/**
 * Sends an automation question's answer from its notification to its Mac (iOS
 * `JobAnswerSender`, PROTOCOL.md "Answering an automation's question from a
 * notification"), always on a short-lived connection of its own: the live link's
 * reply to `answerJobQuestion` belongs to the Automations screen. The first answer
 * from any device wins.
 */
@Singleton
class JobAnswers @Inject constructor(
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

    private data class Reply(val error: String?)

    private companion object {
        // The phone may have to find the Mac first; past this the user is told it failed.
        const val BUDGET_MS = 25_000L
    }
}
