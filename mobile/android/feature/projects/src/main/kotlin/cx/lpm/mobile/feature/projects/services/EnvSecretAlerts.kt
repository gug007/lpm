package cx.lpm.mobile.feature.projects.services

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.EnvSecretStores
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ui.PlainKeyboard

/** Asks for the value to keep on the Mac as [place], hidden as it's typed. */
@Composable
internal fun KeychainValueAlert(
    place: String,
    stores: EnvSecretStores,
    value: String,
    onValue: (String) -> Unit,
    onKeep: () -> Unit,
    onDismiss: () -> Unit
) {
    LpmAlert(
        title = stringResource(keychainLabel(stores)),
        message = stringResource(R.string.env_secret_kept_as, place),
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
            AlertButton(stringResource(R.string.save), onClick = onKeep)
        ),
        onDismissRequest = onDismiss,
        textField = {
            AlertTextField(
                value = value,
                onValueChange = onValue,
                placeholder = stringResource(R.string.env_secret_value),
                keyboardOptions = PlainKeyboard.copy(keyboardType = KeyboardType.Password),
                visualTransformation = PasswordVisualTransformation()
            )
        }
    )
}

@Composable
internal fun EnvSecretNotice(title: String, onDismiss: () -> Unit, message: String? = null) {
    LpmAlert(
        title = title,
        message = message,
        buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
        onDismissRequest = onDismiss
    )
}
