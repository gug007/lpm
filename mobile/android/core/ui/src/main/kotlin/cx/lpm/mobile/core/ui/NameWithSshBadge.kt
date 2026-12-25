package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp

/** A [name] with its project's server beside it: the server gives way before the name does. */
@Composable
internal fun NameWithSshBadge(
    host: String,
    modifier: Modifier = Modifier,
    name: @Composable () -> Unit
) {
    Layout(
        contents = listOf(name, { SshBadge(host) }, { SshBadge(host, showsHost = false) }),
        modifier = modifier
    ) { (names, whole, short), constraints ->
        val gap = 5.dp.roundToPx()
        val loose = Constraints(maxWidth = constraints.maxWidth, maxHeight = constraints.maxHeight)
        val nameWidth = names.first().maxIntrinsicWidth(constraints.maxHeight)
        val wholeWidth = whole.first().maxIntrinsicWidth(constraints.maxHeight)
        val fits = !constraints.hasBoundedWidth ||
            nameWidth + gap + wholeWidth <= constraints.maxWidth
        val badge = (if (fits) whole else short).first().measure(loose)
        val room = if (constraints.hasBoundedWidth) {
            (constraints.maxWidth - gap - badge.width).coerceAtLeast(0)
        } else {
            Constraints.Infinity
        }
        val title = names.first().measure(loose.copy(maxWidth = room))
        val height = maxOf(title.height, badge.height)
        layout(title.width + gap + badge.width, height) {
            title.placeRelative(0, (height - title.height) / 2)
            badge.placeRelative(title.width + gap, (height - badge.height) / 2)
        }
    }
}
