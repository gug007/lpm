package cx.lpm.mobile.feature.projects.menu

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.WorkStatusChoice
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.about.ProjectAboutSheet
import cx.lpm.mobile.feature.projects.detail.TabRenameAlert

/** The alert or sheet the project menu has open. */
sealed interface MenuDialog {
    data object Rename : MenuDialog

    data object About : MenuDialog

    /** On a terminal's screen Rename names that tab, not the project. */
    data class RenameTab(val terminal: TerminalInfo) : MenuDialog

    data object Discard : MenuDialog

    data object TerminalSettings : MenuDialog

    data class StatusNote(val choice: WorkStatusChoice) : MenuDialog
}

/**
 * The project menu's presentations: Rename (seeded with the current label) or, on a
 * terminal's screen, Rename Tab, the
 * discard confirmation, a status's note prompt, Terminal Settings, and a failed Git
 * op's alert.
 */
@Composable
fun ProjectMenuDialogs(
    dialog: MenuDialog?,
    state: ProjectMenuUiState,
    project: Project,
    onRename: (String) -> Unit,
    onSaveAbout: (String) -> Unit,
    onRenameTab: (TerminalInfo, String) -> Unit,
    onDiscard: () -> Unit,
    onStatus: (WorkStatusInput) -> Unit,
    onDismissOpError: () -> Unit,
    onPushAgain: (GitOpError.Repush) -> Unit,
    onResolve: () -> Unit,
    onUndoPull: () -> Unit,
    terminalSettings: @Composable (onDismiss: () -> Unit) -> Unit,
    onDismiss: () -> Unit
) {
    var name by remember(dialog) { mutableStateOf(project.label) }
    val cancel = AlertButton(stringResource(R.string.cancel), AlertRole.Cancel)
    when (dialog) {
        null -> Unit

        MenuDialog.Rename -> LpmAlert(
            title = stringResource(R.string.rename_project_title),
            message = stringResource(R.string.rename_project_message),
            textField = {
                AlertTextField(name, { name = it }, stringResource(R.string.rename_project_field))
            },
            buttons = listOf(cancel, AlertButton(stringResource(R.string.save)) { onRename(name) }),
            onDismissRequest = onDismiss
        )

        MenuDialog.About -> ProjectAboutSheet(
            project = project,
            editing = true,
            onSave = onSaveAbout,
            onDismiss = onDismiss
        )

        is MenuDialog.RenameTab -> TabRenameAlert(
            term = dialog.terminal,
            onRename = { onRenameTab(dialog.terminal, it) },
            onDismiss = onDismiss
        )

        MenuDialog.Discard -> LpmConfirmationDialog(
            title = state.discard.title,
            message = state.discard.message,
            buttons = listOf(
                AlertButton(
                    state.discard.confirm,
                    AlertRole.Destructive,
                    onClick = onDiscard
                )
            ),
            onDismissRequest = onDismiss
        )

        MenuDialog.TerminalSettings -> terminalSettings(onDismiss)

        is MenuDialog.StatusNote -> WorkStatusNotePrompt(
            project = project,
            choice = dialog.choice,
            onSave = onStatus,
            onDismiss = onDismiss
        )
    }
    val error = state.opError
    if (dialog == null && error != null) {
        val conflicts = error.conflicts.takeIf { state.canResolveConflicts }
        LpmAlert(
            title = error.title,
            message = error.message,
            buttons = listOfNotNull(
                error.repush?.let { AlertButton(it.label) { onPushAgain(it) } },
                conflicts?.let {
                    AlertButton(stringResource(R.string.git_op_resolve), onClick = onResolve)
                },
                conflicts?.takeIf { it == GitOpError.Conflicts.Stopped }?.let {
                    AlertButton(stringResource(R.string.git_op_undo_pull), onClick = onUndoPull)
                },
                AlertButton(stringResource(R.string.ok), AlertRole.Cancel)
            ),
            onDismissRequest = onDismissOpError
        )
    }
}
