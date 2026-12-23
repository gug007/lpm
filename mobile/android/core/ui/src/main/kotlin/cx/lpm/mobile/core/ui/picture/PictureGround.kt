package cx.lpm.mobile.core.ui.picture

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** The checkerboard that shows where a picture is see-through. */
internal fun Modifier.pictureGround(light: Color, dark: Color): Modifier = drawBehind {
    drawRect(light)
    val square = 8.dp.toPx()
    var row = 0
    while (row * square < size.height) {
        var column = row % 2
        while (column * square < size.width) {
            val at = Offset(column * square, row * square)
            drawRect(
                dark,
                at,
                Size(minOf(square, size.width - at.x), minOf(square, size.height - at.y))
            )
            column += 2
        }
        row++
    }
}
