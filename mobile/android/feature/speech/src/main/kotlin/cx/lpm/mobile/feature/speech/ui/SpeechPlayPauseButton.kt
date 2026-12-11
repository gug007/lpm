package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.MinTouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechState

/**
 * Play and pause on a filled circle [diameter] across, the mini player's and the full
 * player's; a spinner while the Mac renders, when there's nothing to pause yet.
 */
@Composable
internal fun SpeechPlayPauseButton(
    state: SpeechState,
    onTogglePause: () -> Unit,
    modifier: Modifier = Modifier,
    diameter: Dp = 38.dp,
    glyph: Dp = 20.dp
) = SpeechPlayPauseButton(
    playing = state.mode != SpeechState.Mode.Paused,
    loading = state.isLoading,
    onTogglePause = onTogglePause,
    diameter = diameter,
    glyph = glyph,
    modifier = modifier
)

@Composable
internal fun SpeechPlayPauseButton(
    playing: Boolean,
    loading: Boolean,
    onTogglePause: () -> Unit,
    diameter: Dp,
    glyph: Dp,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    ground: Color = LpmTheme.colors.tint,
    ink: Color = Color.White
) {
    val haptics = LocalHapticFeedback.current
    val label = stringResource(if (playing) R.string.speech_pause else R.string.speech_play)
    Box(
        modifier
            .size(maxOf(MinTouchTarget, diameter))
            .clickableNoIndication(
                enabled = enabled && !loading,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onTogglePause()
                }
            )
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        Box(
            Modifier
                .size(diameter)
                .background(ground, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            if (loading) {
                ActivityIndicator(
                    size = if (diameter > 50.dp) {
                        ActivityIndicatorSize.Regular
                    } else {
                        ActivityIndicatorSize.Small
                    },
                    color = ink
                )
            } else {
                Icon(
                    painter = painterResource(if (playing) PAUSE else PLAY),
                    contentDescription = null,
                    tint = ink,
                    modifier = Modifier.size(glyph)
                )
            }
        }
    }
}

private val PLAY = DesignR.drawable.ic_play_arrow_fill
private val PAUSE = DesignR.drawable.ic_pause_fill
