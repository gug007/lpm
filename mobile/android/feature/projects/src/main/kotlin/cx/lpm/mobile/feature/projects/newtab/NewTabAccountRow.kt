package cx.lpm.mobile.feature.projects.newtab

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.MenuPickerRow
import cx.lpm.mobile.core.model.NewTabAccounts
import cx.lpm.mobile.core.model.SessionAccount
import cx.lpm.mobile.core.ui.AccountMenuItem
import cx.lpm.mobile.feature.projects.R

/** The account a new tab's agent starts on, for that tab alone (iOS `NewTabAccountRow`). */
@Composable
internal fun NewTabAccountRow(
    accounts: NewTabAccounts,
    picked: SessionAccount?,
    onPick: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val current = accounts.current(picked)
    MenuPickerRow(
        title = stringResource(R.string.new_tab_account),
        value = accounts.label(current),
        modifier = modifier,
        valueMaxWidth = 220.dp
    ) {
        ContextMenuSectionHeader(stringResource(R.string.new_tab_account_start_on))
        accounts.choices.forEach { choice ->
            val on = choice.id == current
            AccountMenuItem(
                title = choice.label,
                limit = choice.limit,
                subtitle = choice.detail,
                onClick = { onPick(choice.id) },
                icon = if (on) painterResource(DesignR.drawable.ic_check) else null,
                iconDescription = if (on) {
                    stringResource(R.string.new_tab_account_selected)
                } else {
                    null
                },
                enabled = choice.signedIn || on
            )
        }
    }
}
