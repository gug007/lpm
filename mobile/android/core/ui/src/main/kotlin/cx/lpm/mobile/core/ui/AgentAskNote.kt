package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.isAnswerTooLong

private val FieldShape = RoundedCornerShape(8.dp)

/**
 * The note that goes with a preview's answer: the one written, which a tap opens, or
 * the field it's written in — the keyboard's Done keeps it, × leaves it as it was (the
 * desktop's ConversationAskNote).
 */
@Composable
internal fun AgentAskNote(
    note: String,
    editing: Boolean,
    enabled: Boolean,
    onEdit: () -> Unit,
    onSave: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val label = stringResource(R.string.ui_agent_ask_note)
    if (!editing) {
        if (note.isEmpty()) return
        val lead = SpanStyle(color = colors.secondaryLabel, fontWeight = FontWeight.Medium)
        Text(
            text = buildAnnotatedString {
                withStyle(lead) { append(label) }
                append(" · $note")
            },
            modifier = modifier.clickableNoIndication(
                onClick = onEdit,
                enabled = enabled,
                onClickLabel = stringResource(R.string.ui_agent_ask_edit_note)
            ),
            style = typography.footnote,
            color = colors.tertiaryLabel
        )
        return
    }
    var text by rememberSaveable { mutableStateOf(note) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(focus) { focus.requestFocus() }
    val style = typography.subheadline.copy(color = colors.label)
    val long = isAnswerTooLong(text)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 36.dp)
                .background(colors.label.copy(alpha = 0.05f), FieldShape)
                .border(1.dp, colors.orange.copy(alpha = 0.45f), FieldShape)
                .padding(horizontal = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicTextField(
                value = text,
                onValueChange = { text = it },
                modifier = Modifier
                    .weight(1f)
                    .focusRequester(focus)
                    .semantics { contentDescription = label },
                textStyle = style,
                singleLine = true,
                cursorBrush = SolidColor(colors.tint),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Sentences,
                    imeAction = ImeAction.Done
                ),
                keyboardActions = KeyboardActions(onDone = { if (!long) onSave(text) }),
                decorationBox = { field ->
                    Box(contentAlignment = Alignment.CenterStart) {
                        if (text.isEmpty()) {
                            Text(
                                text = stringResource(R.string.ui_agent_ask_note_placeholder),
                                style = style,
                                color = colors.placeholderText,
                                maxLines = 1
                            )
                        }
                        field()
                    }
                }
            )
            Icon(
                painter = painterResource(DesignR.drawable.ic_cancel_fill),
                contentDescription = stringResource(R.string.ui_agent_ask_close_note),
                modifier = Modifier
                    .clickableTarget(
                        remember { TouchTarget() },
                        remember { MutableInteractionSource() },
                        enabled = true,
                        role = Role.Button,
                        onClick = onClose
                    )
                    .size(18.dp),
                tint = colors.secondaryLabel
            )
        }
        if (long) {
            Text(
                stringResource(R.string.ui_agent_ask_note_too_long),
                style = typography.footnote,
                color = colors.red
            )
        }
    }
}
