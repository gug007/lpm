package cx.lpm.mobile.feature.actions.sheet

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.ProjectActionsKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.actions.R
import cx.lpm.mobile.feature.actions.button.ActionCallbacks
import cx.lpm.mobile.feature.actions.button.RunAfterCallbacks
import cx.lpm.mobile.feature.actions.editor.ActionEditorSheet
import cx.lpm.mobile.feature.actions.popup.ActionPopupSheet
import cx.lpm.mobile.feature.actions.runafter.RunAfterSheet

/**
 * The ⚡ sheet wired to its ViewModel. A picked action closes the sheet and is handed
 * to the screen under it once the sheet is gone, since running it may present a
 * sheet of its own. [onOpenFile] shows the file of a test that failed in a run an
 * action's page asked for.
 */
@Composable
fun ProjectActionsRoute(
    key: ProjectActionsKey,
    onDismiss: () -> Unit,
    onOpenFile: (FilePreviewKey) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: ProjectActionsViewModel =
        hiltViewModel<ProjectActionsViewModel, ProjectActionsViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var chosen by remember { mutableStateOf<Action?>(null) }
    // The answers a waiting action runs with on Run Now, asking nothing.
    var chosenValues by remember { mutableStateOf<Map<String, String>?>(null) }
    var editorOpen by rememberSaveable { mutableStateOf(false) }
    var editingKey by rememberSaveable { mutableStateOf<String?>(null) }
    var popup by remember { mutableStateOf<Action?>(null) }
    var runAfter by remember { mutableStateOf<Action?>(null) }
    DisposableEffect(viewModel) { onDispose { chosen?.let { viewModel.pick(it, chosenValues) } } }
    HapticEffect(state.runAfter.feedback)
    ProjectActionsSheet(
        state = state,
        callbacks = ActionCallbacks(
            run = {
                if (chosen == null) {
                    chosen = it
                    onDismiss()
                }
            },
            edit = {
                editingKey = it.name
                editorOpen = true
            },
            popup = if (state.popups) {
                { popup = it }
            } else {
                null
            },
            lastUsed = { group -> state.memory.lastUsed(key.project, group) },
            remember = viewModel::rememberChild,
            runAfter = if (state.runAfter.available) {
                RunAfterCallbacks(
                    canWait = state.runAfter::canWait,
                    wait = state::wait,
                    pick = { runAfter = it },
                    runNow = { action, wait ->
                        viewModel.endWait(action)
                        if (chosen == null) {
                            chosen = action
                            chosenValues = wait.inputValues
                            onDismiss()
                        }
                    },
                    dontRun = viewModel::endWait
                )
            } else {
                null
            }
        ),
        onShowLayer = viewModel::showLayer,
        onNew = {
            editingKey = null
            editorOpen = true
        },
        onUndoDelete = viewModel::undoDelete,
        modifier = modifier
    )
    popup?.let { action ->
        ActionPopupSheet(
            project = key.project,
            action = action,
            session = key.session,
            onDismiss = { popup = null },
            onOpenFile = onOpenFile
        )
    }
    runAfter?.let { action ->
        RunAfterSheet(
            project = key.project,
            action = action,
            current = state.runAfter.wait(key.project, action.name),
            session = key.session,
            onDismiss = { runAfter = null }
        )
    }
    state.runAfterError?.let { (action, error) ->
        LpmAlert(
            title = stringResource(R.string.run_after_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = { viewModel.clearRunAfterError(action) }
        )
    }
    if (editorOpen) {
        ActionEditorSheet(
            project = key.project,
            editingKey = editingKey,
            session = key.session,
            onDismiss = { editorOpen = false }
        )
    }
}
