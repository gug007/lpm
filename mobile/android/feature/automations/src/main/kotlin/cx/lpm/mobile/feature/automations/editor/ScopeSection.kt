package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.ValueRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.automations.R

/**
 * The projects an automation runs in, one tap each, or every one of them; none is
 * standalone (iOS `AutomationScopeSection`). A long list can be searched, as on the
 * desktop.
 */
@Composable
internal fun ScopeSection(state: AutomationEditorUiState, onEdit: DraftEdit) {
    val targets = state.draft.targets
    var query by rememberSaveable { mutableStateOf("") }
    val searchable = state.projects.size > WITHOUT_SEARCH
    val shown = if (searchable) matchingProjects(state.projects, query) else state.projects
    val footer = when {
        !state.scopeEditable -> null
        state.draft.everyProject -> stringResource(R.string.editor_every_project_footer)
        targets.isEmpty() -> stringResource(R.string.editor_standalone_footer)
        targets.size == 1 -> stringResource(R.string.editor_target_footer)
        else -> stringResource(R.string.editor_targets_footer)
    }
    ListSection(
        header = stringResource(R.string.editor_runs_in),
        headerStyle = ListHeaderStyle.Title,
        footer = footer
    ) {
        if (!state.scopeEditable) {
            ValueRow(stringResource(R.string.editor_runs_in), state.scopeLabel)
            return@ListSection
        }
        EveryProjectRow(
            on = state.draft.everyProject,
            problem = state.everyProjectProblem,
            onChange = { on -> onEdit { it.withEveryProject(on) } }
        )
        if (state.draft.everyProject) return@ListSection
        if (searchable) FindProjectRow(query, onQueryChange = { query = it })
        shown.forEach { project ->
            CheckRow(project.label, checked = project.name in targets) {
                onEdit { it.toggleTarget(project.name) }
            }
        }
        if (shown.isEmpty() && state.projects.isNotEmpty()) {
            ListRow {
                Text(
                    text = stringResource(
                        R.string.editor_nothing_matches,
                        query.trimmingWhitespace()
                    ),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
private fun FindProjectRow(query: String, onQueryChange: (String) -> Unit) {
    ListRow {
        Icon(
            painter = painterResource(DesignR.drawable.ic_search),
            contentDescription = null,
            tint = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.width(8.dp))
        PlainTextField(
            value = query,
            onValueChange = onQueryChange,
            placeholder = stringResource(R.string.editor_find_project),
            keyboardOptions = PlainKeyboard,
            modifier = Modifier.weight(1f)
        )
    }
}

/** How many projects fit without a search, as on the desktop. */
private const val WITHOUT_SEARCH = 8
