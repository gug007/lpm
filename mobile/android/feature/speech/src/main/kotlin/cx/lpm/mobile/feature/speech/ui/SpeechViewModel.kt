package cx.lpm.mobile.feature.speech.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.core.data.prefs.speechPrefs
import cx.lpm.mobile.core.data.prefs.speechPrefsFlow
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.data.ReadAloudResult
import cx.lpm.mobile.feature.speech.data.SpeechLink
import cx.lpm.mobile.feature.speech.data.SpeechState
import cx.lpm.mobile.feature.speech.data.SpeechStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn

/**
 * The reader as a screen sees it: the bar, each message's button and its highlight
 * share one instance per screen and follow the app-wide [SpeechStore].
 */
@HiltViewModel
class SpeechViewModel @Inject constructor(
    private val speech: SpeechStore,
    private val sessions: MacSessions,
    private val prefs: AppPreferences
) : ViewModel() {
    val uiState: StateFlow<SpeechState> = speech.state

    /** The engine and speed Settings name, followed only while a menu shows them. */
    val prefsState: StateFlow<SpeechPrefs> = prefs.speechPrefsFlow()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), prefs.speechPrefs)

    /** Read [markdown], or stop it; the Mac engine asks [session]'s Mac for the audio. */
    fun toggle(
        sourceId: String,
        title: String,
        subtitle: String,
        markdown: String,
        session: SessionKey
    ): ReadAloudResult = speech.toggle(sourceId, title, subtitle, markdown, requester(session))

    /**
     * Read [sourceId]'s message with [engine]: while it's read, on from the sentence
     * being heard; otherwise from the start, with [read].
     */
    fun readWith(engine: String, sourceId: String, session: SessionKey, read: () -> Unit) {
        if (uiState.value.isReading(sourceId)) {
            speech.useEngine(engine, requester(session))
        } else {
            prefs.setSpeechEngine(engine)
            read()
        }
    }

    fun togglePause() = speech.togglePause()

    fun skip(delta: Int) = speech.skip(delta)

    fun seek(ratio: Double) = speech.seek(ratio * uiState.value.duration)

    fun setRate(rate: Double) = speech.setRate(rate)

    fun jump(block: Int, offset: Int) = speech.jump(block, offset)

    fun follow() = speech.follow()

    fun stopFollowing() = speech.stopFollowing()

    fun stop() = speech.stop()

    fun dismissError() = speech.dismissError()

    private fun requester(session: SessionKey): (String, String) -> Unit = { reqId, text ->
        sessions[session]?.store<SpeechLink>()?.request(reqId, text)
    }
}
