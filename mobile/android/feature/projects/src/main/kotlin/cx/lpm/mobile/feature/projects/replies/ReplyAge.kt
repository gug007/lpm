package cx.lpm.mobile.feature.projects.replies

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.todoAge
import cx.lpm.mobile.core.ui.tickingNow

/** How long ago a reply came ("now", "5m", "3h"), the only part that ticks each minute. */
@Composable
internal fun ReplyAge(at: Long, style: TextStyle, modifier: Modifier = Modifier) {
    val now = tickingNow(periodMs = 60_000)
    Text(
        text = todoAge(at, now),
        style = style,
        color = LpmTheme.colors.secondaryLabel,
        modifier = modifier
    )
}
