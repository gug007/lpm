package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** A changed file's [name], and the [folder] it's in when that has room beside it. */
@Composable
internal fun ConversationDiffTitle(name: String, folder: String, modifier: Modifier = Modifier) {
    val mono = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)
    Layout(
        content = {
            Text(
                text = name,
                style = mono.copy(fontWeight = FontWeight.SemiBold),
                color = LpmTheme.colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (folder.isNotEmpty()) {
                Text(
                    text = folder,
                    style = mono,
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.StartEllipsis
                )
            }
        },
        modifier = modifier.semantics(mergeDescendants = true) {}
    ) { measurables, constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val title = measurables.first().measure(loose)
        val start = title.width + GAP.roundToPx()
        val left = constraints.maxWidth - start
        val beside = measurables.getOrNull(1)
            ?.takeIf { left >= FOLDER_MIN.roundToPx() }
            ?.measure(loose.copy(maxWidth = left))
        val height = constraints.constrainHeight(maxOf(title.height, beside?.height ?: 0))
        layout(constraints.maxWidth, height) {
            title.placeRelative(0, (height - title.height) / 2)
            beside?.placeRelative(start, (height - beside.height) / 2)
        }
    }
}

private val GAP = 8.dp
private val FOLDER_MIN = 44.dp
