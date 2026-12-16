package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.feature.terminal.R

/**
 * Every pin in the chat, in its order, under the bar's list button: one to go to, or to
 * unpin. [shown] is the one the bar shows.
 */
@Composable
internal fun ConversationPinsList(
    open: Boolean,
    placed: List<PlacedPin>,
    shown: String,
    onGo: (PlacedPin) -> Unit,
    onUnpin: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LpmTheme.colors
    ContextMenu(expanded = open, onDismissRequest = onDismiss) {
        placed.forEach { entry ->
            Row(
                Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    Modifier
                        .weight(1f)
                        .clickable(role = Role.Button) { onGo(entry) }
                        .padding(vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        entry.pin.label,
                        style = LpmTheme.typography.subheadline,
                        color = if (entry.id == shown) colors.tint else colors.label,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    entry.pin.at?.let {
                        Text(
                            chatMoment(it),
                            style = LpmTheme.typography.caption1,
                            color = colors.secondaryLabel,
                            maxLines = 1
                        )
                    }
                }
                Box(
                    Modifier
                        .size(40.dp)
                        .clickable(role = Role.Button) { onUnpin(entry.id) },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painterResource(DesignR.drawable.ic_close),
                        contentDescription = stringResource(R.string.conversation_unpin),
                        tint = colors.secondaryLabel,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }
    }
}
