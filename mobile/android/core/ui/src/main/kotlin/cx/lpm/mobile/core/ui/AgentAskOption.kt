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
import androidx.compose.ui.graphics.Color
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
import cx.lpm.mobile.core.model.fills

/**
 * One answer of an agent's question: the key that picks it, its label over what it means,
 * and a spinner while it goes to the Mac. Every answer dims while another is on its way or
 * has gone through, save for a pick-many question's boxes, which show their tick at once
 * and stay live. The one Enter would pick is filled with the card's amber, or among
 * answers that explain themselves ([listed]) ringed, as are a pick-many question's ticked
 * ones. The agent's pick says so, and in a form the answer its question already has
 * carries a check. Where the Mac takes written answers ([writes]), a text box is a quiet
 * row with a pen and what it holds; one typed in the tab shows the terminal. In a
 * pick-many question it shows its box, and Submit its Tab. [joined], a pen closes its end
 * ([AgentAskPen]). The desktop's ConversationAskOption.
 */
@Composable
internal fun AgentAskOption(
    option: AgentDialogOption,
    listed: Boolean,
    writes: Boolean,
    sending: Boolean,
    busy: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    joined: Boolean = false,
    inComposer: Boolean = false
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val haptics = LocalHapticFeedback.current
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val words = ConversationAsk.optionText(option)
    val written = writes && option.input
    val held = option.text.orEmpty()
    val meaning = when {
        option.description.isNotEmpty() || !option.typed -> option.description
        !written -> stringResource(R.string.ui_agent_ask_type_in_terminal)
        held.isNotEmpty() -> stringResource(R.string.ui_agent_ask_box_text, held)
        else -> ""
    }
    // A text box with nothing in it yet.
    val blank = option.input && meaning.isEmpty()
    val submits = option.key == AgentDialogOption.SUBMIT_KEY
    val description = if (submits) {
        words.label
    } else {
        stringResource(R.string.ui_agent_ask_option, option.key, words.label)
    }
    val on = if (option.boxed) option.checked == true else option.selected
    val solid = option.fills(listed)
    val ink = AskOptionTone.ink
    val recommended = stringResource(R.string.ui_agent_ask_recommended)
    val state = listOfNotNull(
        when {
            !option.boxed -> null
            option.checked == true -> stringResource(R.string.ui_agent_ask_ticked)
            else -> stringResource(R.string.ui_agent_ask_not_ticked)
        },
        meaning.ifEmpty { null },
        recommended.takeIf { words.recommended },
        stringResource(R.string.ui_agent_ask_your_answer).takeIf { option.chosen },
        stringResource(R.string.ui_agent_ask_highlighted).takeIf { option.selected }
    ).joinToString(", ").ifEmpty { null }
    val rowShape = if (joined) AskOptionTone.start else AskOptionTone.shape
    val ground = if (solid) colors.orange else colors.label.copy(alpha = if (on) 0.06f else 0.025f)
    val ring = when {
        solid -> Color.Transparent
        on -> colors.orange.copy(alpha = 0.55f)
        else -> colors.label.copy(alpha = 0.12f)
    }
    val cap = when {
        solid -> ink.copy(alpha = 0.15f)
        on -> colors.orange.copy(alpha = 0.2f)
        else -> colors.label.copy(alpha = 0.09f)
    }
    Box(
        modifier = modifier
            .clickableTarget(
                target,
                interaction,
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                },
                onClickLabel = hint(option, writes, inComposer)
            )
            .clearAndSetSemantics {
                contentDescription = description
                if (state != null) stateDescription = state
            }
            .alpha(if (busy && !sending) 0.5f else 1f)
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .background(ground, rowShape)
            .border(1.dp, ring, rowShape)
            .padding(horizontal = 10.dp, vertical = 9.dp),
        contentAlignment = Alignment.CenterStart
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(
                modifier = Modifier
                    .alignByBaseline()
                    .defaultMinSize(minWidth = 20.dp, minHeight = 20.dp)
                    .background(cap, RoundedCornerShape(5.dp)),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = if (submits) "⇥" else option.key,
                    style = typography.caption1.copy(
                        fontWeight = FontWeight.SemiBold,
                        fontFeatureSettings = "tnum"
                    ),
                    color = when {
                        solid -> ink
                        on -> colors.orange
                        else -> colors.secondaryLabel
                    }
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
                        style = typography.subheadline.copy(
                            fontWeight = when {
                                solid -> FontWeight.SemiBold
                                blank -> FontWeight.Normal
                                else -> FontWeight.Medium
                            }
                        ),
                        color = when {
                            solid -> ink
                            blank -> colors.secondaryLabel
                            else -> colors.label
                        }
                    )
                    if (words.recommended) {
                        Text(
                            text = recommended,
                            modifier = Modifier
                                .background(
                                    if (solid) cap else colors.green.copy(alpha = 0.14f),
                                    CircleShape
                                )
                                .padding(horizontal = 7.dp, vertical = 2.dp),
                            style = typography.caption2.copy(fontWeight = FontWeight.Medium),
                            color = if (solid) ink else colors.green
                        )
                    }
                    if (option.chosen) {
                        Icon(
                            painter = painterResource(DesignR.drawable.ic_check),
                            contentDescription = null,
                            tint = if (solid) ink else colors.green,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
                if (meaning.isNotEmpty()) {
                    Text(
                        text = meaning,
                        style = typography.caption1,
                        color = if (solid) ink.copy(alpha = 0.75f) else colors.secondaryLabel
                    )
                }
            }
            if (sending) {
                ActivityIndicator(
                    Modifier.padding(vertical = 2.dp),
                    size = ActivityIndicatorSize.Small
                )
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
                    modifier = Modifier.size(18.dp, 20.dp)
                )
            } else if (option.typed) {
                Icon(
                    painter = painterResource(
                        if (written) DesignR.drawable.ic_edit else DesignR.drawable.ic_terminal
                    ),
                    contentDescription = null,
                    tint = if (solid) ink else colors.secondaryLabel,
                    modifier = Modifier.size(18.dp, 20.dp)
                )
            } else if (listed && option.selected && !submits) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_keyboard_return),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(16.dp, 20.dp)
                )
            }
        }
    }
}

/** What a tap on [option] does; a text box is written below when [inComposer]. */
@Composable
internal fun hint(option: AgentDialogOption, writes: Boolean, inComposer: Boolean): String =
    stringResource(
        when {
            writes && option.input && inComposer -> R.string.ui_agent_ask_hint_composer
            writes && option.input -> R.string.ui_agent_ask_hint_field
            writes && option.chat -> R.string.ui_agent_ask_hint_chat
            option.typed -> R.string.ui_agent_ask_hint_tab
            option.toggles -> R.string.ui_agent_ask_hint_tick
            else -> R.string.ui_agent_ask_hint_send
        }
    )
