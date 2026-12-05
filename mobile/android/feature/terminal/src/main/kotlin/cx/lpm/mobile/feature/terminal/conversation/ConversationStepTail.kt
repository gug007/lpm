package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.ui.tickingNow

/**
 * Under a running command's line: the [command] when the line says what it's for, as the
 * terminal's ⎿ line does, and the last lines it printed: the desktop's ConversationStepTail.
 */
@Composable
internal fun ConversationStepTail(
    lines: List<String>,
    modifier: Modifier = Modifier,
    command: String = ""
) {
    if (command.isEmpty() && lines.isEmpty()) return
    val colors = LpmTheme.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (command.isNotEmpty()) {
            Text(
                text = "⎿ $ $command",
                modifier = Modifier.semantics { contentDescription = command },
                style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                color = colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (lines.isNotEmpty()) {
            Row(
                Modifier
                    .height(IntrinsicSize.Min)
                    .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    Modifier
                        .width(2.dp)
                        .fillMaxHeight()
                        .background(colors.label.copy(alpha = 0.15f))
                )
                Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    lines.forEach { line ->
                        Text(
                            text = line,
                            style = LpmTheme.typography.caption1.copy(
                                fontFamily = FontFamily.Monospace
                            ),
                            color = colors.secondaryLabel,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

/** How long a command has been running, from when the agent started it. */
@Composable
internal fun ConversationStepClock(since: Long, modifier: Modifier = Modifier) {
    val now = tickingNow()
    Text(
        text = formatDuration(maxOf(0L, (now - since) / 1000)),
        modifier = modifier,
        style = LpmTheme.typography.footnote.copy(fontFeatureSettings = "tnum"),
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1
    )
}
