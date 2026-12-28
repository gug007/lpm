package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.isAnswerTooLong

private val FieldShape = RoundedCornerShape(8.dp)
private val ButtonShape = RoundedCornerShape(6.dp)

/**
 * An answer written in the card, for a text box the agent's dialog has: a question's own
 * answer, what a plan should change, which can also go with a yes, or the words a
 * permission prompt's yes or no goes with (the desktop's ConversationAskInput). Return
 * sends it. In a pick-many question the text ticks its box, and Submit still sends the
 * answers.
 */
@Composable
internal fun AgentAskInput(
    agent: String,
    option: AgentDialogOption,
    text: String,
    onText: (String) -> Unit,
    enabled: Boolean,
    sending: Boolean,
    /** It takes the keyboard as it opens, and not when its card comes back with it. */
    focuses: Boolean,
    onSend: (text: String, approve: Boolean) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val haptics = LocalHapticFeedback.current
    val plan = option.approves
    val ticks = option.checked != null
    val long = isAnswerTooLong(text)
    val ready = enabled && !sending && !long && sendable(text, option)
    val send = { approve: Boolean, value: String ->
        if (enabled && !sending && !isAnswerTooLong(value) && sendable(value, option)) {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            onSend(value, approve)
        }
    }
    val focus = remember { FocusRequester() }
    LaunchedEffect(focuses) { if (focuses) focus.requestFocus() }
    val style = typography.subheadline.copy(color = colors.label)
    val name = option.answerName()
    val placeholder = option.answerPlaceholder(agent).removeSuffix("…")
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BasicTextField(
            value = text,
            onValueChange = { new ->
                val returned = new.length == text.length + 1 && new.any(::isNewline)
                val line = if (returned) {
                    new.filterNot(::isNewline)
                } else {
                    new.map { if (isNewline(it)) ' ' else it }.joinToString("")
                }
                onText(line)
                if (returned) send(false, line)
            },
            modifier = Modifier
                .fillMaxWidth()
                .focusRequester(focus)
                .semantics { contentDescription = name },
            enabled = enabled,
            textStyle = style,
            maxLines = 5,
            cursorBrush = SolidColor(colors.tint),
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Sentences,
                imeAction = ImeAction.Send
            ),
            keyboardActions = KeyboardActions(onSend = { send(false, text) }),
            decorationBox = { field ->
                Box(
                    modifier = Modifier
                        .heightIn(min = 36.dp)
                        .background(colors.label.copy(alpha = 0.05f), FieldShape)
                        .border(1.dp, colors.orange.copy(alpha = 0.45f), FieldShape)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    if (text.isEmpty()) {
                        Text(
                            text = placeholder,
                            style = style,
                            color = colors.placeholderText,
                            maxLines = 1
                        )
                    }
                    field()
                }
            }
        )
        if (long) {
            Text(
                stringResource(R.string.ui_agent_ask_too_long),
                style = typography.footnote,
                color = colors.red
            )
        }
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            itemVerticalAlignment = Alignment.CenterVertically
        ) {
            InputButton(
                label = stringResource(
                    if (ticks) R.string.ui_agent_ask_add else R.string.ui_agent_ask_send
                ),
                fill = colors.orange.copy(alpha = 0.2f),
                ink = colors.orange,
                enabled = ready,
                onClick = { send(false, text) }
            )
            if (plan) {
                InputButton(
                    label = stringResource(R.string.ui_agent_ask_approve_with_feedback),
                    fill = colors.label.copy(alpha = 0.07f),
                    ink = colors.label,
                    enabled = ready,
                    onClick = { send(true, text) }
                )
            }
            InputButton(
                label = stringResource(R.string.ui_cancel),
                fill = Color.Transparent,
                ink = colors.secondaryLabel,
                enabled = enabled,
                onClick = onClose
            )
            if (sending) ActivityIndicator(size = ActivityIndicatorSize.Small)
        }
    }
}

/** Text to send, or in a pick-many question nothing, which clears a box that held some. */
private fun sendable(text: String, option: AgentDialogOption): Boolean =
    text.isNotBlank() || (option.checked != null && !option.text.isNullOrEmpty())

private fun isNewline(c: Char): Boolean = c == '\n' || c == '\r' || c == ' ' || c == ' '

@Composable
private fun InputButton(
    label: String,
    fill: Color,
    ink: Color,
    enabled: Boolean,
    onClick: () -> Unit
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Box(
        modifier = Modifier
            .clickableTarget(remember { TouchTarget() }, interaction, enabled, Role.Button, onClick)
            .alpha(
                when {
                    !enabled -> 0.45f
                    pressed -> 0.7f
                    else -> 1f
                }
            )
            .background(fill, ButtonShape)
            .heightIn(min = 30.dp)
            .padding(horizontal = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            color = ink,
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
        )
    }
}
