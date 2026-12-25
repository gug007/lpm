package cx.lpm.mobile.feature.claudeaccount

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.AccountLimit
import cx.lpm.mobile.core.ui.AccountMenuItem

/**
 * A [Choice] of an account, naming the [limit] it has reached or is close to. A checked one
 * has nothing under its title until it does, as on iOS.
 */
@Composable
internal fun ColumnScope.AccountChoice(
    title: String,
    subtitle: String?,
    on: Boolean,
    limit: AccountLimit?,
    onClick: () -> Unit,
    enabled: Boolean = true
) {
    AccountMenuItem(
        title = title,
        limit = limit,
        subtitle = subtitle.takeUnless { on && limit == null },
        onClick = onClick,
        icon = if (on) painterResource(DesignR.drawable.ic_check) else null,
        iconDescription = if (on) stringResource(R.string.claudeaccount_selected) else null,
        enabled = enabled
    )
}
