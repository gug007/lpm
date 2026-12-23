package cx.lpm.mobile.core.data.envsecrets

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestEnvSecrets
import cx.lpm.mobile.core.data.client.requestOnePasswordFields
import cx.lpm.mobile.core.data.client.requestOnePasswordItems
import cx.lpm.mobile.core.data.client.saveEnvSecret
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.EnvSecret
import cx.lpm.mobile.core.model.EnvSecretState
import cx.lpm.mobile.core.model.EnvSecretStores
import cx.lpm.mobile.core.model.OnePasswordField
import cx.lpm.mobile.core.model.OnePasswordItem
import cx.lpm.mobile.core.protocol.EnvSecretReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class EnvSecretsState(
    val stores: EnvSecretStores = EnvSecretStores(),
    /** By reference: whether it leads to a secret. */
    val states: Map<String, EnvSecretState> = emptyMap(),
    val checking: Set<String> = emptySet()
)

/** What the Mac gave, or the sentence saying why it couldn't. */
sealed interface SecretsRead<out T> {
    data class Done<T>(val value: T) : SecretsRead<T>

    data class Failed(val error: String) : SecretsRead<Nothing>
}

/**
 * A service's secrets (iOS `EnvSecretStore`): where each reference points and whether it's
 * there, and keeping or picking one. A secret only travels towards the Mac; none comes back.
 */
class EnvSecretStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(EnvSecretsState())
    val state: StateFlow<EnvSecretsState> = mutable.asStateFlow()

    private val requests = MacRequests<EnvSecretReply>(ANSWER_TIMEOUT_MS)

    val available: Boolean
        get() = LpmClient.ENV_SECRETS_FEATURE in session.client?.hostFeatures.orEmpty()

    override fun wire(client: LpmClient) {
        client.onEnvSecret = { requests.deliver(it.reqId, it) }
    }

    override fun reset() {
        requests.failAll()
        mutable.value = EnvSecretsState()
    }

    override fun onConnectionReset() {
        requests.failAll()
        mutable.update { it.copy(checking = emptySet()) }
    }

    /** What the Mac knows of these already; 1Password isn't asked. */
    suspend fun look(project: String, values: List<String>) {
        if (!available) return
        val references = values.filter { EnvSecret.of(it) != null }
        val read = ask { requestEnvSecrets(project, references, ask = false, it) }
        if (read is SecretsRead.Done) {
            mutable.update {
                it.copy(stores = read.value.stores, states = it.states + read.value.states)
            }
        }
    }

    /** Reads one, which can put 1Password's sign-in on the Mac's screen. */
    suspend fun check(project: String, value: String) {
        mutable.update { it.copy(checking = it.checking + value) }
        val found = when (
            val read = ask { requestEnvSecrets(project, listOf(value), ask = true, it) }
        ) {
            is SecretsRead.Done -> read.value.states
            is SecretsRead.Failed -> mapOf(value to EnvSecretState("failed", read.error))
        }
        mutable.update { it.copy(checking = it.checking - value, states = it.states + found) }
    }

    /** Keeps [secret] on the Mac; null once it is, else why it couldn't be. */
    suspend fun save(project: String, reference: String, secret: String): String? =
        when (val read = ask { saveEnvSecret(project, reference, secret, it) }) {
            is SecretsRead.Failed -> read.error

            is SecretsRead.Done -> {
                mutable.update {
                    it.copy(states = it.states + (reference to EnvSecretState("found")))
                }
                null
            }
        }

    suspend fun items(project: String): SecretsRead<List<OnePasswordItem>> =
        ask { requestOnePasswordItems(project, it) }.map { it.items }

    suspend fun fields(
        project: String,
        item: OnePasswordItem
    ): SecretsRead<List<OnePasswordField>> =
        ask { requestOnePasswordFields(project, item, it) }.map { it.fields }

    private suspend fun ask(send: LpmClient.(reqId: String) -> Unit): SecretsRead<EnvSecretReply> {
        val client = session.client
            ?: return SecretsRead.Failed(MacRequestError.Disconnected.message)
        return when (val answer = requests.ask { client.send(it) }) {
            is MacAnswer.Reply -> answer.value.error?.let { SecretsRead.Failed(it) }
                ?: SecretsRead.Done(answer.value)

            is MacAnswer.None -> SecretsRead.Failed(answer.why.message)
        }
    }

    private fun <T, R> SecretsRead<T>.map(change: (T) -> R): SecretsRead<R> = when (this) {
        is SecretsRead.Done -> SecretsRead.Done(change(value))
        is SecretsRead.Failed -> this
    }

    private companion object {
        // 1Password may wait for someone at the Mac to unlock it.
        const val ANSWER_TIMEOUT_MS = 100_000L
    }
}
