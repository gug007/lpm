package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechState

/**
 * Read aloud's mini player (iOS `SpeechBar`), docked over the composer while a message
 * is read, where the thumb already is: play and pause, what's read and where the voice
 * is, speed and stop. The middle opens the full player ([onOpen]) with the timeline
 * and the skips; a line along the bottom fills as it reads.
 */
@Composable
fun SpeechBar(
    state: SpeechState,
    onTogglePause: () -> Unit,
    onOpen: () -> Unit,
    onRateChange: (Double) -> Unit,
    onStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Box(
        modifier
            .fillMaxWidth()
            .height(56.dp)
            .dropShadow(BarShape, BarShadow)
            .clip(BarShape)
            .background(colors.menuBackground)
            .border(1.dp, colors.label.copy(alpha = 0.08f), BarShape)
    ) {
        Row(
            Modifier
                .fillMaxHeight()
                .padding(start = 8.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            SpeechPlayPauseButton(state, onTogglePause)
            Info(state, onOpen, Modifier.weight(1f))
            SpeedMenu(rate = state.rate, onRateChange = onRateChange)
            SpeechTransportButton(
                label = stringResource(R.string.speech_stop_reading),
                tint = colors.secondaryLabel,
                onClick = onStop
            ) { tint ->
                Icon(
                    painter = painterResource(DesignR.drawable.ic_close),
                    contentDescription = null,
                    tint = tint,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
        SpeechProgressLine(
            progress = state.progress,
            loading = state.isLoading,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(horizontal = 18.dp)
        )
    }
}

/** What's read and where the voice is: one control, opening the full player. */
@Composable
private fun Info(state: SpeechState, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val label = stringResource(R.string.speech_open_player)
    val title = titleText(state)
    // Whose answer it is, then where the voice is in it.
    val place = listOf(state.subtitle, placeText(state)).filter { it.isNotEmpty() }
        .joinToString(" · ")
    Column(
        modifier
            .fillMaxHeight()
            .clickableNoIndication(onClick = onOpen)
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription = "$title, $place"
                role = Role.Button
                onClick {
                    onOpen()
                    true
                }
            }
            .padding(horizontal = 8.dp),
        verticalArrangement = Arrangement.spacedBy(1.dp, Alignment.CenterVertically)
    ) {
        Text(
            text = title,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = place,
            style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
            color = LpmTheme.colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private val BarShape = RoundedCornerShape(20.dp)
private val BarShadow =
    Shadow(10.dp, Color.Black.copy(alpha = 0.12f), offset = DpOffset(0.dp, 3.dp))
