package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** The Send row: the prompt, or a field while Edit is on. */
@Composable
internal fun TalkPromptRow(prompt: String, running: Boolean, onChange: (String) -> Unit) {
    val colors = LpmTheme.colors
    var editing by rememberSaveable { mutableStateOf(false) }
    TalkPlanRow(
        icon = painterResource(DesignR.drawable.ic_send),
        iconSize = 22.dp,
        title = stringResource(R.string.talk_send),
        connects = false,
        change = {
            TalkPlanRowLabel(
                title = stringResource(if (editing) R.string.talk_done else R.string.talk_edit),
                onClick = { editing = !editing },
                enabled = !running
            )
        }
    ) {
        if (editing) {
            PromptField(prompt, onChange, enabled = !running)
        } else {
            Text(prompt, style = TalkPlanValueStyle, color = colors.label)
        }
    }
}

/** The prompt being edited, focused with the cursor after what the plan had. */
@Composable
private fun PromptField(value: String, onValueChange: (String) -> Unit, enabled: Boolean) {
    val colors = LpmTheme.colors
    val style = TalkPlanValueStyle.copy(color = colors.label)
    val focus = remember { FocusRequester() }
    LaunchedEffect(focus) { focus.requestFocus() }
    var field by remember { mutableStateOf(TextFieldValue(value, TextRange(value.length))) }
    val shown = if (field.text == value) field else TextFieldValue(value, TextRange(value.length))
    BasicTextField(
        value = shown,
        onValueChange = {
            field = it
            if (it.text != value) onValueChange(it.text)
        },
        modifier = Modifier
            .fillMaxWidth()
            .focusRequester(focus),
        enabled = enabled,
        textStyle = style,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        minLines = 2,
        maxLines = 8,
        cursorBrush = SolidColor(colors.tint),
        decorationBox = { inner ->
            Box {
                if (value.isEmpty()) {
                    Text(
                        text = stringResource(R.string.talk_prompt),
                        style = style.copy(color = colors.placeholderText)
                    )
                }
                inner()
            }
        }
    )
}
