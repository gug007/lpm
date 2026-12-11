package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** A terminal and a chevron that turns over while the terminal's screen is [shown]. */
@Composable
internal fun ConversationScreenToggle(shown: Boolean, onToggle: () -> Unit) {
    val color = LpmTheme.colors.secondaryLabel
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val label = stringResource(R.string.conversation_ask_terminal_screen)
    val state = stringResource(
        if (shown) {
            R.string.conversation_ask_screen_shown
        } else {
            R.string.conversation_ask_screen_hidden
        }
    )
    Row(
        Modifier
            .clickableTarget(
                target,
                interaction,
                enabled = true,
                role = Role.Button,
                onClick = onToggle
            )
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription = state
            },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_terminal),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = color
        )
        Icon(
            painterResource(DesignR.drawable.ic_keyboard_arrow_down),
            contentDescription = null,
            modifier = Modifier
                .size(14.dp)
                .rotate(if (shown) 180f else 0f),
            tint = color
        )
    }
}
