package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.barTitleLineStyle

/**
 * The project over a tab's title, and what goes on in the tab after it (iOS
 * `TitleProjectLine`). The project is the one to shorten.
 */
@Composable
internal fun TitleProjectLine(
    project: String,
    modifier: Modifier = Modifier,
    detail: (@Composable () -> Unit)? = null
) {
    val style = barTitleLineStyle(FontWeight.SemiBold)
    val color = LpmTheme.colors.secondaryLabel
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = project,
            style = style,
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
        if (detail != null) {
            Text("·", style = style, color = color)
            detail()
        }
    }
}
