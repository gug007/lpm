package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.answerGenerate
import cx.lpm.mobile.core.data.client.requestGenerateRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.GenerateAnswer
import cx.lpm.mobile.core.model.GenerateBatch
import cx.lpm.mobile.core.model.GenerateRequest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** The `lpm generate` requests waiting on the session's Mac. */
data class GenerateState(
    val requests: List<GenerateRequest> = emptyList(),
    /** The request whose answer is on its way. */
    val answering: String? = null,
    val error: String? = null,
    /** Requests swiped away here; they stay open on the Mac. */
    val setAside: Set<String> = emptySet(),
    /**
     * Answers sent one at a time: the project's yes comes after the prompts changed
     * here, since it starts what else the project has waiting.
     */
    val next: List<GenerateAnswer> = emptyList()
) {
    /**
     * The requests the sheet shows, those not set aside: the oldest with the others its
     * agent waits for in the same project.
     */
    val batch: GenerateBatch
        get() = GenerateBatch.askedTogether(requests.filter { it.id !in setAside })
    val waiting: Int get() = maxOf(0, requests.size - maxOf(1, batch.requests.size))
}

/**
 * The Mac owns the list and pushes it whenever it changes; this mirrors it and sends
 * the answer back (iOS `GenerateStore`).
 */
class GenerateStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(GenerateState())
    val state: StateFlow<GenerateState> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onGenerateRequests = { if (client === session.client) apply(it) }
        client.onAnswerGenerate =
            { id, error -> if (client === session.client) answered(id, error) }
    }

    override fun reset() {
        mutable.value = GenerateState()
    }

    override fun onReady(client: LpmClient) {
        if (client.hostFeatures.contains(LpmClient.GENERATE_APPROVAL_FEATURE)) {
            client.requestGenerateRequests()
        } else {
            mutable.update { it.copy(requests = emptyList()) }
        }
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(answering = null, next = emptyList(), error = null) }
    }

    private fun apply(list: List<GenerateRequest>) {
        val open = list.map { it.id }.toSet()
        mutable.update {
            it.copy(
                requests = list,
                setAside = it.setAside intersect open,
                answering = it.answering?.takeIf { id -> id in open }
            )
        }
        sendNext()
    }

    private fun answered(id: String, error: String?) {
        mutable.update {
            it.copy(
                answering = it.answering?.takeIf { current -> current != id },
                error = error,
                requests = it.requests.filter { r -> error != null || r.id != id },
                next = if (error == null) it.next else emptyList()
            )
        }
        sendNext()
    }

    fun answer(answers: List<GenerateAnswer>) {
        mutable.update { it.copy(error = null, answering = null, next = answers) }
        sendNext()
    }

    private fun sendNext() {
        val state = mutable.value
        if (state.answering != null || state.next.isEmpty()) return
        val open = state.requests.map { it.id }.toSet()
        val left = state.next.dropWhile { it.id !in open }
        val answer = left.firstOrNull()
        mutable.update { it.copy(answering = answer?.id, next = left.drop(1)) }
        answer?.let { session.client?.answerGenerate(it.id, it.decision, it.prompt, it.key) }
    }

    fun setAside(requests: List<GenerateRequest>) {
        mutable.update { it.copy(setAside = it.setAside + requests.map { r -> r.id }) }
    }
}
