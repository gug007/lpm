package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.ui.diff.LineNoteSheet
import cx.lpm.mobile.core.ui.diff.LineNoteWording
import cx.lpm.mobile.feature.projects.R

/**
 * A note on one line of a pull request (iOS `PrNoteSheet`). Saved notes go with your
 * review; an emptied one goes away.
 */
@Composable
internal fun PrNoteSheet(
    target: PrNoteTarget,
    existing: PrLineNote?,
    onSave: (PrLineNote) -> Unit,
    onDismiss: () -> Unit
) {
    PresentationScope {
        AppAppearance {
            LineNoteSheet(
                id = target.id,
                place = stringResource(
                    R.string.pr_note_where,
                    target.path.substringAfterLast('/'),
                    target.line
                ),
                code = target.code,
                existing = existing?.body,
                wording = LineNoteWording(
                    new = stringResource(R.string.pr_note_new),
                    edit = stringResource(R.string.pr_note_edit),
                    delete = stringResource(R.string.pr_note_delete),
                    footer = stringResource(R.string.pr_note_footer)
                ),
                onSave = { onSave(PrLineNote(target.path, target.line, target.side, it)) },
                onDismiss = onDismiss
            )
        }
    }
}
