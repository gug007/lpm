package cx.lpm.mobile.core.data.outbox

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.queuePrompt
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.share.readJson
import cx.lpm.mobile.core.data.share.shareJson
import cx.lpm.mobile.core.data.share.writeAtomically
import cx.lpm.mobile.core.model.KeptPrompt
import cx.lpm.mobile.core.protocol.QueuedList
import java.io.File
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.builtins.ListSerializer

/**
 * The prompts kept for Macs that were away, oldest first, in a file of the app's own
 * (iOS `PromptOutbox`). Runs on the main thread.
 */
class PromptOutbox(private val file: File, private val now: () -> Long) {
    sealed interface Answer {
        data object Taken : Answer

        data class Refused(val reason: String) : Answer

        /** The link dropped, or the Mac said nothing in time. */
        data object None : Answer
    }

    private val mutable by lazy {
        MutableStateFlow(file.readJson(ListSerializer(KeptPrompt.serializer())).orEmpty())
    }
    val prompts: StateFlow<List<KeptPrompt>> get() = mutable.asStateFlow()

    /** On their way to a Mac now, so nothing else sends them. */
    val sending: Set<String> get() = onTheWay
    private val onTheWay = mutableSetOf<String>()
    private val requests = MacRequests<Answer>(ANSWER_MS)
    private var sweeping = false
    private var askedAgain = false

    /** Those still to send. */
    val waiting: List<KeptPrompt> get() = mutable.value.filter { it.failure == null }

    fun add(prompt: KeptPrompt) = change { it + prompt }

    fun remove(id: String) = change { list -> list.filterNot { it.id == id } }

    fun fail(id: String, reason: String) = update(id) { it.copy(failure = reason) }

    fun retry(id: String) = update(id) { it.copy(failure = null, queuedAt = now()) }

    /** Forget a Mac the phone no longer has. */
    fun forget(mac: String) = change { list -> list.filterNot { it.mac == mac } }

    /** Let go of those that stopped waiting a week ago and nobody looked at. */
    fun dropStale() = change { list ->
        list.filterNot {
            it.failure != null && now() - it.queuedAt >= 2 * KeptPrompt.LIFETIME_MS
        }
    }

    /**
     * Runs [sweep], once at a time: one asked for while another runs has it go round
     * again, as the link may have come back under it.
     */
    suspend fun sweeping(sweep: suspend () -> Unit) {
        askedAgain = sweeping
        if (sweeping) return
        sweeping = true
        try {
            do {
                askedAgain = false
                sweep()
            } while (askedAgain)
        } finally {
            sweeping = false
        }
    }

    /** Hands a prompt to the Mac at the other end of [client] and waits for its answer. */
    suspend fun ask(prompt: KeptPrompt, client: LpmClient): Answer {
        onTheWay += prompt.id
        try {
            return requests.request { client.queuePrompt(prompt, it) } ?: Answer.None
        } finally {
            onTheWay -= prompt.id
        }
    }

    fun answered(reply: QueuedList) {
        val reqId = reply.reqId ?: return
        requests.deliver(reqId, reply.refused?.let { Answer.Refused(it.error) } ?: Answer.Taken)
    }

    private fun update(id: String, edit: (KeptPrompt) -> KeptPrompt) =
        change { list -> list.map { if (it.id == id) edit(it) else it } }

    private fun change(edit: (List<KeptPrompt>) -> List<KeptPrompt>) {
        val next = edit(mutable.value)
        if (next == mutable.value) return
        mutable.value = next
        try {
            file.writeAtomically(
                shareJson.encodeToString(ListSerializer(KeptPrompt.serializer()), next)
                    .toByteArray()
            )
        } catch (e: IOException) {
            // Kept in memory until the app closes.
        }
    }

    private companion object {
        const val ANSWER_MS = 15_000L
    }
}
