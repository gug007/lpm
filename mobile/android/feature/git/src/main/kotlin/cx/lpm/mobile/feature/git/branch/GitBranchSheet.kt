package cx.lpm.mobile.feature.git.branch

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.navigation.GitBranchKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.BarSpinner
import cx.lpm.mobile.feature.git.ui.SheetBar

/** The switch-branch sheet's content, wired to its ViewModel; it closes after a switch. */
@Composable
fun GitBranchRoute(
    key: GitBranchKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: GitBranchViewModel = hiltViewModel<GitBranchViewModel, GitBranchViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var naming by remember { mutableStateOf(false) }
    var asked by remember { mutableStateOf<GitBranch?>(null) }
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(state.switched) { if (state.switched) dismiss() }
    GitBranchSheet(
        state = state,
        onDismiss = onDismiss,
        onNewBranch = { naming = true },
        onCheckout = { if (state.working.isEmpty()) viewModel.checkout(it) else asked = it },
        onRetry = viewModel::retry,
        modifier = modifier
    )
    asked?.let { branch ->
        BusySwitchAlert(
            branch = branch.name,
            agents = remember(branch) { state.working },
            onSwitch = { viewModel.checkout(branch) },
            onDismiss = { asked = null }
        )
    }
    if (naming) {
        PresentationScope {
            NewBranchSheet(
                state = state,
                onCreate = viewModel::createBranch,
                onDismissError = viewModel::dismissError,
                onDismiss = { naming = false }
            ) { onPick, onBack -> BranchIssuePage(key, onPick, onBack) }
        }
    }
    val error = state.error
    if (state.branches != null && error != null && !naming) {
        LpmAlert(
            title = stringResource(R.string.git_branch_switch_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissError
        )
    }
}

/**
 * "Switch Branch" (iOS `GitBranchSheet`): Cancel and "+" over the local branches,
 * then remote-only ones; or the list's loading, failure or empty state.
 */
@Composable
fun GitBranchSheet(
    state: GitBranchUiState,
    onDismiss: () -> Unit,
    onNewBranch: () -> Unit,
    onCheckout: (GitBranch) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier.fillMaxSize()) {
        SheetBar(
            title = stringResource(R.string.git_branch_title),
            leading = {
                GlassCapsuleButton(text = stringResource(R.string.cancel), onClick = onDismiss)
            },
            trailing = {
                if (state.creating) {
                    BarSpinner()
                } else {
                    GlassIconButton(
                        icon = painterResource(DesignR.drawable.ic_add),
                        contentDescription = stringResource(R.string.git_branch_new),
                        onClick = onNewBranch,
                        iconSize = 30.dp
                    )
                }
            }
        )
        val branches = state.branches
        when {
            !branches.isNullOrEmpty() -> BranchList(state, onCheckout)

            branches == null && state.error != null -> Centered {
                EmptyState(
                    title = stringResource(R.string.git_branch_load_failed),
                    icon = painterResource(DesignR.drawable.ic_warning),
                    description = {
                        Text(
                            text = state.error,
                            style = LpmTheme.typography.body,
                            color = LpmTheme.colors.secondaryLabel,
                            textAlign = TextAlign.Center
                        )
                    },
                    actions = {
                        CapsuleButton(
                            text = stringResource(R.string.git_retry),
                            onClick = onRetry,
                            prominent = true,
                            textStyle = LpmTheme.typography.body
                        )
                    }
                )
            }

            branches == null -> Centered {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    ActivityIndicator()
                    Text(
                        text = stringResource(R.string.git_branch_loading),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }

            else -> Centered {
                EmptyState(
                    title = stringResource(R.string.git_branch_none),
                    icon = painterResource(DesignR.drawable.ic_call_split)
                )
            }
        }
    }
}

@Composable
private fun BranchList(state: GitBranchUiState, onCheckout: (GitBranch) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    val found = listOf(
        R.string.git_branch_local to state.local,
        R.string.git_branch_remote to state.remote
    )
        .map { (header, branches) ->
            header to branches.filter { it.name.contains(query.trim(), ignoreCase = true) }
        }
        .filter { it.second.isNotEmpty() }
    Column {
        SearchField(
            query = query,
            onQueryChange = { query = it },
            placeholder = stringResource(R.string.issue_start_from_search),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
        )
        if (found.isEmpty()) {
            NoBranchFound(query, Modifier.fillMaxSize().imePadding())
            return@Column
        }
        Column(
            Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            found.forEach { (header, branches) ->
                ListSection(header = stringResource(header), headerStyle = ListHeaderStyle.Title) {
                    branches.forEach { branch ->
                        BranchRow(
                            branch = branch,
                            current = state.isCurrent(branch),
                            checkingOut = state.checkingOut,
                            loading = state.loading,
                            pull = state.pulls[branch.name],
                            onClick = { onCheckout(branch) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Centered(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { content() }
}
