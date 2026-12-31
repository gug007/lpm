package cx.lpm.mobile.feature.projects.list

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R

/**
 * What the agents and automations in a closed folder need, one count for each state someone
 * acts on or waits for. Finished agents add nothing, as in the desktop's sidebar
 * (sidebarRollup.ts), and neither does one already looked at.
 */
data class FolderRollup(val problems: Int = 0, val waiting: Int = 0, val working: Int = 0) {
    val isEmpty: Boolean get() = problems + waiting + working == 0

    companion object {
        fun of(
            rows: List<ProjectAgentRow>,
            automations: List<AutomationAtWork> = emptyList()
        ): FolderRollup {
            val states = rows.filterNot { it.seen }.map { it.state } +
                automations.map { if (it.needsYou) AgentState.NeedsYou else AgentState.Working }
            return FolderRollup(
                problems = states.count { it == AgentState.Error },
                waiting = states.count { it == AgentState.NeedsYou },
                working = states.count { it == AgentState.Working }
            )
        }
    }
}

/** "1 problem · 2 need you · 1 working", each in its state's color. */
@Composable
internal fun FolderRollupLine(rollup: FolderRollup, modifier: Modifier = Modifier) {
    Text(
        text = rollup.words(),
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier
    )
}

@Composable
private fun FolderRollup.words(): AnnotatedString {
    val parts = listOf(
        Triple(problems, R.plurals.folder_problems, AgentState.Error),
        Triple(waiting, R.plurals.folder_need_you, AgentState.NeedsYou),
        Triple(working, R.plurals.folder_working, AgentState.Working)
    ).filter { it.first > 0 }.map { (count, words, state) ->
        pluralStringResource(words, count, count) to state.tint
    }
    val separator = " " + stringResource(R.string.dot_separator) + " "
    return buildAnnotatedString {
        parts.forEachIndexed { i, (words, color) ->
            if (i > 0) append(separator)
            withStyle(SpanStyle(color = color)) { append(words) }
        }
    }
}
