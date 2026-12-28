package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.feature.projects.remove.RemoveCopiesQuestion
import cx.lpm.mobile.feature.projects.remove.ReviewChangesSlot

/** [CopySetupSection] while the [project]'s setup runs. */
@Composable
internal fun CopySetupHost(key: ProjectKey, project: Project?) {
    val setup = project?.setup ?: return
    val viewModel = copyWorkViewModel(key)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    CopySetupSection(
        setup = setup,
        state = state,
        onShowOutput = { viewModel.showsOutput.value = true },
        onStop = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.stopSetup()
        }
    )
}

@Composable
internal fun CopyMergeRowHost(key: ProjectKey) {
    val viewModel = copyWorkViewModel(key)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    CopyMergeRow(state, onLook = viewModel::look, onOpen = { viewModel.asksMerge.value = true })
}

/**
 * What the project screen shows over itself for a copy: what its setup prints, and the
 * questions around merging it into the project it was made from.
 */
@Composable
internal fun CopyWorkSheets(
    key: ProjectKey,
    onOpenProject: (String) -> Unit,
    onRemove: () -> Unit,
    reviewChanges: ReviewChangesSlot
) {
    val viewModel = copyWorkViewModel(key)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val showsOutput by viewModel.showsOutput.collectAsStateWithLifecycle()
    val asksMerge by viewModel.asksMerge.collectAsStateWithLifecycle()
    var removing by remember { mutableStateOf<String?>(null) }
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(state.outcome) {
        if (state.outcome is CopyMergeOutcome.Merged) {
            haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        }
    }
    if (showsOutput) {
        CopySetupOutputSheet(
            state = state,
            onRead = viewModel::readOutput,
            onStopReading = viewModel::stopReading,
            onDismiss = { viewModel.showsOutput.value = false }
        )
    }
    removing?.let { copy ->
        RemoveCopiesQuestion(
            session = key.session,
            copies = listOf(copy),
            onDismiss = { removing = null },
            reviewChanges = reviewChanges,
            onRemove = onRemove
        )
    }
    val copy = state.copy ?: return
    val merge = state.merge
    if (asksMerge && merge != null) {
        CopyMergeQuestion(
            copy = copy,
            merge = merge,
            original = state.originalLabel,
            onMerge = {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                viewModel.merge()
            },
            onDismiss = { viewModel.asksMerge.value = false }
        )
    }
    state.outcome?.let { outcome ->
        CopyMergeOutcomeAlert(
            copy = copy,
            outcome = outcome,
            original = state.originalLabel,
            onOpenOriginal = { onOpenProject(copy.parentName) }.takeIf { state.hasOriginal },
            onRemove = { removing = copy.name },
            onDismiss = viewModel::outcomeRead
        )
    }
}
