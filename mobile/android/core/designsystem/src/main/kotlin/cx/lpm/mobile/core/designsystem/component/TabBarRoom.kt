package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.dp

/**
 * What the floating [LpmTabBar] covers at the bottom of the display. Screens end above it;
 * a list that runs on under it ([underTabBar]) adds this to the padding after its last row.
 */
val LocalTabBarRoom = compositionLocalOf { 0.dp }

/** On a screen's list, before its size: rows go on under the floating bottom bar. */
@Composable
fun Modifier.underTabBar(): Modifier {
    val room = LocalTabBarRoom.current
    return if (room == 0.dp) this else reachingDown(room)
}

/** As tall as it was to its parent, but drawn [by] further down. */
private fun Modifier.reachingDown(by: Dp): Modifier = layout { measurable, constraints ->
    val extra = by.roundToPx()
    val taller = if (constraints.hasBoundedHeight) {
        constraints.copy(
            minHeight = if (constraints.hasFixedHeight) {
                constraints.maxHeight + extra
            } else {
                constraints.minHeight
            },
            maxHeight = constraints.maxHeight + extra
        )
    } else {
        constraints
    }
    val placeable = measurable.measure(taller)
    layout(placeable.width, constraints.constrainHeight(placeable.height)) {
        placeable.place(0, 0)
    }
}
