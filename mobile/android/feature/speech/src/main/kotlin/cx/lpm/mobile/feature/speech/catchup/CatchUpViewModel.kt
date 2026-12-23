package cx.lpm.mobile.feature.speech.catchup

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.dictation.DictationMeter
import cx.lpm.mobile.core.data.dictation.DictationState
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.lock.AppLock
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.marksAgentsSeen
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.data.SpeechState
import cx.lpm.mobile.feature.speech.data.SpeechStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class CatchUpUiState(
    val run: CatchUpState = CatchUpState(),
    val speech: SpeechState = SpeechState(),
    val dictation: DictationState = DictationState(),
    /** The Mac keeps what's read: a reply heard to its end is marked so. */
    val marksRead: Boolean = false,
    val deviceNoun: String = "phone"
) {
    /** The sentence being read, as its place in the reply's. */
    val sentence: Int?
        get() = speech.segment?.let { it - 1 }?.takeIf { run.phase == CatchUpPhase.Reading }
}

/** Catch up's sheet. The run is the store's; leaving the sheet for good ends it. */
@HiltViewModel
class CatchUpViewModel @Inject constructor(
    private val catchUp: CatchUpStore,
    private val speech: SpeechStore,
    private val dictation: DictationStore,
    private val sessions: MacSessions,
    private val lock: AppLock,
    device: ThisDevice
) : ViewModel() {
    private var marksRead = false

    val meter: DictationMeter get() = dictation.meter
    val needsMicrophone: Boolean get() = dictation.needsMicrophone

    val uiState: StateFlow<CatchUpUiState> =
        combine(catchUp.state, speech.state, dictation.state) { run, speech, dictation ->
            CatchUpUiState(run, speech, dictation, marksRead, device.noun)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), CatchUpUiState())

    /** Starts reading [session]'s unread replies; with none to read the run never opens. */
    suspend fun start(session: SessionKey) {
        val mac = sessions[session] ?: return
        marksRead = mac.store<ProjectsStore>().marksAgentsSeen
        val source = SessionCatchUpSource(mac, session)
        catchUp.start(source, source.unread.first().orEmpty())
    }

    /** Returns once there's no run: it was closed, or something else took the voice. */
    suspend fun ended() {
        catchUp.state.first { !it.open }
    }

    fun togglePlay() = catchUp.togglePlay()

    fun replay() = catchUp.replay()

    fun skip() = catchUp.skip()

    fun seek(ratio: Double) = speech.seek(ratio * speech.state.value.duration)

    fun reply() = catchUp.reply()

    fun refuseReply() = dictation.refuse(CatchUpStore.OWNER)

    fun stopTake() = dictation.stop()

    fun cancelTake() = catchUp.cancelTake()

    fun resendTake() = dictation.resend()

    fun cancelReply() = catchUp.cancelReply()

    fun setDraft(draft: String) = catchUp.setDraft(draft)

    fun send() = catchUp.send()

    fun leftScreen() = catchUp.leftScreen()

    /** Runs [reply] if one was asked for from behind the lock screen, once lpm is unlocked. */
    fun opened(reply: () -> Unit) {
        viewModelScope.launch {
            lock.opened()
            if (catchUp.takeReplyOnOpen()) reply()
        }
    }

    override fun onCleared() = catchUp.close()
}
