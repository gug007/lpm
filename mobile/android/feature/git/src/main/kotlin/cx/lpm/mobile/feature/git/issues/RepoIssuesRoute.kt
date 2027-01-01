package cx.lpm.mobile.feature.git.issues

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.GitIssuesKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.navigation.SheetStack
import cx.lpm.mobile.core.navigation.rememberSheetNavigator

/**
 * The Git section's Issues row: the list, and "Start on #N" over it for the issue
 * picked. [onStart] gets the project the agent works in.
 */
@Composable
fun RepoIssuesRoute(
    key: GitIssuesKey,
    onBack: () -> Unit,
    onStart: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: RepoIssuesViewModel =
        hiltViewModel<RepoIssuesViewModel, RepoIssuesViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val refreshing by viewModel.refreshing.collectAsStateWithLifecycle()
    var picked by remember { mutableStateOf<RepoIssue?>(null) }
    RepoIssuesScreen(
        state = state,
        refreshing = refreshing,
        modifier = modifier,
        actions = RepoIssuesActions(
            back = onBack,
            search = viewModel::search,
            refresh = viewModel::refresh,
            pick = { picked = it }
        )
    )
    picked?.let { issue ->
        PresentationScope {
            IssueStartSheet(
                project = key.project,
                session = key.session,
                issue = issue,
                onStart = onStart,
                onDismiss = { picked = null }
            )
        }
    }
}

@Composable
private fun IssueStartSheet(
    project: String,
    session: SessionKey,
    issue: RepoIssue,
    onStart: (String) -> Unit,
    onDismiss: () -> Unit,
    viewModel: IssueStartViewModel =
        hiltViewModel<IssueStartViewModel, IssueStartViewModel.Factory>(
            creationCallback = { it.create(project, session, issue) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val sheet = rememberModalSheetState()
    val pages = rememberSheetNavigator(IssueStartPage.Form)
    val haptics = LocalHapticFeedback.current
    ModalSheet(
        onDismissRequest = { if (!state.form.starting) onDismiss() },
        state = sheet
    ) {
        SheetStack(pages) { page ->
            when (page) {
                IssueStartPage.Form -> IssueStartForm(
                    issue = issue,
                    state = state,
                    actions = IssueStartActions(
                        cancel = { sheet.dismiss(onDismiss) },
                        start = {
                            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                            viewModel.start { started ->
                                haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                                sheet.dismiss {
                                    onDismiss()
                                    onStart(started)
                                }
                            }
                        },
                        pickAgent = viewModel::pickAgent,
                        chooseModel = viewModel::chooseModel,
                        chooseEffort = viewModel::chooseEffort,
                        setPlace = viewModel::setPlace,
                        setClosesIssue = viewModel::setClosesIssue,
                        openStartFrom = { pages.push(IssueStartPage.StartFrom) },
                        startFrom = viewModel::startFrom,
                        setPrompt = viewModel::setPrompt
                    )
                )

                IssueStartPage.StartFrom -> state.start?.let { start ->
                    StartFromPage(
                        start = start,
                        from = state.form.from,
                        onPick = {
                            viewModel.startFrom(it)
                            pages.back()
                        },
                        onBack = pages::back
                    )
                }
            }
        }
    }
}

private enum class IssueStartPage { Form, StartFrom }
