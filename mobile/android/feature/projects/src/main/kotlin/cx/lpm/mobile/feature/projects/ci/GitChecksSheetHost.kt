package cx.lpm.mobile.feature.projects.ci

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot

/** The key the project's CI view model goes by, so the menu and the Git section share one. */
internal fun gitChecksKey(project: String, session: SessionKey) = "git-checks:$session:$project"

/**
 * The CI sheet over [viewModel], from the project menu or the project's Git section.
 * [onSpawnedTerminal] is told about the tab a fix opens. What it said about a merge is
 * forgotten once it closes. Going back to the base branch closes it, or it says why the
 * folder stayed, unless it's [nested] in a sheet that does.
 */
@Composable
fun GitChecksSheetHost(
    project: String,
    session: SessionKey,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    actionInputs: ActionInputsSlot,
    onDismiss: () -> Unit,
    nested: Boolean = false,
    viewModel: GitChecksViewModel =
        hiltViewModel<GitChecksViewModel, GitChecksViewModel.Factory>(
            key = gitChecksKey(project, session),
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(viewModel) {
        viewModel.loadAgents()
        viewModel.forgetLogs()
    }
    DisposableEffect(viewModel) {
        onDispose { viewModel.forgetMerge() }
    }
    GitChecksSheet(
        state = state,
        fix = CiFixActions(
            start = { viewModel.fix(it, onSpawnedTerminal) },
            startUntilGreen = { viewModel.fixUntilGreen(it, onSpawnedTerminal) },
            stopLoop = viewModel::stopFixLoop,
            resolve = { viewModel.resolve(it, onSpawnedTerminal) },
            submitInputs = { viewModel.submitInputs(it, onSpawnedTerminal) },
            confirm = { viewModel.confirm(onSpawnedTerminal) },
            dismissStep = viewModel::dismissStep
        ),
        onRerun = viewModel::rerun,
        logs = CheckLogs(load = viewModel::loadLog),
        onDismiss = onDismiss,
        actionInputs = actionInputs,
        merge = viewModel.mergeActions()
    )
    if (nested) return
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(viewModel) { viewModel.switched.collect { dismiss() } }
    state.baseSwitch.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.ci_merged_switch_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissSwitchError
        )
    }
}

internal fun GitChecksViewModel.mergeActions() = CiMergeActions(
    merge = ::merge,
    bypass = ::bypassAndMerge,
    mergeWhenReady = ::mergeWhenReady,
    cancelWhenReady = ::cancelMergeWhenReady,
    pickMethod = ::pickMergeMethod,
    reload = ::load,
    updateBranch = ::updateBranch,
    push = ::push,
    switchToBase = ::switchToBase
)
