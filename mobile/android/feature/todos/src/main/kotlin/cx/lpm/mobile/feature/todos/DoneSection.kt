package cx.lpm.mobile.feature.todos

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Finished to-dos, folded away: the week's, ending with the way to those from before it
 * (iOS `TodosScreen`).
 */
@Composable
internal fun DoneSection(
    state: TodosUiState,
    weekOpen: Boolean,
    earlierOpen: Boolean,
    onWeek: () -> Unit,
    onEarlier: () -> Unit,
    now: Long,
    rowActions: TodoRowActions
) {
    val week = state.done
    val earlier = state.doneEarlier
    if (week.isEmpty() && earlier.isEmpty()) return
    val earlierListed = week.isEmpty() || (weekOpen && earlierOpen)
    ListSection {
        if (week.isNotEmpty()) {
            DoneToggle(stringResource(R.string.todos_done_week, week.size), weekOpen, onWeek)
            if (weekOpen) week.forEach { TodoRow(it, state, now, rowActions) }
            if (weekOpen && !earlierListed && earlier.isNotEmpty()) {
                ListRow(onClick = onEarlier) {
                    Text(
                        text = pluralStringResource(
                            R.plurals.todos_show_earlier,
                            earlier.size,
                            earlier.size
                        ),
                        style = LpmTheme.typography.subheadline,
                        color = LpmTheme.colors.tint
                    )
                }
            }
        }
        if (earlierListed && earlier.isNotEmpty()) {
            DoneToggle(
                stringResource(R.string.todos_done_earlier, earlier.size),
                earlierOpen,
                onEarlier
            )
            if (earlierOpen) earlier.forEach { TodoRow(it, state, now, rowActions) }
        }
    }
}

@Composable
private fun DoneToggle(title: String, open: Boolean, onToggle: () -> Unit) {
    ListRow(
        onClick = onToggle,
        trailing = {
            DisclosureChevron(Modifier.rotate(if (open) 90f else 0f))
        }
    ) {
        Text(title, style = LpmTheme.typography.body)
    }
}
