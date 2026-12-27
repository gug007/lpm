package cx.lpm.mobile.feature.terminal.history

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.model.HistorySearch
import cx.lpm.mobile.feature.terminal.R

/**
 * What a search that found nothing in its project matches in all of them, counted as the
 * first page of that search lists them.
 */
data class HistoryElsewhere(val search: String, val count: Int, val more: Boolean)

/**
 * A History search that found nothing, with the way to its matches in the other projects.
 * [elsewhere] is null until those were searched too; [inProject] says only one project's
 * prompts were.
 */
@Composable
internal fun HistoryNoMatches(
    search: String,
    inProject: Boolean,
    elsewhere: HistoryElsewhere?,
    onShowAll: () -> Unit
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        val here = inProject && elsewhere?.count != 0
        EmptyMessage(
            title = stringResource(R.string.history_no_matches),
            message = if (HistorySearch.terms(search).size > 1) {
                stringResource(
                    if (here) R.string.history_no_words_here else R.string.history_no_words_anywhere
                )
            } else {
                stringResource(
                    if (here) {
                        R.string.history_no_matches_here
                    } else {
                        R.string.history_no_matches_anywhere
                    },
                    search
                )
            },
            icon = DesignR.drawable.ic_search
        )
        if (inProject && elsewhere != null && elsewhere.count > 0) {
            CapsuleButton(text = elsewhereLabel(elsewhere), onClick = onShowAll)
        }
    }
}

@Composable
private fun elsewhereLabel(elsewhere: HistoryElsewhere): String {
    if (elsewhere.count == 1 && !elsewhere.more) {
        return stringResource(R.string.history_elsewhere_one)
    }
    val count = if (elsewhere.more) "${elsewhere.count}+" else "${elsewhere.count}"
    return stringResource(R.string.history_elsewhere, count)
}
