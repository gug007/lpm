package cx.lpm.mobile.core.data.client

import java.io.IOException

// Getting frames to the Mac: reliable requests queue while the link is down and
// flush on the next `ready`; live traffic is dropped instead of replayed stale.

/**
 * Reliable request send: queued while the link isn't ready, re-queued when the
 * socket turns out to be dead, flushed on the next `ready`. One sent with its [reqId]
 * can be taken back while it's queued ([withdraw]).
 */
internal fun LpmClient.send(text: String, reqId: String? = null) {
    demoServer?.let { return it.receive(text) }
    val frame = PendingSends.Frame(text, reqId)
    if (socket == null || state != LpmClient.State.Ready) return enqueue(frame)
    transmit(frame, requeueOnFailure = true)
}

/** Whether the request [reqId] still waits on the phone for the link. */
internal fun LpmClient.isQueued(reqId: String): Boolean = reqId in pendingSends

/** Takes the request [reqId] back, if it still waits on the phone for the link. */
internal fun LpmClient.withdraw(reqId: String) = pendingSends.remove(reqId)

/** Fire-and-forget live traffic (keystrokes, resizes, sub/unsub): never replayed. */
internal fun LpmClient.sendLive(text: String) {
    demoServer?.let { return it.receive(text) }
    if (socket == null || state != LpmClient.State.Ready) return
    transmit(PendingSends.Frame(text), requeueOnFailure = false)
}

/** Bytes sent and still waiting to leave the phone. */
internal val LpmClient.backlog: Long get() = socket?.backlog ?: 0

internal fun LpmClient.transmit(frame: PendingSends.Frame, requeueOnFailure: Boolean) {
    demoServer?.let { return it.receive(frame.text) }
    val s = socket
    if (s == null) {
        if (requeueOnFailure) enqueue(frame)
        return
    }
    if (s.send(frame.text)) return
    post {
        if (requeueOnFailure) enqueue(frame)
        if (s === socket) transientFailure(IOException("send failed"))
    }
}

private fun LpmClient.enqueue(frame: PendingSends.Frame) {
    if (wantConnected) pendingSends.add(frame)
}

internal fun LpmClient.flushPending() {
    if (state != LpmClient.State.Ready || pendingSends.isEmpty) return
    pendingSends.drain().forEach { transmit(it, requeueOnFailure = true) }
}
