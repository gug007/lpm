package cx.lpm.mobile.core.data.dictation

import cx.lpm.mobile.core.model.DictationEvent
import cx.lpm.mobile.core.protocol.Wire
import java.util.Base64
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Past Stop the Mac is silent while it transcribes, and a long take on a slow model
// takes minutes. This only ends a wait for an answer that was lost.
private const val ANSWER_TIMEOUT_MS = 300_000L

// How long a stopped take waits for the link before it's the user's to send again.
private const val LINK_TIMEOUT_MS = 30_000L

// A Mac that hasn't noticed the old link drop still has the take that was on it, and
// VoiceToText takes one at a time. It gives a silent phone 90 seconds.
private const val BUSY_TIMEOUT_MS = 100_000L
private const val BUSY_PAUSE_MS = 3_000L

// What the socket holds at once. The rest waits here, so a slow link never has a long
// take queued ahead of the pings that prove it's alive.
private const val MAX_BACKLOG_BYTES = 128 * 1024L
private const val BACKLOG_PAUSE_MS = 50L

// Two seconds: with less than this at stake, talking again is the quicker way.
private const val WORTH_KEEPING = 20

/** The Mac's end of a take: [send] a frame, and the bytes still waiting to leave. */
internal class DictationWire(val send: (String) -> Unit, val backlog: () -> Long)

/**
 * A take in the Mac's own VoiceToText: the phone streams what it hears and the model
 * picked there turns it into text, as it does for the desktop's mic. [post] runs a
 * block later on the main thread, never inline, which is what keeps Stop behind the
 * audio already on its way there. [hint] tells the Mac what the take is for.
 *
 * A dropped link cancels the take on the Mac, so the phone keeps all of it until the
 * words are in: the mic stays open through the drop, and once the link is back the Mac
 * gets the take again from the start.
 */
internal class ComputerDictationEngine(
    private var wire: DictationWire,
    private val post: (() -> Unit) -> Unit,
    private val scope: CoroutineScope,
    private val microphone: DictationMicrophone,
    private val hint: String? = null,
    private val now: () -> Long = ::dictationNow
) : DictationEngine {
    // The take's name on the Mac, a new one each time it's sent.
    private var id = ""
    private var audio = mutableListOf<ByteArray>()
    private var sent = 0
    private var linked = true

    // The Mac has the take under `id` and is taking its audio.
    private var streaming = false
    private var stopping = false

    // All the take's audio is in `audio`.
    private var ended = false

    // Set once the take is sent again.
    private var busyUntil: Long? = null
    private val resent: Boolean get() = busyUntil != null

    private var words = ""

    // How much of `audio` had gone out when `words` came back.
    private var heardThrough = 0
    private var heard: ((String) -> Unit)? = null
    private var finished: ((DictationResult) -> Unit)? = null
    private var watchdog: Job? = null
    private var pause: Job? = null

    override val canResend: Boolean get() = finished == null && audio.isNotEmpty()

    override fun start(
        meter: DictationMeter,
        heard: (String) -> Unit,
        finished: (DictationResult) -> Unit
    ): DictationFailure? {
        begin()
        val opened = microphone.open(meter) { pcm -> post { keep(pcm) } }
        if (!opened) {
            streaming = false
            wire.send(Wire.dictateCancel(id))
            return DictationFailure.Unavailable
        }
        this.heard = heard
        this.finished = finished
        return null
    }

    override fun stop() {
        if (finished == null || stopping) return
        stopping = true
        microphone.close()
        post {
            if (finished != null) {
                ended = true
                pump()
            }
        }
        armWatchdog()
    }

    override fun cancel() {
        dropAudio()
        if (finished == null) return
        close()
        wire.send(Wire.dictateCancel(id))
    }

    override fun resend(heard: (String) -> Unit, finished: (DictationResult) -> Unit) {
        if (this.finished != null) return
        this.heard = heard
        this.finished = finished
        stopping = true
        ended = true
        when {
            audio.isEmpty() -> finish(failed(LINK_LOST))
            linked -> startOver()
            else -> armWatchdog()
        }
    }

    fun apply(event: DictationEvent) {
        if (event.id != id || finished == null) return
        armWatchdog()
        when (event.kind) {
            "started" -> if (resent) {
                streaming = true
                pump()
            }

            "partial" -> hear(event.text)

            "transcript" -> finish(DictationResult.Words(event.text))

            "error" -> if (event.code == "busy" && busyUntil?.let { now() < it } == true) {
                after(BUSY_PAUSE_MS, ::begin)
            } else {
                finish(DictationResult.Failed(event.failure))
            }
        }
    }

    /** The Mac cancels the take when the socket closes. The phone goes on listening. */
    fun linkLost() {
        linked = false
        streaming = false
        pause?.cancel()
        armWatchdog()
    }

    fun linkReady(wire: DictationWire) {
        this.wire = wire
        linked = true
        if (finished != null) startOver()
    }

    /** The phone went to another Mac, which has no part in this take. */
    fun macLeft() {
        dropAudio()
        finish(failed(LINK_LOST))
    }

    // MARK: sending

    // A first take streams while the Mac's model loads. One sent again waits to hear it
    // has started, since a busy Mac would throw the audio away.
    private fun begin() {
        id = UUID.randomUUID().toString()
        sent = 0
        streaming = !resent
        wire.send(Wire.dictateStart(id, hint))
        armWatchdog()
        pump()
    }

    private fun startOver() {
        busyUntil = now() + BUSY_TIMEOUT_MS
        begin()
    }

    private fun keep(pcm: ByteArray) {
        if (finished == null || ended) return
        audio += pcm
        pump()
    }

    private fun pump() {
        if (!streaming) return
        while (sent < audio.size) {
            if (wire.backlog() >= MAX_BACKLOG_BYTES) {
                armWatchdog()
                return after(BACKLOG_PAUSE_MS, ::pump)
            }
            wire.send(Wire.dictateAudio(id, Base64.getEncoder().encodeToString(audio[sent])))
            sent += 1
        }
        if (ended) {
            streaming = false
            wire.send(Wire.dictateStop(id))
        }
    }

    private fun after(millis: Long, block: () -> Unit) {
        pause?.cancel()
        pause = scope.launch {
            delay(millis)
            block()
        }
    }

    // MARK: ending

    // A live model hearing the take again starts from nothing: what it showed before
    // stays up until it has caught up.
    private fun hear(text: String) {
        if (resent && text.length < words.length) return
        words = text
        heardThrough = maxOf(heardThrough, sent)
        heard?.invoke(words)
    }

    private fun finish(result: DictationResult) {
        val done = finished ?: return
        close()
        if (result !is DictationResult.Failed) {
            dropAudio()
            return done(result)
        }
        // Words a live model already showed are better kept than lost to a failure,
        // unless there's much more to the take than they cover.
        val unheard = when {
            result.failure == DictationFailure.NoSpeech -> 0
            words.isEmpty() -> audio.size
            else -> audio.size - heardThrough
        }
        if (unheard >= WORTH_KEEPING) return done(result)
        dropAudio()
        done(if (words.isEmpty()) result else DictationResult.Words(words))
    }

    private fun close() {
        finished = null
        heard = null
        streaming = false
        watchdog?.cancel()
        pause?.cancel()
        microphone.close()
    }

    private fun dropAudio() {
        audio = mutableListOf()
    }

    // Only a stopped take is waited on: while the mic is open, the take is the user's.
    private fun armWatchdog() {
        if (!stopping || finished == null) return
        val wait = if (linked) ANSWER_TIMEOUT_MS else LINK_TIMEOUT_MS
        val reason = if (linked) NO_ANSWER else LINK_LOST
        watchdog?.cancel()
        watchdog = scope.launch {
            delay(wait)
            finish(failed(reason))
        }
    }

    private fun failed(message: String) = DictationResult.Failed(DictationFailure.Computer(message))

    private val DictationEvent.failure: DictationFailure
        get() = if (code == "too_short" || code == "no_speech") {
            DictationFailure.NoSpeech
        } else {
            DictationFailure.Computer(message)
        }

    private companion object {
        const val LINK_LOST = "Lost the connection to your Mac."
        const val NO_ANSWER = "Your Mac didn't send the words back."
    }
}
