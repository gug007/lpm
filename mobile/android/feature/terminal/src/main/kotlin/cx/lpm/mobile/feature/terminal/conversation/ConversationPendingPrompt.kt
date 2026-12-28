package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.data.conversation.PromptHold
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * A prompt sent from here that the transcript doesn't have yet: on its way, typed into
 * the turn under way for the agent to take at its next step, or, when it never showed
 * up, a failure that can go again. A shell command runs in the terminal until then, and
 * what a "/" command did may show only there.
 * [agent] names the agent on that line. One Claude hasn't read can come back to be changed
 * with [onTakeBack], which waits while [takingBack] says another one is on its way.
 */
@Composable
internal fun ConversationPendingPrompt(
    prompt: PendingPrompt,
    modifier: Modifier = Modifier,
    agent: String? = null,
    links: ConversationPromptLinks = ConversationPromptLinks(),
    onRetry: () -> Unit = {},
    onCloseAndSend: () -> Unit = {},
    onEdit: () -> Unit = {},
    onShowTerminal: () -> Unit = {},
    onDismiss: () -> Unit = {},
    onTakeBack: (() -> Unit)? = null,
    takingBack: Boolean = false
) {
    val colors = LpmTheme.colors
    val caption = LpmTheme.typography.caption1
    Column(
        modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        horizontalAlignment = Alignment.End
    ) {
        Box(Modifier.padding(start = 40.dp)) {
            ConversationPromptBubble(prompt.text, links = links, failed = prompt.failed)
        }
        if (prompt.failed) {
            // On one line where they fit, else the choices under what went wrong.
            FlowRow(
                Modifier.padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_error),
                        contentDescription = null,
                        tint = colors.red,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        whatHappened(prompt.heldBy, agent),
                        style = caption,
                        color = colors.red
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (prompt.heldBy != null && prompt.heldBy != PromptHold.Closes) {
                        Choice(
                            R.string.conversation_show_terminal,
                            DesignR.drawable.ic_terminal,
                            onShowTerminal
                        )
                    }
                    if (prompt.heldBy == PromptHold.Closes) {
                        Choice(
                            R.string.conversation_close_and_send,
                            DesignR.drawable.ic_refresh,
                            onCloseAndSend
                        )
                    } else {
                        Choice(R.string.conversation_retry, DesignR.drawable.ic_refresh, onRetry)
                    }
                    Choice(R.string.conversation_edit, DesignR.drawable.ic_edit, onEdit)
                    Choice(
                        R.string.conversation_dismiss,
                        DesignR.drawable.ic_close,
                        onDismiss,
                        colors.secondaryLabel
                    )
                }
            }
        } else if (prompt.inTerminal) {
            FlowRow(
                Modifier.padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_terminal),
                        contentDescription = null,
                        tint = colors.secondaryLabel,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        stringResource(R.string.conversation_in_terminal),
                        style = caption,
                        color = colors.secondaryLabel
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    LinkButton(
                        text = stringResource(R.string.conversation_show_terminal),
                        onClick = onShowTerminal,
                        textStyle = caption
                    )
                    LinkButton(
                        text = stringResource(R.string.conversation_dismiss),
                        onClick = onDismiss,
                        textStyle = caption
                    )
                }
            }
        } else {
            FlowRow(
                Modifier.padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (prompt.queued && !prompt.shell) {
                        Icon(
                            painter = painterResource(DesignR.drawable.ic_schedule),
                            contentDescription = null,
                            tint = colors.secondaryLabel,
                            modifier = Modifier.size(14.dp)
                        )
                    } else {
                        ActivityIndicator(size = ActivityIndicatorSize.Mini)
                    }
                    Text(
                        text = when {
                            prompt.shell -> stringResource(R.string.conversation_running)

                            prompt.queued -> stringResource(
                                R.string.conversation_queued,
                                agent ?: stringResource(R.string.conversation_the_agent)
                            )

                            else -> stringResource(R.string.conversation_sending)
                        },
                        style = caption,
                        color = colors.secondaryLabel
                    )
                }
                if (prompt.shell) {
                    LinkButton(
                        text = stringResource(R.string.conversation_dismiss),
                        onClick = onDismiss,
                        textStyle = caption
                    )
                }
                if (onTakeBack != null && prompt.waits && prompt.delivered) {
                    Choice(
                        R.string.conversation_edit,
                        DesignR.drawable.ic_edit,
                        onTakeBack,
                        enabled = !takingBack
                    )
                }
            }
        }
    }
}

@Composable
private fun Choice(
    @StringRes label: Int,
    @DrawableRes icon: Int,
    onClick: () -> Unit,
    color: Color = LpmTheme.colors.tint,
    enabled: Boolean = true
) {
    LinkButton(
        text = stringResource(label),
        onClick = onClick,
        enabled = enabled,
        icon = painterResource(icon),
        iconSize = 14.dp,
        color = color,
        textStyle = LpmTheme.typography.caption1
    )
}

@Composable
private fun whatHappened(heldBy: PromptHold?, agent: String?): String {
    val name =
        agent ?: stringResource(R.string.conversation_the_agent).replaceFirstChar(Char::uppercase)
    return when (heldBy) {
        null -> stringResource(R.string.conversation_not_reached)

        PromptHold.Quit -> stringResource(R.string.conversation_agent_quit, name)

        PromptHold.Closes, PromptHold.Stays, PromptHold.Asks -> stringResource(
            R.string.conversation_panel_open,
            name
        )
    }
}
