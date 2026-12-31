package cx.lpm.mobile.feature.config.dirs

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.feature.config.R

/** Asks for a folder's path; back with [error] and what was typed when it didn't open. */
@Composable
internal fun GoToFolderAlert(
    path: String,
    onPath: (String) -> Unit,
    error: String?,
    onOpen: () -> Unit,
    onCancel: () -> Unit,
    onDismiss: () -> Unit
) {
    LpmAlert(
        title = stringResource(R.string.config_dirs_go_title),
        message = error?.let { folderProblem(it, path.trim()) },
        textField = {
            AlertTextField(path, onPath, stringResource(R.string.config_dirs_go_path))
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel, onClick = onCancel),
            AlertButton(
                stringResource(R.string.config_dirs_go_open),
                enabled = path.isNotBlank(),
                onClick = onOpen
            )
        ),
        onDismissRequest = onDismiss
    )
}

private val GONE = Regex("""os error [23]\)|no such file""", RegexOption.IGNORE_CASE)
private val A_FILE = Regex("""^not a directory""", RegexOption.IGNORE_CASE)
private val DENIED = Regex("""os error (1|5|13)\)|permission denied""", RegexOption.IGNORE_CASE)

/** Why a typed path didn't open on the Mac, in the desktop's words (folderPath.ts). */
@Composable
internal fun folderProblem(raw: String, path: String): String = when {
    GONE.containsMatchIn(raw) -> stringResource(R.string.config_dirs_gone, path)
    A_FILE.containsMatchIn(raw) -> stringResource(R.string.config_dirs_a_file, path)
    DENIED.containsMatchIn(raw) -> stringResource(R.string.config_dirs_denied, path)
    else -> raw
}
