package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.feature.speech.data.SpeechState

/** The full player in a sheet that opens halfway up and pulls up to the top, as iOS's. */
@Composable
internal fun SpeechPlayerSheet(
    state: SpeechState,
    onTogglePause: () -> Unit,
    onSkip: (Int) -> Unit,
    onSeek: (Double) -> Unit,
    onRateChange: (Double) -> Unit,
    onDismiss: () -> Unit
) {
    ModalSheet(
        onDismissRequest = onDismiss,
        state = rememberModalSheetState(medium = true),
        plain = true
    ) {
        SpeechPlayer(
            state = state,
            onTogglePause = onTogglePause,
            onSkip = onSkip,
            onSeek = onSeek,
            onRateChange = onRateChange,
            modifier = Modifier.verticalScroll(rememberScrollState())
        )
    }
}
