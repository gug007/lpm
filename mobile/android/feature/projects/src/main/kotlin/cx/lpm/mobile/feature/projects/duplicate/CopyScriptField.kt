package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyScript
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ui.PlainKeyboard

/** One of Advanced's two scripts: what it's for, whether it's the repo's, and its text. */
@Composable
fun CopyScriptField(
    title: String,
    hint: String,
    placeholder: String,
    script: CopyScript,
    value: String,
    onChange: (String) -> Unit,
    onLeave: () -> Unit,
    modifier: Modifier = Modifier
) {
    var focused by remember { mutableStateOf(false) }
    val fromRepo = script.repo.isNotEmpty() && value.trim() == script.repo
    ListRow(modifier = modifier) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(title, style = LpmTheme.typography.body, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                if (fromRepo) {
                    Text(
                        stringResource(R.string.copy_script_from_repo),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel
                    )
                } else if (script.repo.isNotEmpty()) {
                    LinkButton(
                        text = stringResource(R.string.copy_script_use_repo),
                        onClick = { onChange(script.repo) },
                        textStyle = LpmTheme.typography.footnote
                    )
                }
            }
            Text(
                hint,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
            PlainTextField(
                value = value,
                onValueChange = onChange,
                placeholder = placeholder,
                textStyle = LpmTheme.typography.body.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = PlainKeyboard,
                maxLines = 4,
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = title }
                    .onFocusChanged {
                        if (focused && !it.isFocused) onLeave()
                        focused = it.isFocused
                    }
            )
        }
    }
}
