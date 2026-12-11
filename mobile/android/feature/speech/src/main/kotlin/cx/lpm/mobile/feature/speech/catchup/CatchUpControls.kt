package cx.lpm.mobile.feature.speech.catchup

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechState
import cx.lpm.mobile.feature.speech.ui.SpeechPlayPauseButton
import cx.lpm.mobile.feature.speech.ui.SpeechTransportButton

/** Replay, play or pause, and skip (iOS `CatchUpControls`). A skipped reply stays unread. */
@Composable
internal fun CatchUpControls(
    state: CatchUpUiState,
    actions: CatchUpActions,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val replying = state.run.replying
    val playing = state.run.phase == CatchUpPhase.Reading &&
        state.speech.mode == SpeechState.Mode.Speaking
    Row(
        modifier
            .fillMaxWidth()
            .alpha(if (replying) 0.35f else 1f),
        horizontalArrangement = Arrangement.spacedBy(36.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Side(R.string.catch_up_replay, REPLAY, 30.dp, !replying, actions.replay)
        SpeechPlayPauseButton(
            playing = playing,
            loading = state.speech.isLoading,
            onTogglePause = actions.togglePlay,
            diameter = 64.dp,
            glyph = 34.dp,
            enabled = !replying,
            ground = colors.label,
            ink = colors.systemBackground
        )
        Side(R.string.catch_up_skip, SKIP, 36.dp, !replying, actions.skip)
    }
}

@Composable
private fun Side(
    label: Int,
    @DrawableRes icon: Int,
    size: Dp,
    enabled: Boolean,
    onClick: () -> Unit
) {
    val tint = LpmTheme.colors.label
    SpeechTransportButton(
        label = stringResource(label),
        tint = tint,
        enabled = enabled,
        onClick = onClick
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(size)
        )
    }
}

private val REPLAY = DesignR.drawable.ic_replay
private val SKIP = DesignR.drawable.ic_skip_next_fill
