package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.model.AgentOption

/** The agent a to-do runs with, of those the Mac has. */
@Composable
internal fun TodoRunWithSection(
    agents: List<AgentOption>,
    agent: String,
    onSelect: (String) -> Unit
) {
    ListSection(
        header = stringResource(R.string.todo_run_with),
        headerStyle = ListHeaderStyle.Title
    ) {
        if (agents.isEmpty()) {
            LoadingRow()
        } else {
            PickerRow(
                title = stringResource(R.string.todo_agent),
                options = agents.map { it.id },
                selected = agent,
                onSelect = onSelect,
                optionLabel = { id -> agents.firstOrNull { it.id == id }?.label ?: id }
            )
        }
    }
}
