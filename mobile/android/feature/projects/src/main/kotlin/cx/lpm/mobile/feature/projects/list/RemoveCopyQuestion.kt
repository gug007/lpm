package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.SessionKey

/**
 * "Remove this copy?" as the projects list asks it, with the work only the copy holds, for
 * a screen that names a [copy] (iOS `RemoveCopiesQuestion`).
 */
@Composable
fun RemoveCopyQuestion(
    session: SessionKey,
    copy: String,
    onDismiss: () -> Unit,
    viewModel: RemoveCopyViewModel =
        hiltViewModel<RemoveCopyViewModel, RemoveCopyViewModel.Factory>(
            key = "removeCopy:$session",
            creationCallback = { it.create(session) }
        )
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val checks by viewModel.checks.collectAsStateWithLifecycle()
    // Kept as it was when asked: it leaves the list once it's removed.
    val project = remember(copy) { state.project(copy) } ?: return
    LaunchedEffect(project.name) { viewModel.check(project) }
    ProjectsDialogHost(
        dialog = remember(project) { ProjectsDialog.RemoveDuplicate(project) },
        duplicateDefaults = remember { DuplicateOptions() },
        removals = checks,
        actions = remember(viewModel) { ProjectsDialogActions(remove = viewModel::remove) },
        onDismiss = {
            viewModel.end()
            onDismiss()
        },
        copyScripts = state.copyScripts
    )
}
