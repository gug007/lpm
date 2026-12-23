package cx.lpm.mobile.core.data.dictation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.backlog
import cx.lpm.mobile.core.data.client.sendLive
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import java.lang.ref.WeakReference

/** A session's side of a take its Mac transcribes: that Mac's answers reach the take. */
class DictationLink(private val session: MacSession) : SessionStore {
    // The recorder owns the take, and the audio with it.
    private var latest = WeakReference<ComputerDictationEngine>(null)
    private val take: ComputerDictationEngine? get() = latest.get()

    override fun wire(client: LpmClient) {
        client.onDictation = { take?.apply(it) }
    }

    override fun reset() {
        take?.macLeft()
    }

    override fun onConnectionReset() {
        take?.linkLost()
    }

    override fun onReady(client: LpmClient) {
        if (LpmClient.DICTATION_FEATURE in client.hostFeatures) take?.linkReady(client.dictation)
    }

    /** A take for this session's Mac, told [hint], or null if it can't transcribe one. */
    internal fun newTake(hint: String? = null): DictationEngine? {
        val client = session.client ?: return null
        val offered = LpmClient.DICTATION_FEATURE in client.hostFeatures
        if (!session.state.value.isReady || !offered) return null
        return ComputerDictationEngine(
            wire = client.dictation,
            post = client::post,
            scope = session.scope,
            microphone = AudioRecordMicrophone(),
            hint = hint
        ).also { latest = WeakReference(it) }
    }

    private val LpmClient.dictation: DictationWire
        get() = DictationWire(send = { sendLive(it) }, backlog = { backlog })
}
