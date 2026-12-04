package cx.lpm.mobile.feature.speech.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.MinTouchTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechError
import cx.lpm.mobile.feature.speech.data.SpeechState

/**
 * The mini player at the foot of a screen while it reads, just above the composer and
 * within the thumb's reach; the band under it takes the screen's own [background] so
 * the conversation doesn't show through around the capsule. Over it, once the reader
 * has scrolled away, "Back to reading" floats over the conversation and brings the
 * sentence back into view. Also opens the full player and raises "Couldn't read aloud".
 */
@Composable
fun SpeechBarRoute(
    modifier: Modifier = Modifier,
    background: Color = LpmTheme.colors.systemGroupedBackground,
    viewModel: SpeechViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var playerOpen by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(state.isActive) { if (!state.isActive) playerOpen = false }
    SpeechDock(
        state = state,
        background = background,
        onTogglePause = viewModel::togglePause,
        onOpen = { playerOpen = true },
        onRateChange = viewModel::setRate,
        onStop = viewModel::stop,
        onFollow = viewModel::follow,
        modifier = modifier
    )
    if (playerOpen && state.isActive) {
        SpeechPlayerSheet(
            state = state,
            onTogglePause = viewModel::togglePause,
            onSkip = viewModel::skip,
            onSeek = viewModel::seek,
            onRateChange = viewModel::setRate,
            onDismiss = { playerOpen = false }
        )
    }
    state.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.speech_error_title),
            message = when (error) {
                is SpeechError.Mac -> error.message
                SpeechError.Synthesis -> stringResource(R.string.speech_error_synthesis)
                SpeechError.Playback -> stringResource(R.string.speech_error_playback)
            },
            buttons = listOf(AlertButton(stringResource(R.string.speech_ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissError
        )
    }
}

/**
 * The mini player's band, sliding up from the foot while [state] reads, with "Back to
 * reading" floating over what's above it while the reader is away from what's read.
 */
@Composable
internal fun SpeechDock(
    state: SpeechState,
    background: Color,
    onTogglePause: () -> Unit,
    onOpen: () -> Unit,
    onRateChange: (Double) -> Unit,
    onStop: () -> Unit,
    onFollow: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(modifier) {
        AnimatedVisibility(
            visible = state.isActive,
            enter = slideInVertically(tween(DURATION)) { it } +
                expandVertically(tween(DURATION), expandFrom = Alignment.Bottom, clip = false) +
                fadeIn(tween(DURATION)),
            exit = slideOutVertically(tween(DURATION)) { it } +
                shrinkVertically(tween(DURATION), shrinkTowards = Alignment.Bottom, clip = false) +
                fadeOut(tween(DURATION))
        ) {
            SpeechBar(
                state = state,
                onTogglePause = onTogglePause,
                onOpen = onOpen,
                onRateChange = onRateChange,
                onStop = onStop,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(background)
                    .padding(start = 12.dp, end = 12.dp, top = 6.dp, bottom = 8.dp)
            )
        }
        AnimatedVisibility(
            visible = state.isActive && !state.following,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .offset(y = -ChipLift),
            enter =
                fadeIn(tween(CHIP_DURATION)) + scaleIn(tween(CHIP_DURATION), initialScale = 0.85f),
            exit =
                fadeOut(tween(CHIP_DURATION)) + scaleOut(tween(CHIP_DURATION), targetScale = 0.85f)
        ) {
            BackToReadingChip(onClick = onFollow)
        }
    }
}

/**
 * How far "Back to reading" sits above the band: its touch target ends a point short
 * of it, which puts the capsule it draws 8 dp clear, as iOS's stack spaces them.
 */
private val ChipLift = MinTouchTarget + 1.dp
private const val DURATION = 200
private const val CHIP_DURATION = 150
