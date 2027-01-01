package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** Says that the project's folder is gone, so nothing starts in it. */
@Composable
fun FolderGoneSection(folder: String, modifier: Modifier = Modifier) {
    ListSection(
        modifier = modifier,
        footer = stringResource(R.string.ui_folder_gone_footer),
        spacing = ListSectionSpacing.Compact
    ) {
        ListRow(
            leading = {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_folder_off),
                    contentDescription = null,
                    tint = LpmTheme.colors.orange,
                    modifier = Modifier.size(22.dp)
                )
            }
        ) {
            Text(
                text = stringResource(R.string.ui_folder_gone, folder),
                style = LpmTheme.typography.subheadline
            )
        }
    }
}
