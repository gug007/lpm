package cx.lpm.mobile.core.data.config

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.checkSshProject
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.SshCheckAnswer
import cx.lpm.mobile.core.model.SshFault
import cx.lpm.mobile.core.model.SshQuestion
import java.util.UUID
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

data class SshCheckState(
    val checking: Boolean = false,
    val fault: SshFault? = null,
    val question: SshQuestion? = null,
    /** The fault is being told, over the form it marks. */
    val tellingFault: Boolean = false
)

/**
 * Has the Mac try an SSH project's login and folder before it is added, so a typing
 * mistake is fixed in the form (iOS `SshCheckStore`).
 */
class SshCheckStore(private val session: MacSession) : SessionStore {
    private class Asked(val id: String, val ssh: JsonObject, val add: () -> Unit)

    private val mutable = MutableStateFlow(SshCheckState())
    val state: StateFlow<SshCheckState> = mutable.asStateFlow()

    private val timeout = GenerationTimeout<String>(session.scope)
    private var asked: Asked? = null

    override fun wire(client: LpmClient) {
        client.onCheckSshProject = ::settle
    }

    override fun reset() = clear()

    /** Adds the project once the Mac got in. A Mac that can't try it adds it as it is. */
    fun run(ssh: JsonObject, trustHost: Boolean = false, add: () -> Unit) {
        clear()
        val client = session.client
        if (client?.hostFeatures?.contains(LpmClient.CHECK_SSH_PROJECT_FEATURE) != true) {
            return add()
        }
        val id = UUID.randomUUID().toString()
        asked = Asked(id, ssh, add)
        mutable.value = SshCheckState(checking = true)
        client.checkSshProject(id, ssh, trustHost)
        timeout.arm(id, LIMIT_MS) { settle(id, SshCheckAnswer.Fault(SshFault(null, NO_REPLY))) }
    }

    private fun settle(id: String, answer: SshCheckAnswer) {
        val asked = asked?.takeIf { it.id == id && state.value.checking } ?: return
        timeout.cancel(id)
        mutable.value = when (answer) {
            SshCheckAnswer.Good -> SshCheckState()
            is SshCheckAnswer.Fault -> SshCheckState(fault = answer.fault, tellingFault = true)
            is SshCheckAnswer.Question -> SshCheckState(question = answer.question)
        }
        if (answer == SshCheckAnswer.Good) asked.add()
    }

    /** Asks again, now that the person trusts the server. */
    fun trust() {
        val asked = asked ?: return
        run(asked.ssh, trustHost = true, add = asked.add)
    }

    /** Adds it without another try, for a server that is just off. */
    fun addAnyway() {
        val add = asked?.add
        clear()
        add?.invoke()
    }

    fun faultTold() = mutable.update { it.copy(tellingFault = false) }

    /** What the server said is about the fields it was asked with. */
    fun keep(ssh: JsonObject) {
        if (asked?.ssh != ssh) clear()
    }

    fun clear() {
        asked?.let { timeout.cancel(it.id) }
        asked = null
        mutable.value = SshCheckState()
    }

    private companion object {
        /** The Mac gives a server 25 seconds. */
        const val LIMIT_MS = 40_000L
        const val NO_REPLY = "The Mac didn't respond. Try again."
    }
}
