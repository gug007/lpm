package cx.lpm.mobile.core.data.dictation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.sendLive
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore

/** A session's side of a take its Mac transcribes: that Mac's answers reach the take. */
class DictationLink(private val session: MacSession) : SessionStore {
    private var take: ComputerDictationEngine? = null

    override fun wire(client: LpmClient) {
        client.onDictation = { take?.apply(it) }
    }

    override fun reset() = endTake()

    override fun onConnectionReset() = endTake()

    /** A take for this session's Mac, told [hint], or null if it can't transcribe one. */
    internal fun newTake(hint: String? = null): DictationEngine? {
        val client = session.client ?: return null
        val offered = LpmClient.DICTATION_FEATURE in client.hostFeatures
        if (!session.state.value.isReady || !offered) return null
        return ComputerDictationEngine(
            send = client::sendLive,
            post = client::post,
            scope = session.scope,
            microphone = AudioRecordMicrophone(),
            hint = hint
        ).also { take = it }
    }

    private fun endTake() {
        take?.linkLost()
        take = null
    }
}
