package cx.lpm.mobile.feature.usage.rows

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.usage.R

/**
 * The line the accounts not in use fold into: it opens them in place, then folds them
 * again.
 */
@Composable
internal fun UsageFoldLine(
    folded: Int,
    expanded: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier
) {
    ListRow(
        modifier = modifier,
        onClick = onToggle,
        trailing = {
            Box(Modifier.width(12.dp), contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(
                        if (expanded) {
                            DesignR.drawable.ic_keyboard_arrow_up
                        } else {
                            DesignR.drawable.ic_keyboard_arrow_down
                        }
                    ),
                    contentDescription = null,
                    tint = LpmTheme.colors.tertiaryLabel,
                    modifier = Modifier.requiredSize(17.dp)
                )
            }
        }
    ) {
        Text(
            text = if (expanded) {
                stringResource(R.string.rows_show_fewer)
            } else {
                pluralStringResource(R.plurals.rows_more_accounts, folded, folded)
            },
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
