package cx.lpm.mobile.feature.automations.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * [text] with [button] at its end, or under it when too little of a line would be left
 * beside the button: on a narrow phone, or in large type.
 */
@Composable
internal fun ButtonBesideText(
    button: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier,
    text: @Composable () -> Unit
) {
    val fontSize = LpmTheme.typography.body.fontSize
    Layout(contents = listOf(text, button ?: {}), modifier = modifier) { (texts, buttons), limits ->
        val width = limits.maxWidth
        val end = buttons.firstOrNull()?.measure(Constraints(maxWidth = width))
        val beside = width - (end?.let { it.width + ButtonGap.roundToPx() } ?: 0)
        val under = end != null && beside < fontSize.toPx() * TEXT_ROOM_EMS
        val lines = texts.first().measure(Constraints.fixedWidth(if (under) width else beside))
        val buttonTop = lines.height + ButtonDrop.roundToPx()
        val height = when {
            end == null -> lines.height
            under -> buttonTop + end.height
            else -> maxOf(lines.height, end.height)
        }
        layout(width, height) {
            lines.placeRelative(0, if (under) 0 else (height - lines.height) / 2)
            end?.placeRelative(
                if (under) 0 else width - end.width,
                if (under) buttonTop else (height - end.height) / 2
            )
        }
    }
}

/** The least a line needs beside the button, about 17 letters of a name. */
private const val TEXT_ROOM_EMS = 8.7f

private val ButtonGap = 4.dp
private val ButtonDrop = 8.dp
