package cx.lpm.mobile.feature.actions.popup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.ActionPageView
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.PresentationScope

/**
 * An action's app (iOS `ActionAppScreen`), opened by a tap on its button in place of
 * running a command: the page the Mac made filling a full-height sheet under a bar with
 * its title, how old its data is, Refresh and Done. It asks again every `refresh`
 * seconds while it's open, and runs the project's actions the page asks for; one that
 * opens a terminal closes the sheet for [onSpawnedTerminal]. [onOpenFile] shows a failed
 * test's file. [fixRows] hand a page that couldn't be made, or its errors, to an agent.
 */
@Composable
fun ActionAppSheet(
    project: String,
    action: Action,
    session: SessionKey,
    onDismiss: () -> Unit,
    onOpenFile: (FilePreviewKey) -> Unit,
    modifier: Modifier = Modifier,
    onSpawnedTerminal: ((TerminalInfo) -> Unit)? = null,
    fixRows: AppFixRowsSlot? = null
) {
    PresentationScope {
        ActionAppSheetContent(
            project,
            action,
            session,
            onDismiss,
            onOpenFile,
            onSpawnedTerminal,
            fixRows,
            modifier
        )
    }
}

@Composable
private fun ActionAppSheetContent(
    project: String,
    action: Action,
    session: SessionKey,
    onDismiss: () -> Unit,
    onOpenFile: (FilePreviewKey) -> Unit,
    onSpawnedTerminal: ((TerminalInfo) -> Unit)?,
    fixRows: AppFixRowsSlot?,
    modifier: Modifier = Modifier,
    viewModel: ActionPopupViewModel =
        hiltViewModel<ActionPopupViewModel, ActionPopupViewModel.Factory>(
            key = "app:$session:$project:${action.name}",
            creationCallback = { it.create(project, action, session, ActionPageView.Tab) }
        ),
    runs: ActionPageRunViewModel = pageRuns(session, project, action, ActionPageView.Tab)
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val sheet = rememberModalSheetState()
    val open by rememberUpdatedState(onSpawnedTerminal)
    val spawn: ((TerminalInfo) -> Unit)? = onSpawnedTerminal?.let {
        { terminal ->
            onDismiss()
            open?.invoke(terminal)
        }
    }
    var showsErrors by rememberSaveable { mutableStateOf(false) }
    val fix: (@Composable (Int, () -> String?) -> Unit)? =
        if (state.canFix && fixRows != null && spawn != null) {
            { detail, prompt -> fixRows(session, project, detail, prompt, spawn) }
        } else {
            null
        }
    RefreshTicker(state.popup.content?.refresh ?: 0, viewModel::tick)
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        ActionPopupScreen(
            state = state,
            project = project,
            action = action.name,
            onRefresh = viewModel::reload,
            onDone = { sheet.dismiss(onDismiss) },
            onPageFail = viewModel::pageFailed,
            view = ActionPageView.Tab,
            fileReader = viewModel.pageFiles,
            onMessage = { message, answer -> runs.ask(message, viewModel::reload, spawn, answer) },
            onErrors = viewModel::pageReported,
            onShowErrors = { showsErrors = true },
            fixRows = fix
        )
    }
    if (showsErrors && state.popup.errors.errors.isNotEmpty()) {
        ActionPageErrorsSheet(
            title = state.title,
            action = action.name,
            list = state.popup.errors,
            onClear = {
                showsErrors = false
                viewModel.clearErrors()
            },
            onDismiss = { showsErrors = false },
            fixRows = fix
        )
    }
    val step by runs.step.collectAsStateWithLifecycle()
    ActionPageRunHost(
        step = step,
        project = project,
        session = session,
        onSubmitInputs = runs::submitInputs,
        onConfirm = runs::confirm,
        onDismiss = runs::dismiss,
        onOpenFile = onOpenFile,
        onSpawnedTerminal = onSpawnedTerminal,
        fixRows = fixRows
    )
}
