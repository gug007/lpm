package cx.lpm.mobile.feature.projects.ci

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.MergedPullRequest
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.pullRequestNumber
import cx.lpm.mobile.core.navigation.ExpandSheet
import cx.lpm.mobile.core.ui.CiStateIcon
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot
import kotlinx.coroutines.delay

/**
 * Merging the pull request at [url] a create sheet just opened (iOS
 * `GitCreatedMergeSections`, the desktop's merge panel under "Pull request #N created"):
 * how its checks stand, opening the CI sheet, then that sheet's merge controls. Once
 * merged it keeps saying so until the sheet closes, with a way back to the base branch
 * when [offersSwitch]: that sheet closes once it's there, or says why the folder stayed.
 * [onSpawnedTerminal] gets the tab a fix opened.
 */
@Composable
fun GitCreatedMergeSections(
    session: SessionKey,
    project: String,
    url: String,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    actionInputs: ActionInputsSlot,
    offersSwitch: Boolean = true,
    viewModel: GitChecksViewModel =
        hiltViewModel<GitChecksViewModel, GitChecksViewModel.Factory>(
            key = gitChecksKey(project, session),
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var showChecks by rememberSaveable(url) { mutableStateOf(false) }
    DisposableEffect(viewModel) {
        onDispose { viewModel.forgetMerge() }
    }
    ExpandSheet(tall = state.canMerge)
    HapticEffect(state.mergeFeedback)
    GitCreatedMerge(
        state = state,
        url = url,
        merge = viewModel.mergeActions(),
        offersSwitch = offersSwitch,
        onShowChecks = { showChecks = true }
    )
    if (showChecks) {
        GitChecksSheetHost(
            project = project,
            session = session,
            onSpawnedTerminal = onSpawnedTerminal,
            actionInputs = actionInputs,
            onDismiss = { showChecks = false },
            nested = true
        )
    }
}

/**
 * [GitCreatedMergeSections]' content. It asks every 3 s until GitHub lists the new pull
 * request's checks, which is a moment after it opens: until then it looks ready to merge.
 */
@Composable
internal fun GitCreatedMerge(
    state: GitChecksUiState,
    url: String,
    merge: CiMergeActions,
    offersSwitch: Boolean = true,
    onShowChecks: () -> Unit
) {
    if (!state.canMerge) return
    val number = remember(url) { pullRequestNumber(url) }
    // Another branch's pull request isn't this one.
    val checks = state.checks?.takeIf { it.pr != null && it.pr?.number == number }
    val verdict = checks?.verdict
    // Kept, as the CI sheet over this one forgets it when it closes.
    var merged by remember(url) { mutableStateOf<MergedPullRequest?>(null) }
    var listing by remember(url) { mutableStateOf(true) }

    val haptics = LocalHapticFeedback.current
    LaunchedEffect(state.merged) {
        val landed = state.merged?.takeIf { merged == null && it.number == number }
            ?: return@LaunchedEffect
        merged = landed
        haptics.performHapticFeedback(HapticFeedbackType.Confirm)
    }
    val current by rememberUpdatedState(verdict)
    val reload by rememberUpdatedState(merge.reload)
    LaunchedEffect(url, merged != null) {
        if (merged != null) return@LaunchedEffect
        reload()
        delay(ANSWER_MS)
        var asked = 0L
        while (true) {
            val hurry = current == null && asked < LISTED_WITHIN_MS
            listing = hurry
            if (current == null || current == CiCheck.State.PENDING) reload()
            val wait = if (hurry) LISTING_MS else FOLLOW_MS
            delay(wait)
            asked += wait
        }
    }

    val done = merged
    when {
        done != null ->
            GitMergedSection(done, state.baseSwitch, offersSwitch, merge.switchToBase)

        checks != null && verdict != null -> {
            ChecksSection(checks, verdict, onShowChecks)
            GitMergeSection(state, checks, merge, closable = true)
        }

        listing -> ListSection {
            ListRow(
                leading = { ActivityIndicator(size = ActivityIndicatorSize.Small) },
                leadingSlot = ChecksSlot
            ) {
                Text(
                    text = stringResource(R.string.ci_created_listing, forge(url)),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }

        checks != null -> GitMergeSection(state, checks, merge, closable = true)
    }
}

/** "2 running" or "1 failing", opening the CI sheet with its logs and fixes. */
@Composable
private fun ChecksSection(checks: GitChecks, verdict: CiCheck.State, onClick: () -> Unit) {
    ListSection(
        footer = if (verdict == CiCheck.State.FAIL) {
            stringResource(R.string.ci_created_failing)
        } else {
            null
        }
    ) {
        ListRow(
            onClick = onClick,
            leading = { CiStateIcon(verdict) },
            leadingSlot = ChecksSlot,
            trailing = { DisclosureChevron() }
        ) {
            Text(
                text = checks.label,
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.body
            )
        }
    }
}

private fun forge(url: String) = if ("/-/merge_requests/" in url) "GitLab" else "GitHub"

private val ChecksSlot = ListLeadingSlot(width = 22.dp, spacing = 10.dp)
private const val ANSWER_MS = 1_000L
private const val LISTING_MS = 3_000L
private const val FOLLOW_MS = 20_000L

/** How long a pull request without checks counts as still being listed. */
private const val LISTED_WITHIN_MS = 15_000L
