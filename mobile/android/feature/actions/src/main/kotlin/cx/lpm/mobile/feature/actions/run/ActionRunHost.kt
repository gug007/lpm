package cx.lpm.mobile.feature.actions.run

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.ui.RunConfirmAlert
import cx.lpm.mobile.feature.actions.popup.ActionAppSheet
import cx.lpm.mobile.feature.actions.popup.AppFixRowsSlot

/**
 * Runs the actions picked from a project's ⚡ sheet, on the screen under it: the
 * inputs sheet, the "Run …?" confirmation, a background run's live output, and the
 * app an action opens in place of a run.
 * [onSpawnedTerminal] opens a terminal a terminal action starts on the Mac, and
 * [onOpenFile] a failed test's file; [fixRows] hand a broken mini app to an agent.
 */
@Composable
fun ActionRunHost(
    project: String,
    session: SessionKey,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    onOpenFile: (FilePreviewKey) -> Unit,
    fixRows: AppFixRowsSlot? = null,
    viewModel: ActionRunViewModel =
        hiltViewModel<ActionRunViewModel, ActionRunViewModel.Factory>(
            key = "action-run:$session:$project",
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val spawned by rememberUpdatedState(onSpawnedTerminal)
    val onSpawn: (TerminalInfo) -> Unit = remember { { spawned(it) } }
    LaunchedEffect(state.picked) {
        if (state.picked) viewModel.runPicked(onSpawn)
    }
    when (val step = state.step) {
        is RunStep.Inputs -> ActionInputsSheet(
            action = step.action,
            onSubmit = { viewModel.submitInputs(it, onSpawn) },
            onDismiss = { viewModel.dismiss(step) }
        )

        is RunStep.Confirm -> RunConfirmAlert(
            action = step.action,
            values = step.values,
            onRun = { viewModel.confirm(onSpawn) },
            onDismiss = { viewModel.dismiss(step) }
        )

        is RunStep.App -> ActionAppSheet(
            project = project,
            action = step.action,
            session = session,
            onDismiss = { viewModel.dismiss(step) },
            onOpenFile = onOpenFile,
            onSpawnedTerminal = onSpawn,
            fixRows = fixRows
        )

        is RunStep.Background -> BackgroundRunSheet(
            project = project,
            runId = step.runId,
            label = step.label,
            session = session,
            onDismiss = { viewModel.dismiss(step) },
            onOpenFile = onOpenFile
        )

        null -> Unit
    }
}
