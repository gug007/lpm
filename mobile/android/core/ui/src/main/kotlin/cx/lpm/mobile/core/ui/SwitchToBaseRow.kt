package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * "Switch to main", the usual next step once a pull request is open or merged: the folder
 * goes back to its base branch with the latest commits.
 */
@Composable
fun SwitchToBaseRow(
    text: String,
    switching: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    leadingSlot: ListLeadingSlot = ListDefaults.IconSlot
) {
    val tint = if (switching) LpmTheme.colors.tertiaryLabel else LpmTheme.colors.tint
    ListRow(
        onClick = onClick,
        modifier = modifier,
        enabled = !switching,
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_call_split),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(22.dp)
            )
        },
        leadingSlot = leadingSlot,
        trailing = { if (switching) ActivityIndicator(size = ActivityIndicatorSize.Small) }
    ) {
        Text(
            text = text,
            style = LpmTheme.typography.body,
            color = tint
        )
    }
}
