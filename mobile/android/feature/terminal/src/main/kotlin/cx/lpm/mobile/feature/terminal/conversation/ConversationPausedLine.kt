package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.ui.agentPausedTint

/**
 * A turn that stopped beside background commands (iOS `ConversationPausedLine`): what it
 * waits on, and that nobody has to start it again, as the desktop's line says it
 * (ConversationPaused.tsx).
 */
@Composable
internal fun ConversationPausedLine(
    provider: String,
    pause: AgentPause,
    modifier: Modifier = Modifier
) {
    val muted = LpmTheme.colors.secondaryLabel
    val style = LpmTheme.typography.subheadline
    Column(
        modifier.semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ConversationWorkingMark(provider, breathing = false)
            Text(
                text = AgentPause.LABEL,
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = agentPausedTint,
                maxLines = 1
            )
            Text(
                text = pause.shells.first(),
                modifier = Modifier.weight(1f, fill = false),
                style = style.copy(fontFamily = FontFamily.Monospace),
                color = muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            pause.shellsMore?.let { Text(text = it, style = style, color = muted, maxLines = 1) }
        }
        Text(text = pause.wakesLabel, style = LpmTheme.typography.footnote, color = muted)
    }
}
