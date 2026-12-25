package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.model.ServiceRemoval

/** Asks before a service goes, saying what stops and which profiles go on without it. */
@Composable
fun DeleteServiceDialog(removal: ServiceRemoval, onDelete: () -> Unit, onDismiss: () -> Unit) {
    LpmConfirmationDialog(
        title = stringResource(
            if (removal.running) {
                R.string.ui_service_stop_delete_title
            } else {
                R.string.ui_service_delete_title
            },
            removal.service
        ),
        message = listOfNotNull(
            if (removal.running) {
                stringResource(R.string.ui_service_stop_delete_message, removal.service)
            } else {
                stringResource(R.string.ui_service_delete_message)
            },
            profilesLine(R.plurals.ui_service_delete_shortened, removal.shortened),
            profilesLine(R.plurals.ui_service_delete_emptied, removal.emptied)
        ).joinToString(" "),
        buttons = listOf(
            AlertButton(
                stringResource(
                    if (removal.running) {
                        R.string.ui_service_stop_delete_confirm
                    } else {
                        R.string.ui_service_delete_confirm
                    }
                ),
                AlertRole.Destructive,
                onClick = onDelete
            ),
            AlertButton(stringResource(R.string.ui_service_delete_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}

@Composable
private fun profilesLine(words: Int, names: List<String>): String? = when (names.size) {
    0 -> null

    1 -> pluralStringResource(words, 1, names.single())

    else -> pluralStringResource(
        words,
        names.size,
        stringResource(
            R.string.ui_names_and,
            names.dropLast(1).joinToString(", "),
            names.last()
        )
    )
}
