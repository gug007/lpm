package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.actions.R as ActionsR
import cx.lpm.mobile.feature.actions.editor.PlainKeyboard

/** A hidden value being typed (iOS `SecretInputField`), with a button that shows it. */
@Composable
internal fun SecretField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier
) {
    var shown by remember { mutableStateOf(false) }
    val body = LpmTheme.typography.body
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        PlainTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = placeholder,
            modifier = Modifier.weight(1f),
            textStyle = if (shown && value.isNotEmpty()) {
                body.copy(fontFamily = FontFamily.Monospace)
            } else {
                body
            },
            keyboardOptions = PlainKeyboard.copy(keyboardType = KeyboardType.Password),
            visualTransformation = if (shown) {
                VisualTransformation.None
            } else {
                PasswordVisualTransformation()
            }
        )
        PlainIconButton(
            icon = painterResource(
                if (shown) R.drawable.ic_visibility_off else R.drawable.ic_visibility
            ),
            contentDescription = stringResource(
                if (shown) {
                    ActionsR.string.actions_secret_hide
                } else {
                    ActionsR.string.actions_secret_show
                },
                label
            ),
            onClick = { shown = !shown },
            tint = LpmTheme.colors.secondaryLabel,
            iconSize = 22.dp
        )
    }
}
