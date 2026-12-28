package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

@Composable
internal fun CheckingCopiesLine() {
    ListRow {
        ActivityIndicator(size = ActivityIndicatorSize.Small)
        Spacer(Modifier.width(10.dp))
        Text(
            stringResource(R.string.project_remove_checking),
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
