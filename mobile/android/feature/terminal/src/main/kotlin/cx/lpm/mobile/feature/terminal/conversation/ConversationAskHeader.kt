package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.terminal.R

/**
 * Who is waiting and for how long, in the one amber the card keeps, with the way to
 * the terminal for a question the list can't answer, or, for one it can, its screen to
 * look at: iOS `ConversationAskHeader`. [asking] says a question was read off the
 * screen; without one, the agent only needs you. Given [onToggleScreen], the terminal's
 * screen shows under the question ([screenShown]) in place of the way there.
 */
@Composable
internal fun ConversationAskHeader(
    agent: String,
    asking: Boolean,
    since: Long?,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier,
    screenShown: Boolean = false,
    onToggleScreen: (() -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    Row(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .background(colors.orange.copy(alpha = 0.18f), CircleShape)
                .padding(3.dp)
        ) {
            Box(
                Modifier
                    .size(7.dp)
                    .background(colors.orange, CircleShape)
            )
        }
        val who = if (asking) {
            R.string.conversation_ask_asking
        } else {
            R.string.conversation_ask_needs_you
        }
        Text(
            text = stringResource(who, agent),
            modifier = Modifier.weight(1f, fill = false),
            style = style.copy(fontWeight = FontWeight.SemiBold),
            color = colors.orange,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (since != null) {
            Row {
                Text(
                    text = stringResource(R.string.conversation_ask_waiting),
                    color = colors.secondaryLabel,
                    style = style,
                    maxLines = 1
                )
                ElapsedText(
                    since = since,
                    until = null,
                    color = colors.secondaryLabel,
                    style = style
                )
            }
        }
        Box(Modifier.weight(1f))
        if (onToggleScreen != null) {
            ScreenToggle(screenShown, onToggleScreen)
        } else {
            LinkButton(
                text = stringResource(R.string.conversation_ask_terminal),
                onClick = onShowTerminal,
                icon = painterResource(DesignR.drawable.ic_terminal),
                iconSize = 16.dp,
                color = colors.secondaryLabel,
                textStyle = style.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}

/** "Screen" and a chevron that turns over while the terminal's screen [shown]. */
@Composable
private fun ScreenToggle(shown: Boolean, onToggle: () -> Unit) {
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
        Text(
            text = stringResource(R.string.conversation_ask_screen),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium),
            color = color,
            maxLines = 1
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
