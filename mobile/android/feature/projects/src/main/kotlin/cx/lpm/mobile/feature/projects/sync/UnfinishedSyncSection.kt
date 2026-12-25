package cx.lpm.mobile.feature.projects.sync

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UnfinishedSync

/**
 * Over a project's tabs while its first sync isn't through. Going on with it, or dropping
 * it, is done on the desktop.
 */
@Composable
internal fun UnfinishedSyncSection(sync: UnfinishedSync) {
    val colors = LpmTheme.colors
    val lead = sync.lead()
    val rest = sync.rest()
    ListSection(spacing = ListSectionSpacing.Compact) {
        ListRow(
            leading = {
                Icon(
                    painter = painterResource(sync.icon),
                    contentDescription = null,
                    tint = if (sync.isHeldUp) colors.orange else colors.secondaryLabel,
                    modifier = Modifier.size(22.dp)
                )
            }
        ) {
            Text(
                text = buildAnnotatedString {
                    withStyle(
                        SpanStyle(color = if (sync.isHeldUp) colors.orange else colors.label)
                    ) { append(lead) }
                    if (rest.isNotEmpty()) append(" $rest")
                },
                style = LpmTheme.typography.subheadline,
                color = colors.secondaryLabel,
                modifier = Modifier.weight(1f)
            )
        }
    }
}
