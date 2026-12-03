package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.ConversationAsk

/** A waiting agent's question as its row shows it: what the Mac read, and how a pick went. */
@Immutable
data class AgentAsk(
    val read: AgentDialogRead,
    /** The option on its way to the Mac. */
    val picking: String? = null,
    /** A pick reached the Mac and the agent hasn't moved on yet. */
    val answered: Boolean = false,
    /** Why the last pick didn't land. */
    val error: String? = null
) {
    val busy: Boolean get() = picking != null || answered
}

/** The question an agent waiting on [terminal] asks, once the Mac has read one off its screen. */
fun AgentDialogState.ask(terminal: String, key: String): AgentAsk? {
    val read = read(terminal, key) ?: return null
    return AgentAsk(read, picking[terminal], isAnswered(read), errors[terminal])
}

/**
 * Under an agent waiting on a choice: what it asks, read off its terminal, with the
 * agent's own options to answer from the list — the desktop sidebar's card
 * (SidebarAgentAsk.tsx), in its amber. A typed option is answered in the tab, so it
 * opens the tab too ([onOpen]).
 *
 * In a conversation the card shows the step the agent waits on whole, as the desktop's
 * ConversationAsk does: [title] says what it wants, [counts] what its edit adds and
 * removes, and [step] draws its command or diff in place of the dialog's details,
 * which otherwise show whole when [clampDetails] is off. Its [header] says who asks and
 * for how long, over a plain card whose answers read as the conversation words them
 * ([ConversationAsk.optionText]).
 */
@Composable
fun AgentAskCard(
    ask: AgentAsk,
    onPick: (AgentDialogOption) -> Unit,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    header: (@Composable () -> Unit)? = null,
    title: String? = null,
    counts: Pair<Int, Int>? = null,
    clampDetails: Boolean = true,
    step: (@Composable () -> Unit)? = null
) {
    val dialog = ask.read.dialog ?: return
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val inConversation = header != null
    val shape = RoundedCornerShape(if (inConversation) 14.dp else 12.dp)
    // Details shown in full; the rest stop at three lines. For a command prompt
    // the last detail is the command itself.
    var expanded by remember(dialog.id) { mutableStateOf(emptySet<Int>()) }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(
                if (inConversation) {
                    colors.label.copy(alpha = 0.04f)
                } else {
                    colors.orange.copy(alpha = 0.08f)
                },
                shape
            )
            .border(1.dp, colors.orange.copy(alpha = if (inConversation) 0.32f else 0.3f), shape)
            .padding(if (inConversation) 12.dp else 10.dp),
        verticalArrangement = Arrangement.spacedBy(if (inConversation) 10.dp else 8.dp)
    ) {
        header?.invoke()
        val heading = title ?: dialog.question
        if (heading.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = heading,
                    modifier = Modifier.weight(1f, fill = false).alignByBaseline(),
                    style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                if (counts != null) {
                    val digits = typography.caption1.copy(
                        fontWeight = FontWeight.Medium,
                        fontFeatureSettings = "tnum"
                    )
                    Text(
                        "+${counts.first}",
                        Modifier.alignByBaseline(),
                        colors.green,
                        style = digits
                    )
                    Text(
                        "−${counts.second}",
                        Modifier.alignByBaseline(),
                        colors.red,
                        style = digits
                    )
                }
            }
        }
        if (step != null) {
            step()
        } else {
            dialog.details.forEachIndexed { index, detail ->
                Text(
                    text = detail,
                    modifier = Modifier.pointerInput(dialog.id, index) {
                        detectTapGestures {
                            expanded = if (index in expanded) expanded - index else expanded + index
                        }
                    },
                    style = typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel,
                    maxLines = if (!clampDetails || index in expanded) Int.MAX_VALUE else 3,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        (dialog.options + listOfNotNull(dialog.submit)).forEach { option ->
            key(option.key) {
                OptionButton(
                    option = option,
                    inConversation = inConversation,
                    sending = ask.picking == option.key,
                    busy = ask.busy,
                    onClick = {
                        onPick(option)
                        if (option.typed) onOpen()
                    }
                )
            }
        }
        val error = ask.error
        if (error != null) {
            StatusLine(error, DesignR.drawable.ic_error, colors.red)
        } else if (ask.answered) {
            StatusLine(
                stringResource(R.string.ui_agent_ask_sent),
                DesignR.drawable.ic_check,
                colors.secondaryLabel
            )
        }
    }
}

/**
 * One of the agent's options: its number in an orange circle, the label over what it
 * means, and a spinner while it goes to the Mac — or a keyboard when it is answered
 * in the tab. Every option dims while another is on its way or has gone through. In a
 * conversation its number is plain, the agent's pick says so, and one typed in the tab
 * shows the terminal. In a pick-many question it shows its box, and Submit its Tab.
 */
@Composable
private fun OptionButton(
    option: AgentDialogOption,
    inConversation: Boolean,
    sending: Boolean,
    busy: Boolean,
    onClick: () -> Unit
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val haptics = LocalHapticFeedback.current
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val words = if (inConversation) {
        ConversationAsk.optionText(option)
    } else {
        ConversationAsk.OptionText(option.label, false)
    }
    val meaning = if (inConversation && option.typed && option.description.isEmpty()) {
        stringResource(R.string.ui_agent_ask_type_in_terminal)
    } else {
        option.description
    }
    val submits = option.key == AgentDialogOption.SUBMIT_KEY
    val description = if (submits) {
        words.label
    } else {
        stringResource(R.string.ui_agent_ask_option, option.key, words.label)
    }
    val recommended = stringResource(R.string.ui_agent_ask_recommended)
    val state = when {
        option.toggles && option.checked == true -> stringResource(R.string.ui_agent_ask_ticked)
        option.toggles -> stringResource(R.string.ui_agent_ask_not_ticked)
        words.recommended -> recommended
        else -> null
    }
    val rowShape = RoundedCornerShape(10.dp)
    Row(
        modifier = Modifier
            .clickableTarget(
                target,
                interaction,
                enabled = !busy,
                role = Role.Button,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                }
            )
            .clearAndSetSemantics {
                contentDescription = description
                if (state != null) stateDescription = state
            }
            .alpha(if (busy && !sending) 0.5f else 1f)
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .then(
                if (inConversation) {
                    Modifier
                        .background(colors.label.copy(alpha = 0.025f), rowShape)
                        .border(1.dp, colors.label.copy(alpha = 0.12f), rowShape)
                } else {
                    Modifier.background(colors.secondarySystemGroupedBackground, rowShape)
                }
            )
            .padding(horizontal = 10.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .alignByBaseline()
                .then(
                    if (inConversation) {
                        Modifier
                            .defaultMinSize(minWidth = 20.dp, minHeight = 20.dp)
                            .background(colors.label.copy(alpha = 0.09f), RoundedCornerShape(5.dp))
                    } else {
                        Modifier
                            .defaultMinSize(minWidth = 22.dp, minHeight = 22.dp)
                            .background(colors.orange.copy(alpha = 0.15f), CircleShape)
                    }
                ),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = if (submits) "⇥" else option.key,
                style = typography.caption1.copy(
                    fontWeight = FontWeight.SemiBold,
                    fontFeatureSettings = "tnum"
                ),
                color = if (inConversation) colors.secondaryLabel else colors.orange
            )
        }
        Column(
            modifier = Modifier
                .alignByBaseline()
                .weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = words.label,
                    modifier = Modifier.weight(1f, fill = false),
                    style = if (inConversation) {
                        typography.subheadline.copy(fontWeight = FontWeight.Medium)
                    } else {
                        typography.subheadline
                    },
                    color = colors.label
                )
                if (words.recommended) {
                    Text(
                        text = recommended,
                        modifier = Modifier
                            .background(colors.green.copy(alpha = 0.14f), CircleShape)
                            .padding(horizontal = 7.dp, vertical = 2.dp),
                        style = typography.caption2.copy(fontWeight = FontWeight.Medium),
                        color = colors.green
                    )
                }
            }
            if (meaning.isNotEmpty()) {
                Text(
                    text = meaning,
                    style = typography.caption1,
                    color = colors.secondaryLabel
                )
            }
        }
        if (sending) {
            ActivityIndicator(size = ActivityIndicatorSize.Small)
        } else if (option.toggles) {
            val checked = option.checked == true
            Icon(
                painter = painterResource(
                    if (checked) {
                        DesignR.drawable.ic_check_box_fill
                    } else {
                        DesignR.drawable.ic_check_box_outline_blank
                    }
                ),
                contentDescription = null,
                tint = if (checked) colors.orange else colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        } else if (option.typed) {
            val icon = if (inConversation) {
                DesignR.drawable.ic_terminal
            } else {
                DesignR.drawable.ic_keyboard_alt
            }
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

/** "Sent", or why the pick didn't land, under the options. */
@Composable
private fun StatusLine(text: String, @DrawableRes icon: Int, tint: Color) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(16.dp)
        )
        Text(text = text, style = LpmTheme.typography.footnote, color = tint)
    }
}
