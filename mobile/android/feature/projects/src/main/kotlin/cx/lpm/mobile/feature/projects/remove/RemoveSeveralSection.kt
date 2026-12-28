package cx.lpm.mobile.feature.projects.remove

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/**
 * The copies about to be removed together, each with what it would lose and a tick that
 * leaves it out.
 */
@Composable
internal fun RemoveSeveralSection(
    copies: List<CopyRemoval>,
    ticked: List<CopyRemoval>,
    onToggle: (Project) -> Unit
) {
    val deletes = when (ticked.size) {
        0 -> null

        1 -> deletesText(ticked.single().project)

        else -> pluralStringResource(
            R.plurals.project_remove_several_message,
            ticked.size,
            ticked.size
        )
    }
    ListSection(
        header = riskNote(ticked),
        headerStyle = ListHeaderStyle.Title,
        footer = listOfNotNull(deletes, cleanupNote(ticked.map { it.cleanup }))
            .joinToString("\n\n")
            .ifEmpty { null }
    ) {
        copies.byRisk().first.forEach { copy ->
            RemoveCopyRow(copy, ticked = copy in ticked, onToggle = { onToggle(copy.project) })
        }
        if (copies.any { it.isBeingChecked }) CheckingCopiesLine()
    }
}
