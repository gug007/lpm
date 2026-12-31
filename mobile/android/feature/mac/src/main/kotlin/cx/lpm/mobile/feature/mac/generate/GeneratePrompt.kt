package cx.lpm.mobile.feature.mac.generate

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.mac.R

/** A request's prompt, or the field to change it in. */
@Composable
internal fun GeneratePrompt(
    prompt: String,
    editing: Boolean,
    speech: Boolean,
    style: TextStyle,
    maxLines: Int = Int.MAX_VALUE,
    onChange: (String) -> Unit
) {
    if (editing) {
        PlainTextField(
            value = prompt,
            onValueChange = onChange,
            placeholder = stringResource(
                if (speech) R.string.generate_text_to_speak else R.string.generate_prompt
            ),
            minLines = 3,
            maxLines = 8,
            modifier = Modifier.fillMaxWidth()
        )
    } else {
        Text(
            prompt,
            style = style,
            color = LpmTheme.colors.label,
            maxLines = maxLines,
            overflow = TextOverflow.Ellipsis
        )
    }
}
