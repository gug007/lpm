package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.ConversationAsk

/**
 * One of the agent's options: its number in an orange circle, the label over what it
 * means, and a spinner while it goes to the Mac — or a keyboard when it is answered
 * in the tab. Every option dims while another is on its way or has gone through, save
 * for a pick-many question's boxes, which show their tick at once and stay live. In a
 * conversation its number is plain, the agent's pick says so, and one typed in the tab
 * shows the terminal. Where the Mac takes written answers ([writes]), a text box shows a
 * pen and what it holds, and "Chat about this" a bubble and that it moves to a reply. In a
 * pick-many question it shows its box, and Submit its Tab. The answer Enter would pick
 * carries the card's amber there, or in a pick-many question the ticked ones, as the
 * desktop's card rings them; in a form, the answer its question already has carries a
 * green check.
 */
@Composable
internal fun AgentAskOption(
    option: AgentDialogOption,
    inConversation: Boolean,
    writes: Boolean,
    sending: Boolean,
    busy: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    inComposer: Boolean = false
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
    val written = writes && (option.input || option.chat)
    val meaning = when {
        !inConversation || option.description.isNotEmpty() -> option.description
        written -> writtenMeaning(option)
        option.typed -> stringResource(R.string.ui_agent_ask_type_in_terminal)
        else -> ""
    }
    val submits = option.key == AgentDialogOption.SUBMIT_KEY
    val description = if (submits) {
        words.label
    } else {
        stringResource(R.string.ui_agent_ask_option, option.key, words.label)
    }
    val chosen = inConversation && option.chosen
    val highlighted = inConversation && option.selected
    val on = inConversation && if (option.boxed) option.checked == true else option.selected
    val recommended = stringResource(R.string.ui_agent_ask_recommended)
    val state = listOfNotNull(
        when {
            !option.boxed -> null
            option.checked == true -> stringResource(R.string.ui_agent_ask_ticked)
            else -> stringResource(R.string.ui_agent_ask_not_ticked)
        },
        meaning.ifEmpty { null },
        recommended.takeIf { words.recommended },
        stringResource(R.string.ui_agent_ask_your_answer).takeIf { chosen },
        stringResource(R.string.ui_agent_ask_highlighted).takeIf { highlighted }
    ).joinToString(", ").ifEmpty { null }
    val rowShape = RoundedCornerShape(10.dp)
    val ring = if (on) colors.orange.copy(alpha = 0.55f) else colors.label.copy(alpha = 0.12f)
    val cap = if (on) colors.orange.copy(alpha = 0.2f) else colors.label.copy(alpha = 0.09f)
    Row(
        modifier = Modifier
            .clickableTarget(
                target,
                interaction,
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                },
                onClickLabel = hint(option, writes, inConversation, inComposer)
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
                        .background(colors.label.copy(alpha = if (on) 0.06f else 0.025f), rowShape)
                        .border(1.dp, ring, rowShape)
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
                            .background(cap, RoundedCornerShape(5.dp))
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
                color = if (inConversation && !on) colors.secondaryLabel else colors.orange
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
                if (chosen) {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_check),
                        contentDescription = null,
                        tint = colors.green,
                        modifier = Modifier.size(16.dp)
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
            val icon = when {
                written && option.input -> DesignR.drawable.ic_edit
                written -> DesignR.drawable.ic_chat_bubble
                inConversation -> DesignR.drawable.ic_terminal
                else -> DesignR.drawable.ic_keyboard_alt
            }
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        } else if (highlighted && !submits) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_keyboard_return),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}

/** What a tap on [option] does; a text box is written below when [inComposer]. */
@Composable
internal fun hint(
    option: AgentDialogOption,
    writes: Boolean,
    inConversation: Boolean,
    inComposer: Boolean
): String = stringResource(
    when {
        writes && option.input && inComposer -> R.string.ui_agent_ask_hint_composer
        writes && option.input -> R.string.ui_agent_ask_hint_field
        writes && option.chat && inConversation -> R.string.ui_agent_ask_hint_chat
        writes && option.chat -> R.string.ui_agent_ask_hint_chat_tab
        option.typed -> R.string.ui_agent_ask_hint_tab
        option.toggles -> R.string.ui_agent_ask_hint_tick
        else -> R.string.ui_agent_ask_hint_send
    }
)

/** What a text box holds, or what it and "Chat about this" are for. */
@Composable
private fun writtenMeaning(option: AgentDialogOption): String {
    val text = option.text.orEmpty()
    return when {
        option.input && text.isNotEmpty() -> stringResource(R.string.ui_agent_ask_box_text, text)
        option.input && option.approves -> stringResource(R.string.ui_agent_ask_write_change)
        option.input -> stringResource(R.string.ui_agent_ask_type_own_answer).removeSuffix("…")
        else -> stringResource(R.string.ui_agent_ask_chat_meaning)
    }
}
