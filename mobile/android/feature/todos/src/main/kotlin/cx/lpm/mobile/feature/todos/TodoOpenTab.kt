package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TerminalInfo

/**
 * The project's open agent tabs (iOS `TodoSheet.openTabSection`), as the Mac's
 * "Send to an open tab" lists them: the one picked, and whether it goes at once.
 * [tabs] is null until the Mac has listed them.
 */
@Composable
internal fun TodoOpenTabSection(
    tabs: List<TerminalInfo>?,
    selected: String,
    onSelect: (String) -> Unit,
    sendNow: Boolean,
    onSendNow: (Boolean) -> Unit
) {
    val footer = when {
        tabs.isNullOrEmpty() -> null
        sendNow -> stringResource(R.string.todo_tab_sends_now)
        else -> stringResource(R.string.todo_tab_waits)
    }
    ListSection(
        header = stringResource(R.string.todo_send_to),
        headerStyle = ListHeaderStyle.Title,
        footer = footer
    ) {
        if (tabs == null) {
            LoadingRow()
        } else if (tabs.isEmpty()) {
            Text(
                stringResource(R.string.todo_no_agent_tab),
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.padding(16.dp)
            )
        } else {
            PickerRow(
                title = stringResource(R.string.todo_tab),
                options = tabs.map { it.id },
                selected = selected,
                onSelect = onSelect,
                optionLabel = { id -> tabs.firstOrNull { it.id == id }?.label ?: id }
            )
            ToggleRow(
                title = stringResource(R.string.todo_send_now),
                checked = sendNow,
                onCheckedChange = onSendNow
            )
        }
    }
}

/** A to-do sitting unsent in a tab's prompt box (iOS `TodoSheet.waitingSection`): where, and the way there. */
@Composable
internal fun TodoWaitingSection(tabName: String?, onOpenTab: () -> Unit) {
    ListSection(
        footer = stringResource(
            R.string.todo_waiting_in,
            tabName ?: stringResource(R.string.todo_a_tab)
        )
    ) {
        ButtonRow(stringResource(R.string.todo_open_tab), onOpenTab)
    }
}
