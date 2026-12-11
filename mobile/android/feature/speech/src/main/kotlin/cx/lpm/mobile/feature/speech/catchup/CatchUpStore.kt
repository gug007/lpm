package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.dictation.plusDictated
import cx.lpm.mobile.core.data.push.AgentAnswers
import cx.lpm.mobile.feature.speech.data.SpeechError
import cx.lpm.mobile.feature.speech.data.SpeechReading
import cx.lpm.mobile.feature.speech.data.SpeechRemote
import cx.lpm.mobile.feature.speech.data.SpeechRun
import cx.lpm.mobile.feature.speech.data.SpeechStore
import cx.lpm.mobile.feature.speech.text.SpeechSegment
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Catch up (iOS `CatchUpStore`): the unread replies read aloud one after another, with a
 * reply by voice to any of them. App-wide, so it goes on behind the lock screen; closing
 * its sheet ends it.
 *
 * After each reply there's a moment in which play, on headphones or the lock screen,
 * starts a voice reply instead. It ends once the talking does, and its words are read
 * back, then sent unless play is pressed again. Where the microphone can't open behind the
 * lock screen, the voice asks for lpm to be opened, and listens once it is.
 */
@Singleton
class CatchUpStore @Inject constructor(
    private val speech: SpeechStore,
    private val dictation: DictationStore,
    private val answers: AgentAnswers,
    private val around: CatchUpSurroundings,
    private val words: CatchUpWords,
    @param:ApplicationScope private val scope: CoroutineScope
) : SpeechRun {
    private val mutableState = MutableStateFlow(CatchUpState())
    val state: StateFlow<CatchUpState> = mutableState.asStateFlow()

    private var source: CatchUpSource? = null
    private var server: String? = null
    private var inbox: CatchUpInbox? = null

    /** What follows a cue, in place of the reply's end. */
    private var afterCue: (() -> Unit)? = null
    private var timer: Job? = null

    /** The reply under way was started with a button away from the screen. */
    private var handsFree = false
    private var replyOnOpen = false

    /** The run waits for play, which then goes on rather than starting a reply. */
    private var halted = false
    private var saidHow = false
    private var macVoiceFailed = false

    /** Where in the reading a voice reply cut in; null once it was read to the end. */
    private var leftAt: Int? = null

    private val s: CatchUpState get() = state.value

    // The run

    /** Reads [items], the unread replies of [source]'s Mac. */
    fun start(source: CatchUpSource, items: List<CatchUpItem>) {
        if (items.isEmpty()) return
        close()
        this.source = source
        server = source.server
        saidHow = false
        macVoiceFailed = false
        speech.run = this
        mutableState.value = CatchUpState(open = true, items = items, canReply = server != null)
        inbox = CatchUpInbox(source, scope)
        read(0)
    }

    fun close() {
        if (!s.open) return
        mutableState.value = CatchUpState()
        settle()
        inbox?.close()
        inbox = null
        dictation.abandon(OWNER)
        speech.run = null
        speech.stop()
        source = null
    }

    /** Play and pause, on the sheet. */
    fun togglePlay() {
        when (s.phase) {
            CatchUpPhase.Reading -> speech.togglePause()
            CatchUpPhase.Gap -> next()
            CatchUpPhase.Finished -> replay()
            else -> Unit
        }
    }

    /** On to the next reply; this one stays unread. */
    fun skip() {
        dictation.abandon(OWNER)
        next()
    }

    /** This reply from its start, or the one before it when it has only just started. */
    fun replay() {
        dictation.abandon(OWNER)
        val justStarted = s.phase == CatchUpPhase.Reading &&
            speech.state.value.elapsed < RESTART_SECONDS
        read(if (justStarted) maxOf(0, s.index - 1) else s.index)
    }

    private fun read(index: Int, from: Int = 0) {
        val item = s.items.getOrNull(index) ?: return
        val source = source ?: return
        settle()
        mutableState.update {
            it.copy(phase = CatchUpPhase.Reading, index = index, draft = "", failure = null)
        }
        val opening = SpeechSegment(0, OWN_BLOCK, words.opening(item), OPENING_PAUSE_MS)
        speech.read(
            SpeechReading(
                sourceId = "$OWNER:${item.id}",
                title = item.title,
                subtitle = place(),
                segments = listOf(opening) + item.sentences
            ),
            from = from,
            onPhone = macVoiceFailed || !source.connected,
            requestSpeech = source::requestSpeech
        )
        if (!speech.state.value.isLoading) return
        after(MAC_VOICE_MS) {
            if (speech.state.value.isLoading) onSpeechFailed(SpeechError.Synthesis)
        }
    }

    private fun place(): String = words.place(s.index, s.items.size)

    private fun next() {
        settle()
        // Takes in the replies that came meanwhile, and drops those read somewhere else.
        inbox?.unread?.let { now ->
            mutableState.update { it.copy(items = CatchUpState.queue(it.items, it.index, now)) }
        }
        if (s.index + 1 < s.items.size) read(s.index + 1) else finish()
    }

    private fun finish() {
        mutableState.update { it.copy(phase = CatchUpPhase.Finished) }
        cue(words.allDone) { speech.release() }
    }

    private fun settle() {
        timer?.cancel()
        timer = null
        afterCue = null
        replyOnOpen = false
        halted = false
    }

    private fun after(delayMs: Long, run: () -> Unit) {
        timer?.cancel()
        timer = scope.launch {
            delay(delayMs)
            run()
        }
    }

    /** Says something of Catch up's own, in the phone's voice, then goes on. */
    private fun cue(text: String, then: () -> Unit) {
        speech.read(
            SpeechReading(
                sourceId = "$OWNER-cue",
                title = s.current?.title.orEmpty(),
                subtitle = place(),
                segments = listOf(SpeechSegment(0, OWN_BLOCK, text, 0))
            ),
            onPhone = true
        )
        afterCue = then
    }

    // The voice

    override fun onSpeechEnded() {
        afterCue?.let { then ->
            afterCue = null
            return then()
        }
        val item = s.current ?: return
        if (s.phase != CatchUpPhase.Reading) return
        if (item.sentences.isNotEmpty() || item.hadProblem) noteHeard(item)
        leftAt = null
        mutableState.update { it.copy(phase = CatchUpPhase.Gap) }
        val pressed = s.canReply && (around.away || around.headphones)
        if (!pressed || saidHow) return wait(pressed)
        saidHow = true
        cue(words.replyHow) { wait(true) }
    }

    private fun wait(pressed: Boolean) {
        speech.showNowPlaying(s.current?.title.orEmpty(), place(), playing = false)
        after(if (pressed) PRESS_GAP_MS else SHORT_GAP_MS, ::next)
    }

    /** The Mac couldn't make the audio: the phone's voice reads on. Without one, it ends. */
    override fun onSpeechFailed(error: SpeechError): Boolean {
        if (!macVoiceFailed && s.phase == CatchUpPhase.Reading) {
            macVoiceFailed = true
            read(s.index)
        } else {
            val source = source
            close()
            source?.showError(words.noVoice)
        }
        return true
    }

    override fun onSpeechTaken() = close()

    override fun onSpeechInterrupted() {
        if (s.phase != CatchUpPhase.Gap) return
        settle()
        halted = true
    }

    override fun remote(command: SpeechRemote) {
        if (command == SpeechRemote.Stop) return close()
        when (s.phase) {
            CatchUpPhase.Sending, CatchUpPhase.Finished -> return
            else -> Unit
        }
        when (command) {
            SpeechRemote.Next -> skip()
            SpeechRemote.Previous -> replay()
            else -> play(command)
        }
    }

    private fun play(command: SpeechRemote) {
        when (s.phase) {
            CatchUpPhase.Reading -> when (command) {
                SpeechRemote.Play -> speech.resume()
                SpeechRemote.Pause -> speech.pause()
                else -> speech.togglePause()
            }

            CatchUpPhase.Gap -> if (halted) next() else reply(handsFree = true)

            CatchUpPhase.Listening -> dictation.stop()

            // Pressed while the words are read back: they aren't sent.
            CatchUpPhase.Reviewing -> if (handsFree) {
                speech.stop()
                settle()
                giveUp(words.canceled)
            }

            else -> Unit
        }
    }

    // A reply by voice

    fun reply(handsFree: Boolean = false) {
        val source = source ?: return
        val item = s.current ?: return
        if (!s.canReply) return
        if (s.phase == CatchUpPhase.Reading) leftAt = speech.state.value.segment
        settle()
        this.handsFree = handsFree
        mutableState.update { it.copy(failure = null) }
        if (around.away && !around.mayListenAway) return askToOpen()
        mutableState.update { it.copy(phase = CatchUpPhase.Listening) }
        speech.stop()
        speech.showNowPlaying(words.replyingTo(item.title), place(), playing = true)
        dictation.start(OWNER, source.session, failed = ::failed, insert = ::took)
        when {
            dictation.state.value.isActive(OWNER) -> if (handsFree) stopWhenQuiet()

            s.phase == CatchUpPhase.Listening && dictation.state.value.failure(OWNER) == null ->
                cancelReply()
        }
    }

    private fun stopWhenQuiet() {
        timer?.cancel()
        timer = scope.launch { dictation.stopWhenQuiet(OWNER) }
    }

    private fun failed(failure: DictationFailure) {
        if (!handsFree) return
        dictation.abandon(OWNER)
        if (around.away && failure != DictationFailure.NoSpeech) {
            askToOpen()
        } else {
            giveUp(words.failure(failure))
        }
    }

    private fun askToOpen() {
        mutableState.update { it.copy(phase = CatchUpPhase.Gap) }
        halted = true
        cue(words.openToReply) {
            replyOnOpen = true
            speech.showNowPlaying(words.openToReplyTitle, place(), playing = false)
        }
    }

    /** No reply after all: says why, and leaves the moment in which play starts another. */
    private fun giveUp(why: String) {
        mutableState.update { it.copy(phase = CatchUpPhase.Gap, draft = "") }
        cue(why) { wait(true) }
    }

    /** The app is on screen again: whether a reply was asked for from behind the lock screen. */
    fun takeReplyOnOpen(): Boolean {
        val asked = replyOnOpen && s.phase == CatchUpPhase.Gap
        replyOnOpen = false
        return asked
    }

    /** The app left the screen: a take started there ends, as in any field. */
    fun leftScreen() {
        if (!handsFree && s.phase == CatchUpPhase.Listening) dictation.stop()
    }

    private fun took(text: String) {
        if (s.phase != CatchUpPhase.Listening) return
        mutableState.update { it.copy(draft = it.draft.plusDictated(text)) }
        if (handsFree && !s.hasDraft) return giveUp(words.noSpeech)
        mutableState.update { it.copy(phase = CatchUpPhase.Reviewing) }
        if (handsFree) cue(words.heard(s.draft)) { send() }
    }

    fun setDraft(draft: String) = mutableState.update { it.copy(draft = draft) }

    fun send() {
        val item = s.current ?: return
        val server = server ?: return
        if (!s.hasDraft || s.phase != CatchUpPhase.Reviewing) return
        speech.stop()
        settle()
        mutableState.update { it.copy(phase = CatchUpPhase.Sending, failure = null) }
        val answer = item.answer(server, s.draft)
        scope.launch {
            val reason = words.reason(answers.send(answer))
            if (s.phase != CatchUpPhase.Sending || s.current?.id != item.id) return@launch
            if (reason == null) sent(item) else notSent(reason)
        }
    }

    private fun sent(item: CatchUpItem) {
        noteHeard(item)
        mutableState.update { it.copy(phase = CatchUpPhase.Gap) }
        if (handsFree) cue(words.sent, ::next) else next()
    }

    private fun notSent(reason: String) {
        mutableState.update {
            it.copy(phase = CatchUpPhase.Reviewing, failure = words.notSent(reason))
        }
        if (handsFree) cue(words.notSentSpoken(reason)) {}
        handsFree = false
    }

    /** Drops the take, or the notice of one that never started; words kept stay to be sent. */
    fun cancelTake() {
        dictation.abandon(OWNER)
        if (s.phase != CatchUpPhase.Listening) return
        if (s.hasDraft) {
            mutableState.update { it.copy(phase = CatchUpPhase.Reviewing) }
        } else {
            cancelReply()
        }
    }

    /** Back to the reading, from where the reply cut in, or on to the next one. */
    fun cancelReply() {
        dictation.abandon(OWNER)
        leftAt?.let { read(s.index, from = it) } ?: next()
    }

    private fun noteHeard(item: CatchUpItem) {
        if (item.id in s.heard) return
        mutableState.update { it.copy(heard = it.heard + item.id) }
        inbox?.heard(item)
    }

    companion object {
        const val OWNER = "catch-up"

        /** Catch up's own words are in no block of the reply. */
        private const val OWN_BLOCK = -1
        private const val OPENING_PAUSE_MS = 400L
        private const val RESTART_SECONDS = 3.0

        /** Long enough to press play in, where that starts a reply. */
        private const val PRESS_GAP_MS = 4_000L
        private const val SHORT_GAP_MS = 1_200L

        /** How long the Mac has to make a reply's audio before the phone's voice reads it. */
        private const val MAC_VOICE_MS = 20_000L
    }
}
