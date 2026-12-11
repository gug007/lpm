package cx.lpm.mobile.feature.speech.catchup

import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.dictation.DictationEngine
import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.dictation.DictationMeter
import cx.lpm.mobile.core.data.dictation.DictationResult
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.push.AgentAnswers
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.speech.SpeechFixture
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.TestScope

internal fun item(
    terminal: String,
    at: Long = 5_000,
    state: AgentState = AgentState.Done,
    text: String? = "All 23 tests pass."
) = CatchUpItem(
    AgentReply(
        project = "storefront",
        row = ProjectAgentRow(
            id = "claude_code_$terminal",
            state = state,
            title = "Fix CI $terminal",
            provider = "Claude Code",
            terminalId = terminal,
            since = 1_000,
            until = at,
            keys = listOf("claude_code_$terminal")
        ),
        text = text
    ),
    ts = at
)

internal class FakeCatchUpSource(items: List<CatchUpItem>) : CatchUpSource {
    override val session: SessionKey = SessionKey.Live
    override val unread = MutableStateFlow<List<CatchUpItem>?>(items)
    override var server: String? = "srv-1"
    override var connected = true
    val requests = mutableListOf<Pair<String, String>>()
    val read = mutableListOf<String>()
    var error: String? = null

    override fun requestSpeech(reqId: String, text: String) {
        requests += reqId to text
    }

    override fun markRead(items: List<CatchUpItem>) {
        read += items.map { it.reply.terminal }
    }

    override fun showError(message: String) {
        error = message
    }
}

internal class FakeSurroundings : CatchUpSurroundings {
    override var away = false
    override var headphones = false
    override var mayListenAway = false
}

internal class FakeTake : DictationEngine {
    var refuse: DictationFailure? = null
    var heard: ((String) -> Unit)? = null
    var finished: ((DictationResult) -> Unit)? = null
    var stopped = false

    override fun start(
        meter: DictationMeter,
        heard: (String) -> Unit,
        finished: (DictationResult) -> Unit
    ): DictationFailure? {
        this.heard = heard
        this.finished = finished
        stopped = false
        return refuse
    }

    override fun stop() {
        stopped = true
    }

    override fun cancel() {
        finished = null
    }

    fun words(text: String) = finished!!(DictationResult.Words(text))
}

/** Catch up over fakes: [voice] is what the phone's voice was told to say. */
internal class CatchUpFixture(test: TestScope, vararg terminals: String) {
    val speech = SpeechFixture(test)
    val take = FakeTake()
    val dictation = DictationStore(makeEngine = { take })
    val around = FakeSurroundings()
    val mac = TestSession(test)
    val items = terminals.map { item(it) }
    val source = FakeCatchUpSource(items)
    val store = CatchUpStore(
        speech.store,
        dictation,
        AgentAnswers(
            mac.prefs,
            mac.credentials,
            mac.macStore,
            mac.clients,
            mac.prober,
            mac.device
        ),
        around,
        CatchUpWords(ApplicationProvider.getApplicationContext()),
        test.backgroundScope
    )
    val state: CatchUpState get() = store.state.value
    val voice: List<String> get() = speech.engine.queue.map { it.text }

    fun start() = store.start(source, items)

    /** The voice says everything it was told to. */
    fun finishSpeaking() = speech.engine.done(speech.engine.queue.lastIndex)
}
