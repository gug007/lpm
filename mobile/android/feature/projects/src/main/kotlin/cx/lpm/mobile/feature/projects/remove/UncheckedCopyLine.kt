package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

@Composable
internal fun UncheckedCopyLine() {
    ListRow {
        Icon(
            painterResource(DesignR.drawable.ic_warning),
            contentDescription = null,
            tint = LpmTheme.colors.orange,
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.width(12.dp))
        Text(
            stringResource(R.string.project_remove_unchecked),
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.orange
        )
    }
}
