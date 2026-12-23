package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.navigation.CatchUpKey
import cx.lpm.mobile.core.navigation.InteractiveDismissDisabled
import cx.lpm.mobile.core.ui.dictation.FieldDictation
import cx.lpm.mobile.core.ui.dictation.rememberDictationStart

@Composable
fun CatchUpRoute(
    key: CatchUpKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: CatchUpViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    // Saved, so a sheet brought back with no run behind it goes rather than starting one.
    var started by rememberSaveable { mutableStateOf(false) }
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(Unit) {
        if (!started) {
            viewModel.start(key.session)
            started = true
        }
        viewModel.ended()
        dismiss()
    }
    val reply = rememberDictationStart(
        needsMicrophone = viewModel.needsMicrophone,
        onStart = viewModel::reply,
        onRefuse = viewModel::refuseReply
    )
    val startReply by rememberUpdatedState(reply)
    LifecycleResumeEffect(Unit) {
        viewModel.opened { startReply() }
        onPauseOrDispose {}
    }
    LifecycleStartEffect(Unit) { onStopOrDispose { viewModel.leftScreen() } }
    InteractiveDismissDisabled(
        state.run.phase == CatchUpPhase.Listening || state.run.phase == CatchUpPhase.Reviewing
    )
    CatchUpSheet(
        state = state,
        dictation = FieldDictation(
            state = state.dictation,
            owner = CatchUpStore.OWNER,
            meter = viewModel.meter,
            start = reply,
            stop = viewModel::stopTake,
            cancel = viewModel::cancelTake,
            resend = viewModel::resendTake
        ),
        actions = CatchUpActions(
            close = onDismiss,
            togglePlay = viewModel::togglePlay,
            replay = viewModel::replay,
            skip = viewModel::skip,
            seek = viewModel::seek,
            setDraft = viewModel::setDraft,
            cancelReply = viewModel::cancelReply,
            send = viewModel::send
        ),
        modifier = modifier
    )
}
