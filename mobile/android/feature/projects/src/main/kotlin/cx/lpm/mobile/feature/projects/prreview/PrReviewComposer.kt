package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrReviewDraft
import cx.lpm.mobile.core.model.PrVerdict
import cx.lpm.mobile.feature.projects.R

/**
 * The review at the foot of a pull request (iOS `PrReviewComposer`): Comment, Approve or
 * Request changes, a summary, the notes left on lines, and Submit review. On your own
 * pull request GitHub only takes a comment.
 */
@Composable
internal fun PrReviewComposer(
    state: PullRequestUiState,
    mine: Boolean,
    onDraft: (PrReviewDraft) -> Unit,
    onFiles: () -> Unit,
    onSubmit: () -> Unit
) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val draft = state.draft ?: PrReviewDraft(if (mine) PrVerdict.COMMENT else PrVerdict.APPROVE)
    val verdict = if (mine) PrVerdict.COMMENT else draft.verdict
    val noteCount = state.notes.size
    val sending = state.submitting
    val body = draft.body.trim()
    // GitHub wants words with Request changes, and something with Comment.
    val ready = when (verdict) {
        PrVerdict.APPROVE -> true
        PrVerdict.CHANGES -> body.isNotEmpty()
        PrVerdict.COMMENT -> body.isNotEmpty() || noteCount > 0
    }
    val error = state.submitError
    val footer = when {
        error != null -> error
        mine -> stringResource(R.string.pr_mine_footer)
        verdict == PrVerdict.CHANGES && body.isEmpty() -> stringResource(R.string.pr_changes_footer)
        else -> null
    }
    ListSection(
        header = stringResource(R.string.pr_your_review),
        footer = footer,
        footerColor = if (error != null) colors.red else colors.secondaryLabel
    ) {
        if (!mine) {
            ListRow {
                SegmentedControl(
                    options = PrVerdict.entries.map { it.title },
                    selectedIndex = PrVerdict.entries.indexOf(draft.verdict),
                    onSelect = { onDraft(draft.copy(verdict = PrVerdict.entries[it])) },
                    modifier = Modifier.weight(1f)
                )
            }
        }
        ListRow {
            PlainTextField(
                value = draft.body,
                onValueChange = { onDraft(draft.copy(verdict = verdict, body = it)) },
                placeholder = stringResource(
                    when (verdict) {
                        PrVerdict.APPROVE -> R.string.pr_placeholder_approve
                        PrVerdict.CHANGES -> R.string.pr_placeholder_changes
                        PrVerdict.COMMENT -> R.string.pr_placeholder_comment
                    }
                ),
                modifier = Modifier.weight(1f),
                minLines = 3,
                maxLines = 8
            )
        }
        if (state.newCommits) {
            ListRow {
                LinkButton(
                    text = stringResource(R.string.pr_new_commits),
                    onClick = onFiles,
                    icon = painterResource(DesignR.drawable.ic_error),
                    color = colors.orange
                )
            }
        }
        if (noteCount > 0) {
            ListRow {
                LinkButton(
                    text = pluralStringResource(R.plurals.pr_notes_go, noteCount, noteCount),
                    onClick = onFiles,
                    icon = painterResource(DesignR.drawable.ic_chat_bubble)
                )
            }
        }
        ProminentButton(
            text = stringResource(if (sending) R.string.pr_sending else R.string.pr_submit),
            onClick = {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                if (mine) onDraft(PrReviewDraft(PrVerdict.COMMENT, draft.body))
                onSubmit()
            },
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            busy = sending,
            enabled = ready && !sending,
            containerColor = when (verdict) {
                PrVerdict.APPROVE -> colors.green
                PrVerdict.CHANGES -> colors.orange
                PrVerdict.COMMENT -> colors.tint
            }
        )
    }
}
