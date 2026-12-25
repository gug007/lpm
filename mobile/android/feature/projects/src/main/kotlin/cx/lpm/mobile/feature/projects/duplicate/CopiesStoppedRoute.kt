package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.CopiesLeft
import cx.lpm.mobile.core.model.CopiesStopped
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.projects.R

/**
 * Says over whichever screen is open that the Mac stopped making copies, and offers the
 * ones it didn't make: the Duplicate sheet as it was, or the others as they were typed
 * (iOS `SessionAlerts`).
 */
@Composable
fun CopiesStoppedRoute(session: SessionKey = SessionKey.Live) {
    val viewModel = hiltViewModel<CopiesStoppedViewModel, CopiesStoppedViewModel.Factory>(
        key = "copies-stopped-$session"
    ) { it.create(session) }
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    state.stopped?.let { stopped ->
        CopiesStoppedAlert(stopped, viewModel::resume, viewModel::dismiss)
    }
    state.again?.let { again ->
        DuplicateProjectSheet(
            project = again.project,
            onDismiss = viewModel::closeAgain,
            session = session,
            again = again.options
        )
    }
}

@Composable
internal fun CopiesStoppedAlert(
    stopped: CopiesStopped,
    onResume: (CopiesLeft) -> Unit,
    onDismiss: () -> Unit
) {
    val count = stopped.left.request.options.count
    LpmAlert(
        title = stringResource(
            if (stopped.failed) R.string.session_error_title else R.string.session_notice_title
        ),
        message = stopped.message,
        buttons = listOf(
            AlertButton(stringResource(R.string.ok), AlertRole.Cancel),
            AlertButton(
                when (stopped.left) {
                    is CopiesLeft.Edit -> stringResource(R.string.duplicate_edit_again)

                    is CopiesLeft.Rest ->
                        pluralStringResource(R.plurals.duplicate_make_others, count, count)
                },
                onClick = { onResume(stopped.left) }
            )
        ),
        onDismissRequest = onDismiss
    )
}
