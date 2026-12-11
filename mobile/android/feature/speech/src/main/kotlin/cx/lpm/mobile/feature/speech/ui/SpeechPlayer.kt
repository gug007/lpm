package cx.lpm.mobile.feature.speech.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechState

/**
 * The full player (iOS `SpeechPlayerSheet`), opened from the mini player: the sentence
 * being read, the timeline with a gap where each sentence starts, the skips (15
 * seconds through a clip, a sentence with the phone's voice), and speed.
 */
@Composable
fun SpeechPlayer(
    state: SpeechState,
    onTogglePause: () -> Unit,
    onSkip: (Int) -> Unit,
    onSeek: (Double) -> Unit,
    onRateChange: (Double) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier
            .fillMaxWidth()
            .padding(start = 20.dp, end = 20.dp, top = 24.dp, bottom = 20.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Header(state)
        NowReading(state.nowSaying)
        SpeechTimeline(state, onSeek)
        Transport(state, onTogglePause, onSkip)
        Speed(state.rate, onRateChange)
    }
}

@Composable
private fun Header(state: SpeechState) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = titleText(state),
            style = LpmTheme.typography.title3.copy(fontWeight = FontWeight.Bold),
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (state.subtitle.isNotEmpty()) {
            Text(
                text = state.subtitle,
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun NowReading(saying: String) {
    Column(
        Modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.tint.copy(alpha = 0.08f), RoundedCornerShape(14.dp))
            .padding(14.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = stringResource(R.string.speech_now_reading),
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.secondaryLabel
        )
        AnimatedContent(
            targetState = saying,
            transitionSpec = { fadeIn(tween(FADE_MS)) togetherWith fadeOut(tween(FADE_MS)) },
            label = "saying"
        ) { text ->
            Text(
                text = text,
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.label,
                maxLines = 4,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

/** Where the voice is: the scrubber over the time and what's left. */
@Composable
internal fun SpeechTimeline(state: SpeechState, onSeek: (Double) -> Unit) {
    val style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum")
    val color = LpmTheme.colors.secondaryLabel
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SpeechScrubber(
            progress = state.progress,
            seekable = state.canSeek,
            onSeek = onSeek,
            marks = state.segmentStarts,
            modifier = Modifier.fillMaxWidth()
        )
        Row(Modifier.fillMaxWidth()) {
            Text(
                text = if (state.isLoading) {
                    stringResource(R.string.speech_preparing)
                } else {
                    clock(state.elapsed)
                },
                style = style,
                color = color,
                maxLines = 1
            )
            Spacer(Modifier.weight(1f))
            Text(text = trailingText(state), style = style, color = color, maxLines = 1)
        }
    }
}

@Composable
private fun Transport(state: SpeechState, onTogglePause: () -> Unit, onSkip: (Int) -> Unit) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(36.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        SkipButton(state, forward = false, onSkip)
        SpeechPlayPauseButton(state, onTogglePause, diameter = 64.dp, glyph = 34.dp)
        SkipButton(state, forward = true, onSkip)
    }
}

@Composable
private fun SkipButton(state: SpeechState, forward: Boolean, onSkip: (Int) -> Unit) {
    val seekable = state.canSeek
    val label = when {
        forward && seekable -> R.string.speech_forward_15
        forward -> R.string.speech_next_sentence
        seekable -> R.string.speech_back_15
        else -> R.string.speech_previous_sentence
    }
    SpeechTransportButton(
        label = stringResource(label),
        tint = LpmTheme.colors.label,
        enabled = !state.isLoading,
        onClick = { onSkip(if (forward) 1 else -1) }
    ) { tint -> SpeechSkipIcon(forward = forward, seekable = seekable, tint = tint) }
}

@Composable
private fun Speed(rate: Double, onRateChange: (Double) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = stringResource(R.string.speech_speed),
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.secondaryLabel
        )
        SegmentedControl(
            options = SpeechPrefs.RATES.map(::rateLabel),
            selectedIndex = SpeechPrefs.RATES.indexOf(rate),
            onSelect = { onRateChange(SpeechPrefs.RATES[it]) }
        )
    }
}

private const val FADE_MS = 200
