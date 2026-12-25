package cx.lpm.mobile.feature.files.browser

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.navigation.ProjectFilesKey

/** [FindFileScreen] wired to the project's file index, starting from [name]. */
@Composable
fun FindFileRoute(
    key: ProjectFilesKey,
    name: String,
    onOpenFile: (String) -> Unit,
    onOpenFolder: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: ProjectFilesViewModel =
        hiltViewModel<ProjectFilesViewModel, ProjectFilesViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(name) { viewModel.find(name) }
    FindFileScreen(
        state = state,
        actions = ProjectFilesActions(
            back = onClose,
            search = viewModel::setQuery,
            openFolder = onOpenFolder,
            openFile = { path ->
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                onOpenFile(path)
            }
        ),
        modifier = modifier
    )
}
