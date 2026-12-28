package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** Something only a copy has, with the first files behind its count. */
@Composable
internal fun CopyWorkRow(work: UnsavedWork) {
    ListRow {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                unsavedWorkText(work),
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.orange
            )
            shownPaths(work.paths).forEach { path ->
                Text(
                    path,
                    style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.MiddleEllipsis
                )
            }
        }
    }
}
