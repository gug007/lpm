package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.feature.terminal.R

/**
 * How many messages the chat has pinned, on the prompt line: a tap lists them, to go to or
 * unpin. It turns while a pin's message is loaded back to, [finding]. iOS
 * `ConversationPinsChip`, the desktop's ConversationPinsChip.
 */
@Composable
internal fun ConversationPinsChip(
    placed: List<PlacedPin>,
    finding: Boolean,
    onGo: (PlacedPin) -> Unit,
    onUnpin: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    var listed by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(
            Modifier
                .clip(CircleShape)
                .background(colors.label.copy(alpha = 0.09f))
                .clickable(role = Role.Button) { listed = true }
                .padding(horizontal = 9.dp, vertical = 3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (finding) {
                val label = stringResource(R.string.conversation_pin_finding)
                ActivityIndicator(
                    Modifier.semantics { contentDescription = label },
                    size = ActivityIndicatorSize.Mini
                )
            }
            Text(
                pluralStringResource(R.plurals.conversation_pins, placed.size, placed.size),
                style = LpmTheme.typography.caption1.copy(
                    fontWeight = FontWeight.Medium,
                    fontFeatureSettings = "tnum"
                ),
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
        ConversationPinsList(
            open = listed,
            placed = placed,
            onGo = {
                listed = false
                onGo(it)
            },
            onUnpin = onUnpin,
            onDismiss = { listed = false }
        )
    }
}
