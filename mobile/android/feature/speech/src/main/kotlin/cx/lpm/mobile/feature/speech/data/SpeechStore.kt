package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.core.data.prefs.setSpeechRate
import cx.lpm.mobile.core.data.prefs.speechPrefs
import cx.lpm.mobile.feature.speech.data.SpeechState.Mode
import cx.lpm.mobile.feature.speech.engine.AudioSession
import cx.lpm.mobile.feature.speech.engine.ClipPlayer
import cx.lpm.mobile.feature.speech.engine.SpeechEngine
import cx.lpm.mobile.feature.speech.engine.Utterance
import cx.lpm.mobile.feature.speech.playback.NowPlaying
import cx.lpm.mobile.feature.speech.playback.NowPlayingInfo
import cx.lpm.mobile.feature.speech.text.SpeechMarks
import cx.lpm.mobile.feature.speech.text.SpeechText
import java.util.Base64
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * Reads an automation result aloud (iOS `SpeechStore`). App-wide rather than in a
 * screen, so playback survives leaving the chat — the point of the feature is
 * listening to a digest with the screen off.
 *
 * Text is spoken one segment at a time: that is what gives progress to report and
 * lets skip jump by sentence. The phone's voice has no timeline, so skip moves
 * between segments and progress counts characters spoken; it has no pause either,
 * so pausing stops and resuming starts again at the word it was on. The Mac's clip
 * ([ClipPlayer]) has a real timeline instead.
 */
@Singleton
class SpeechStore @Inject constructor(
    private val engine: SpeechEngine,
    private val clips: ClipPlayer.Factory,
    private val audio: AudioSession,
    private val nowPlaying: NowPlaying,
    private val prefs: AppPreferences,
    dictation: DictationStore,
    @param:ApplicationScope private val scope: CoroutineScope
) : SpeechEngine.Listener,
    AudioSession.Listener {
    private val mutableState = MutableStateFlow(SpeechState(rate = prefs.speechPrefs.rate))
    val state: StateFlow<SpeechState> = mutableState.asStateFlow()

    private var clip: ClipPlayer? = null
    private var reading: SpeechReading? = null
    private var marks: SpeechMarks? = null
    private var pendingReqId: String? = null

    /** Where the clip still rendering starts once it comes: a sentence tapped meanwhile. */
    private var pendingStart: Int? = null
    private val progress = SegmentProgress()
    private val ticker = Ticker(scope, TICK_MS, ::tick)

    /**
     * Bumped on every stop or restart. Callbacks for a superseded run carry an old
     * generation and are ignored, so a cancel never clobbers the run that replaced it.
     */
    private var generation = 0
    private val utterances = mutableMapOf<String, Int>()

    /** The readings being played one after another, if any. */
    internal var run: SpeechRun? = null

    /** Quiet until a dictation is over. */
    private var held = false

    /** The in-flight Settings voice sample, which belongs to no reading session. */
    private var previewId: String? = null

    init {
        engine.listener = this
        audio.listener = this
        dictation.onMicrophone = ::quiet
    }

    /**
     * Start reading [markdown], or stop if this source is already being read.
     * [requestSpeech] sends the Mac engine's synthesis request to the source's Mac.
     */
    fun toggle(
        sourceId: String,
        title: String,
        subtitle: String,
        markdown: String,
        requestSpeech: (reqId: String, text: String) -> Unit
    ): ReadAloudResult {
        run?.onSpeechTaken()
        if (state.value.sourceId == sourceId && state.value.isActive) {
            stop()
            return ReadAloudResult.Stopped
        }
        val segments = SpeechText.segments(markdown)
        if (segments.isEmpty()) return ReadAloudResult.NothingToRead
        read(
            SpeechReading(sourceId, title, subtitle, segments, SpeechMarks(markdown, segments)),
            requestSpeech = requestSpeech
        )
        return ReadAloudResult.Started
    }

    /**
     * Read [reading] from segment [from], in the voice Settings names or, with [onPhone],
     * the phone's own.
     */
    internal fun read(
        reading: SpeechReading,
        from: Int = 0,
        onPhone: Boolean = false,
        requestSpeech: (reqId: String, text: String) -> Unit = { _, _ -> }
    ) {
        stop()
        val prefs = prefs.speechPrefs
        val segments = reading.segments
        progress.reset(segments)
        this.reading = reading
        marks = reading.marks
        // Settings can have moved the speed since the last reading.
        mutableState.update {
            it.copy(
                rate = prefs.rate,
                title = reading.title,
                subtitle = reading.subtitle,
                sourceId = reading.sourceId,
                segmentCount = segments.size,
                segmentStarts = progress.segmentStarts,
                following = true
            )
        }

        if (prefs.engine == SpeechPrefs.ENGINE_MAC && !onPhone) {
            // The Mac renders the whole document in one clip, so nothing reports
            // per-word timing. The segments still map a playback position back to a
            // block by character offset — approximate, but rarely off by a paragraph.
            val reqId = UUID.randomUUID().toString()
            pendingReqId = reqId
            pendingStart = from.takeIf { it > 0 }
            // Marked while the Mac renders, so the reply shows where it starts.
            mutableState.update { it.copy(isLoading = true, mode = Mode.Speaking).heard(from) }
            updateNowPlaying()
            requestSpeech(reqId, segments.joinToString(" ") { it.text })
            return
        }
        audio.activate()
        speak(from = from)
        ticker.start()
    }

    /**
     * Speak a short sample so a voice can be auditioned before it is chosen. Outside
     * the reading state machine, so the reader bar doesn't flash up for it.
     */
    fun preview(voiceId: String) {
        run?.onSpeechTaken()
        stop()
        val id = "preview-${++generation}"
        previewId = id
        audio.activate()
        engine.speak(
            listOf(Utterance(id, PREVIEW_TEXT, voiceId, utteranceRate(prefs.speechPrefs.rate)))
        )
    }

    /** The Mac's answer to a request; replies to a superseded one are dropped. */
    fun receiveSpeech(reqId: String, audio: String?, error: String?) {
        if (reqId != pendingReqId) return
        pendingReqId = null
        mutableState.update { it.copy(isLoading = false) }
        val data = audio?.let { runCatching { Base64.getDecoder().decode(it) }.getOrNull() }
        if (data == null) {
            fail(error?.let(SpeechError::Mac) ?: SpeechError.Synthesis)
            return
        }
        lateinit var player: ClipPlayer
        player = clips.create(onFinish = { if (clip === player) ended() })
        if (!player.load(data, prefs.speechPrefs.rate)) {
            fail(SpeechError.Playback)
            return
        }
        if (!held) this.audio.activate()
        clip = player
        mutableState.update { it.copy(duration = player.duration) }
        pendingStart?.let { player.seekTo(progress.startShare(it) * player.duration) }
        pendingStart = null
        if (!held) player.play()
        mutableState.update { it.copy(mode = if (held) Mode.Paused else Mode.Speaking) }
        ticker.start()
        refreshClipProgress()
        updateNowPlaying()
    }

    fun stop() {
        generation++
        held = false
        utterances.clear()
        previewId = null
        ticker.stop()
        engine.stop()
        clip?.stop()
        clip = null
        pendingReqId = null
        pendingStart = null
        progress.reset(emptyList())
        reading = null
        marks = null
        mutableState.update { SpeechState(rate = it.rate, error = it.error) }
        // A run keeps the audio and the media controls between readings.
        if (run == null) release()
    }

    /** Hands back the audio and takes the media controls down. */
    internal fun release() {
        nowPlaying.clear()
        audio.deactivate()
    }

    /** The voice got to the end. */
    private fun ended() {
        stop()
        run?.onSpeechEnded()
    }

    /** What's pressed on the lock screen, the notification or headphones. */
    fun remote(command: SpeechRemote) {
        run?.let { return it.remote(command) }
        when (command) {
            SpeechRemote.Play -> resume()
            SpeechRemote.Pause -> pause()
            SpeechRemote.Toggle -> togglePause()
            SpeechRemote.Stop -> stop()
            SpeechRemote.Next -> skip(1)
            SpeechRemote.Previous -> skip(-1)
        }
    }

    fun togglePause() {
        when (state.value.mode) {
            Mode.Speaking -> pause()
            Mode.Paused -> resume()
            Mode.Idle -> Unit
        }
    }

    /**
     * Move by whole segments; a clip moves by 15 seconds. Going back mid-sentence
     * restarts the current one first, which is what "previous" means everywhere else.
     */
    fun skip(delta: Int) {
        clip?.let {
            it.seekBy(delta * SKIP_SECONDS)
            refreshClipProgress()
            return
        }
        if (!state.value.isActive || progress.isEmpty || pendingReqId != null) return
        var target = progress.index + delta
        if (delta < 0 && state.value.elapsed - progress.elapsedAtSegmentStart > RESTART_SECONDS) {
            target = progress.index
        }
        restart(from = target.coerceIn(0, progress.lastIndex))
    }

    /** Read on from a tap at [offset] in block [block]'s words, in the message being read. */
    fun jump(block: Int, offset: Int) {
        if (!state.value.isActive) return
        val target = marks?.segment(block, offset) ?: return
        follow()
        val player = clip
        when {
            pendingReqId != null -> {
                pendingStart = target
                mutableState.update { it.heard(target) }
            }

            player != null -> {
                player.seekTo(progress.startShare(target) * player.duration)
                if (state.value.mode == Mode.Paused) resume()
                refreshClipProgress()
            }

            else -> restart(from = target)
        }
    }

    /** Bring what's being read back into view, and keep it there. */
    fun follow() = mutableState.update {
        it.copy(following = true, followRequest = it.followRequest + 1)
    }

    /** The reader scrolled away from what's being read: leave them there. */
    fun stopFollowing() = mutableState.update { it.copy(following = false) }

    /** Scrub to a position; only a clip has one. */
    fun seek(seconds: Double) {
        val player = clip ?: return
        player.seekTo(seconds)
        refreshClipProgress()
    }

    fun setRate(rate: Double) {
        prefs.setSpeechRate(rate)
        mutableState.update { it.copy(rate = rate) }
        if (!state.value.isActive) return
        // A clip changes speed in place; the voice fixes its rate per utterance, so
        // it re-queues from the current segment. A clip still rendering picks the new
        // speed up when it loads.
        clip?.let {
            it.setRate(rate)
            return
        }
        if (pendingReqId == null) restart(from = progress.index)
    }

    /**
     * Read with [engine] from now on. A message being read goes on in it from the
     * sentence being heard; Catch up takes it from its next reading.
     */
    fun useEngine(engine: String, requestSpeech: (reqId: String, text: String) -> Unit) {
        if (engine == prefs.speechPrefs.engine) return
        prefs.setSpeechEngine(engine)
        val now = reading?.takeIf { state.value.isActive && run == null } ?: return
        read(now, from = state.value.segment ?: 0, requestSpeech = requestSpeech)
    }

    fun dismissError() = mutableState.update { it.copy(error = null) }

    fun pause() {
        if (state.value.mode != Mode.Speaking) return
        val player = clip
        if (player != null) {
            player.pause()
        } else {
            generation++
            utterances.clear()
            engine.stop()
        }
        ticker.stop()
        mutableState.update { it.copy(mode = Mode.Paused) }
        updateNowPlaying()
    }

    /**
     * Quiet while the microphone is open, which would hear it, and on again after,
     * unless it was stopped or already paused.
     */
    private fun quiet(on: Boolean) {
        if (on) {
            if (previewId != null) stop()
            if (state.value.mode != Mode.Speaking) return
            if (pendingReqId == null) pause()
            held = true
        } else if (held) {
            held = false
            resume()
        }
    }

    fun resume() {
        if (state.value.mode != Mode.Paused || held) return
        audio.activate()
        val player = clip
        when {
            player != null -> player.play()
            pendingReqId == null -> speak(from = progress.index, offset = progress.wordStart)
        }
        mutableState.update { it.copy(mode = Mode.Speaking) }
        ticker.start()
        updateNowPlaying()
    }

    /** Speak from [from] again, playing if paused. */
    private fun restart(from: Int) {
        speak(from)
        ticker.start()
    }

    /**
     * Queue every remaining segment at once and let the engine run them back to back;
     * a jump re-queues from the new position. [offset] resumes inside the first one.
     */
    private fun speak(from: Int, offset: Int = 0) {
        generation++
        utterances.clear()
        progress.start(from, offset, state.value.elapsed)
        publishProgress()
        if (held) return
        val prefs = prefs.speechPrefs
        val rate = utteranceRate(prefs.rate)
        val queue = (from..progress.lastIndex).map { i ->
            val segment = progress.segments[i]
            val text = if (i == from) segment.text.substring(progress.offset) else segment.text
            Utterance("s$generation-$i", text, prefs.voiceId, rate, segment.pauseMs).also {
                utterances[it.id] = i
            }
        }
        engine.speak(queue)
        mutableState.update { it.copy(mode = Mode.Speaking) }
        updateNowPlaying()
    }

    private fun tick() {
        if (state.value.mode != Mode.Speaking) return
        if (clip != null) {
            refreshClipProgress()
        } else {
            mutableState.update { it.copy(elapsed = it.elapsed + TICK_MS / 1000.0) }
        }
    }

    private fun refreshClipProgress() {
        val player = clip ?: return
        val duration = player.duration
        val fraction = if (duration > 0) minOf(1.0, player.currentTime / duration) else 0.0
        mutableState.update {
            it.copy(elapsed = player.currentTime, duration = duration, progress = fraction)
                .heard(progress.segmentAt(fraction))
        }
    }

    private fun publishProgress() = mutableState.update {
        it.copy(progress = progress.fraction).heard(progress.index, progress.word)
    }

    private fun SpeechState.heard(segment: Int?, word: IntRange? = null): SpeechState =
        heard(this@SpeechStore.progress.segments, marks, segment, word)

    private fun fail(error: SpeechError) {
        stop()
        if (run?.onSpeechFailed(error) == true) return
        mutableState.update { it.copy(error = error) }
    }

    private fun updateNowPlaying() {
        val s = state.value
        showNowPlaying(s.title, s.subtitle, playing = s.mode == Mode.Speaking)
    }

    internal fun showNowPlaying(title: String, subtitle: String, playing: Boolean) =
        nowPlaying.update(
            NowPlayingInfo(
                title = title,
                subtitle = subtitle,
                playing = playing,
                seekable = state.value.canSeek,
                replies = run != null,
                resumes = !playing && audio.resumesOnItsOwn
            )
        )

    // Engine callbacks

    override fun onStart(utteranceId: String) {
        val index = utterances[utteranceId] ?: return
        progress.started(index, state.value.elapsed)
        publishProgress()
    }

    override fun onRange(utteranceId: String, start: Int, end: Int) {
        val index = utterances[utteranceId] ?: return
        progress.spoke(index, start, end)
        publishProgress()
    }

    override fun onDone(utteranceId: String) {
        if (utteranceId == previewId) {
            previewId = null
            if (!state.value.isActive) audio.deactivate()
            return
        }
        if (utterances[utteranceId] == progress.lastIndex) ended()
    }

    override fun onUnavailable() {
        if (state.value.isActive) fail(SpeechError.Synthesis) else stop()
    }

    // Audio session callbacks

    override fun onInterruptionBegan() {
        pause()
        run?.onSpeechInterrupted()
    }

    override fun onInterruptionEnded() = resume()

    override fun onRouteLost() {
        pause()
        run?.onSpeechInterrupted()
    }
}

private const val PREVIEW_TEXT = "This is how your automation replies will sound."
private const val TICK_MS = 500L
private const val SKIP_SECONDS = 15.0
private const val RESTART_SECONDS = 3.0

/** The phone's normal rate is 1, as iOS's default rate is its normal one. */
private fun utteranceRate(multiplier: Double): Float = multiplier.toFloat()
