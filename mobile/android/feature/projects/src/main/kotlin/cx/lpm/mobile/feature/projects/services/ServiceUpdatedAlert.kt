package cx.lpm.mobile.feature.projects.services

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.StaleService
import cx.lpm.mobile.feature.projects.R

/** Once a running service is saved: it still runs as it was, and can be restarted. */
@Composable
internal fun ServiceUpdatedAlert(
    stale: StaleService,
    onRestart: () -> Unit,
    onDismiss: () -> Unit
) {
    LpmAlert(
        title = stringResource(R.string.service_updated),
        message = if (stale.canRestart) {
            stringResource(R.string.service_updated_stale, stale.name)
        } else {
            stringResource(R.string.service_updated_renamed, stale.name, stale.renamed)
        },
        buttons = if (stale.canRestart) {
            listOf(
                AlertButton(stringResource(R.string.service_updated_later), AlertRole.Cancel),
                AlertButton(
                    stringResource(R.string.service_row_restart_named, stale.name),
                    onClick = onRestart
                )
            )
        } else {
            listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel))
        },
        onDismissRequest = onDismiss
    )
}
