package cx.lpm.mobile.feature.projects.remove

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** What removing one copy deletes, and the work that exists only in it. */
@Composable
internal fun RemoveCopySections(copy: CopyRemoval, onReview: () -> Unit) {
    ListSection(spacing = ListSectionSpacing.Compact) {
        ListRow {
            Text(deletesText(copy.project, copy.keepsBranch), style = LpmTheme.typography.body)
        }
        cleanupNote(listOf(copy.cleanup))?.let { NoteRow(it) }
        CopyActivityLine(copy.project)
    }
    if (copy.checking) {
        ListSection(spacing = ListSectionSpacing.Compact) { CheckingCopiesLine() }
        return
    }
    if (copy.isUnknown) {
        ListSection(spacing = ListSectionSpacing.Compact) { UncheckedCopyLine() }
    }
    val work = copy.lost
    if (work.isNotEmpty()) {
        ListSection(
            header = stringResource(
                if (copy.isUnknown) {
                    R.string.project_remove_last_seen
                } else {
                    R.string.project_remove_unsaved
                }
            ),
            headerStyle = ListHeaderStyle.Title,
            spacing = ListSectionSpacing.Compact
        ) {
            work.forEach { CopyWorkRow(it) }
            if (work.any { it.reviewable }) {
                ButtonRow(stringResource(R.string.menu_review_changes), onClick = onReview)
            }
        }
    }
    pullRequestNote(copy)?.let {
        ListSection(spacing = ListSectionSpacing.Compact) { NoteRow(it) }
    }
}

@Composable
private fun NoteRow(text: String) {
    ListRow {
        Text(
            text,
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
