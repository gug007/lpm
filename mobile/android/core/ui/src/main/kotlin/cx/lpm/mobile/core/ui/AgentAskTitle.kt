package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.LastBaseline
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.folderPart
import cx.lpm.mobile.core.ui.diff.DiffStat

/**
 * A question card's first line: what the agent wants, the lines its edit adds and removes,
 * and [end] closing it.
 */
@Composable
internal fun AgentAskTitle(
    title: String,
    modifier: Modifier = Modifier,
    counts: Pair<Int, Int>? = null,
    end: (@Composable () -> Unit)? = null
) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = title,
                modifier = Modifier.weight(1f, fill = false).alignBy(LastBaseline),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = LpmTheme.colors.label
            )
            if (counts != null) {
                DiffStat(counts.first, counts.second, Modifier.alignBy(LastBaseline))
            }
        }
        end?.invoke()
    }
}

/** The folder the file at [path] is in, its end kept in view. */
@Composable
fun AgentAskFolder(path: String, modifier: Modifier = Modifier) {
    val folder = path.folderPart
    if (folder.isEmpty()) return
    Text(
        text = folder,
        modifier = modifier,
        style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.StartEllipsis
    )
}
