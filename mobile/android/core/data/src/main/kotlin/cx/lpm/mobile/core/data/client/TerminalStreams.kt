package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.protocol.Wire
import okio.utf8Size

/**
 * The terminals a client is subscribed to and how far into each output stream the
 * phone has applied, so a re-subscribe (reconnect, unlock, dropped frames) asks for
 * the missed slice instead of a full screen replay — which resets the emulator and
 * can only approximate what a running full-screen program thinks it drew. A
 * terminal whose Mac doesn't stamp offsets (older desktop, Demo Mode) has none.
 */
internal class TerminalStreams(private val sendLive: (String) -> Unit) {
    private val subscribed = linkedSetOf<String>()
    private val streamOffset = mutableMapOf<String, Long>()

    // Terminals the phone shows as a chat, which reads without holding control.
    private val chatViews = mutableSetOf<String>()

    // Terminals still read though nobody sees them, which don't hold control either.
    private val unseen = mutableSetOf<String>()

    // Terminals with a `sub` in flight. Its reply carries everything the desktop had
    // queued for us, so output arriving before it would apply twice; hold it until
    // the seed lands. This also collapses a burst of gap-triggered resyncs.
    private val awaitingSeed = mutableSetOf<String>()

    fun subscribe(id: String) {
        subscribed += id
        streamOffset.remove(id)
        awaitingSeed += id
        sendLive(Wire.sub(id, chat = readsOnly(id)))
    }

    fun resync(id: String) {
        if (id !in subscribed || id in awaitingSeed) return
        awaitingSeed += id
        sendLive(Wire.sub(id, streamOffset[id], chat = readsOnly(id)))
    }

    /**
     * Switch a terminal between its chat and its terminal view. Only the terminal view
     * holds control, as opening it does: a chat draws no screen to size.
     */
    fun showChat(id: String, chat: Boolean) {
        unseen -= id
        if ((id in chatViews) == chat) return
        if (chat) chatViews += id else chatViews -= id
        if (id in subscribed) sendLive(if (chat) Wire.release(id) else Wire.claim(id))
    }

    fun showsChat(id: String): Boolean = id in chatViews

    /**
     * Nobody here sees the terminal any more, though its stream goes on: its size is up
     * to whoever still shows it.
     */
    fun leave(id: String) {
        if (id !in subscribed || readsOnly(id)) return
        unseen += id
        sendLive(Wire.release(id))
    }

    private fun readsOnly(id: String): Boolean = id in chatViews || id in unseen

    fun unsubscribe(id: String) {
        subscribed -= id
        chatViews -= id
        unseen -= id
        streamOffset.remove(id)
        awaitingSeed -= id
        sendLive(Wire.unsub(id))
    }

    /** A new connection: resume every terminal from where its screen got to. */
    fun resumeAll() {
        awaitingSeed.clear()
        subscribed.toList().forEach(::resync)
    }

    fun seeded(id: String, off: Long?) {
        if (off != null) streamOffset[id] = off else streamOffset.remove(id)
        awaitingSeed -= id
    }

    fun ended(id: String) {
        streamOffset.remove(id)
        awaitingSeed -= id
    }

    /**
     * Whether an output chunk applies. Anything the pending seed will carry is
     * dropped, and a chunk starting past where we are means output went missing —
     * the desktop drops queued output for a phone that falls behind — so ask for
     * the gap instead of applying an update the screen isn't ready for.
     */
    fun accept(id: String, data: String, off: Long?): Boolean {
        if (id in awaitingSeed) return false
        val known = streamOffset[id]
        if (off != null && known != null) {
            if (off <= known) return false
            if (off - data.utf8Size() != known) {
                resync(id)
                return false
            }
        }
        if (off != null) streamOffset[id] = off
        return true
    }
}
