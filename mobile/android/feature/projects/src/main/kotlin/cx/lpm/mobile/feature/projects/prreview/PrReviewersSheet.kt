package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrReviewerChoices
import cx.lpm.mobile.core.navigation.PrReviewersKey
import cx.lpm.mobile.feature.projects.R

/**
 * Who reviews your pull request (iOS `PrReviewersSheet`): everyone with access to the
 * repository, those asked checked, with where the ones who reviewed stand. Save asks
 * the new ones and stops asking the ones unchecked.
 */
@Composable
fun PrReviewersRoute(
    key: PrReviewersKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PullRequestViewModel =
        hiltViewModel<PullRequestViewModel, PullRequestViewModel.Factory>(
            creationCallback = { it.create(key.project, key.number, key.session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val dismiss by rememberUpdatedState(onDismiss)
    val haptics = LocalHapticFeedback.current
    var picked by remember { mutableStateOf<Set<String>?>(null) }
    var query by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(Unit) { viewModel.loadReviewers() }
    val choices = state.choices
    var shown by remember { mutableStateOf<PrReviewerChoices?>(null) }
    LaunchedEffect(choices) {
        if (choices == null) return@LaunchedEffect
        picked = choices.keeping(picked, shown)
        shown = choices
    }
    LaunchedEffect(state.reviewersSaved) {
        if (!state.reviewersSaved) return@LaunchedEffect
        viewModel.reviewersSaved()
        haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        dismiss()
    }
    val changes = changes(choices, picked)
    Column(modifier.fillMaxSize()) {
        PrSheetBar(
            title = stringResource(R.string.pr_reviewers),
            leading = {
                GlassCapsuleButton(text = stringResource(R.string.cancel), onClick = onDismiss)
            },
            trailing = {
                if (state.savingReviewers) {
                    PrBarSpinner()
                } else {
                    GlassCapsuleButton(
                        text = stringResource(R.string.save),
                        onClick = { changes?.let { viewModel.saveReviewers(it.first, it.second) } },
                        enabled = changes != null,
                        textStyle = LpmTheme.typography.headline
                    )
                }
            }
        )
        val error = state.choicesError
        when {
            choices != null -> ReviewerList(
                choices = choices,
                picked = picked.orEmpty(),
                query = query,
                onQuery = { query = it },
                error = state.reviewerError,
                enabled = !state.savingReviewers,
                onToggle = { login ->
                    val set = picked.orEmpty()
                    picked = if (login in set) set - login else set + login
                }
            )

            error != null -> ListSection(Modifier.padding(top = 8.dp)) {
                PrErrorRow(error, onRetry = viewModel::loadReviewers)
            }

            else -> PrCentered { ActivityIndicator() }
        }
    }
}

/** Who to ask and who to stop asking; null while nothing changed. */
private fun changes(
    choices: PrReviewerChoices?,
    picked: Set<String>?
): Pair<List<String>, List<String>>? {
    if (choices == null || picked == null) return null
    val asked = choices.requested.toSet()
    val add = (picked - asked).sorted()
    val remove = (asked - picked).sorted()
    return if (add.isEmpty() && remove.isEmpty()) null else add to remove
}

@Composable
private fun ReviewerList(
    choices: PrReviewerChoices,
    picked: Set<String>,
    query: String,
    onQuery: (String) -> Unit,
    error: String?,
    enabled: Boolean,
    onToggle: (String) -> Unit
) {
    val colors = LpmTheme.colors
    val shown = choices.candidates.filter {
        query.isEmpty() || it.contains(query, ignoreCase = true)
    }
    Column(Modifier.fillMaxWidth()) {
        SearchField(
            query = query,
            onQueryChange = onQuery,
            placeholder = stringResource(R.string.pr_reviewers_search),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
        )
        Column(
            Modifier
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            ListSection(
                footer = when {
                    error != null -> error
                    choices.candidates.isEmpty() -> stringResource(R.string.pr_reviewers_none)
                    else -> stringResource(R.string.pr_reviewers_footer)
                },
                footerColor = if (error != null) colors.red else colors.secondaryLabel
            ) {
                shown.forEach { login ->
                    val on = login in picked
                    val reviewed = choices.reviewed.firstOrNull { it.login == login }
                    ListRow(
                        modifier = Modifier.semantics(mergeDescendants = true) { selected = on },
                        onClick = { onToggle(login) },
                        enabled = enabled,
                        trailing = {
                            if (on) {
                                Icon(
                                    painter = painterResource(DesignR.drawable.ic_check),
                                    contentDescription = null,
                                    tint = colors.tint,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    ) {
                        Column(
                            Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(login, style = LpmTheme.typography.body, color = colors.label)
                            if (reviewed != null) {
                                Text(
                                    reviewed.label,
                                    style = LpmTheme.typography.caption1,
                                    color = colors.secondaryLabel
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
