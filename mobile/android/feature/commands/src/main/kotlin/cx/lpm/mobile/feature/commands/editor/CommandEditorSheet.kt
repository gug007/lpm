package cx.lpm.mobile.feature.commands.editor

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AsksToSave
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SaveGuard
import cx.lpm.mobile.core.designsystem.component.UnsavedEdit
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.component.rememberSaveGuard
import cx.lpm.mobile.core.navigation.CommandEditorKey
import cx.lpm.mobile.core.navigation.InteractiveDismissDisabled
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.ui.EditorTopBar
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.ui.WatchCommands

/** The command editor in a sheet over the screen that opened it. */
@Composable
fun CommandEditorSheet(
    key: CommandEditorKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    PresentationScope {
        val sheet = rememberModalSheetState()
        val guard = rememberSaveGuard()
        ModalSheet(
            onDismissRequest = onDismiss,
            modifier = modifier,
            state = sheet,
            dismissible = guard.free,
            onDismissAttempt = guard::leave
        ) {
            CommandEditor(key, guard, onClose = { sheet.dismiss(onDismiss) })
        }
    }
}

/** The editor as a sheet destination, from the composer's "Save as command". */
@Composable
fun CommandEditorRoute(
    key: CommandEditorKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val guard = rememberSaveGuard()
    InteractiveDismissDisabled(!guard.free, onAttempt = guard::leave)
    CommandEditor(key, guard, onClose = onDismiss, modifier = modifier)
}

@Composable
private fun CommandEditor(
    key: CommandEditorKey,
    guard: SaveGuard,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: CommandEditorViewModel =
        hiltViewModel<CommandEditorViewModel, CommandEditorViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var confirmingDelete by rememberSaveable { mutableStateOf(false) }
    val close by rememberUpdatedState(onClose)
    val edit = UnsavedEdit(
        name = state.draft.original?.let { "/${it.name}" },
        noun = stringResource(R.string.command_editor_noun),
        blocked = state.problem?.let { problemText(it) }
    )
    AsksToSave(
        guard = guard,
        edit = edit.takeIf { state.unsaved },
        saving = state.saving,
        onSave = { viewModel.save() },
        onClose = onClose
    )
    WatchCommands(viewModel.watch)
    LaunchedEffect(state.done) { if (state.done) close() }
    HapticEffect(state.feedback)

    Column(modifier.fillMaxSize()) {
        EditorTopBar(
            title = stringResource(
                if (state.isNew) {
                    R.string.command_editor_new_title
                } else {
                    R.string.command_editor_edit_title
                }
            ),
            onCancel = guard::leave,
            confirmLabel = stringResource(R.string.command_editor_save),
            onConfirm = { viewModel.save() },
            confirmEnabled = state.canSave,
            busy = state.saving,
            cancelEnabled = !state.saving
        )
        CommandEditorForm(
            state = state,
            actions = EditorActions(
                setName = viewModel::setName,
                setKeepOutOfGit = viewModel::setKeepOutOfGit,
                setAgentsCanUse = viewModel::setAgentsCanUse,
                setDescription = viewModel::setDescription,
                setBody = viewModel::setBody,
                place = viewModel::place,
                convert = {
                    guard.before(
                        save = { viewModel.save(thenConvert = true) },
                        go = viewModel::convert
                    )
                }.takeIf { viewModel.canConvert },
                delete = { confirmingDelete = true }
            )
        )
    }
    if (confirmingDelete) {
        LpmAlert(
            title = stringResource(
                R.string.command_editor_delete_title,
                state.draft.original?.name.orEmpty()
            ),
            message = stringResource(R.string.command_editor_delete_message),
            buttons = listOf(
                AlertButton(stringResource(R.string.delete), AlertRole.Destructive) {
                    viewModel.delete()
                },
                AlertButton(stringResource(R.string.cancel), AlertRole.Cancel)
            ),
            onDismissRequest = { confirmingDelete = false }
        )
    }
}

@Composable
private fun problemText(problem: CommandProblem): String = when (problem) {
    CommandProblem.NoName -> stringResource(R.string.command_issue_no_name)

    CommandProblem.NameChars -> stringResource(R.string.command_issue_name_chars)

    CommandProblem.NoPrompt -> stringResource(R.string.command_issue_no_prompt)

    is CommandProblem.Taken -> problem.folder?.let {
        stringResource(R.string.command_issue_taken, problem.name, it)
    } ?: stringResource(R.string.command_issue_taken_no_folder, problem.name)
}
