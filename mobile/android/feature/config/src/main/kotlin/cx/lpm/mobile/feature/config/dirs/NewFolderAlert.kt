package cx.lpm.mobile.feature.config.dirs

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.feature.config.R

/** Asks for a new folder's name; back with [error] and the name typed when the Mac refused it. */
@Composable
internal fun NewFolderAlert(
    name: String,
    onName: (String) -> Unit,
    error: String?,
    onCreate: () -> Unit,
    onDismiss: () -> Unit
) {
    LpmAlert(
        title = stringResource(R.string.config_dirs_new_title),
        message = error,
        textField = {
            AlertTextField(name, onName, stringResource(R.string.config_dirs_new_name))
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
            AlertButton(
                stringResource(R.string.config_create),
                enabled = name.isNotBlank(),
                onClick = onCreate
            )
        ),
        onDismissRequest = onDismiss
    )
}
