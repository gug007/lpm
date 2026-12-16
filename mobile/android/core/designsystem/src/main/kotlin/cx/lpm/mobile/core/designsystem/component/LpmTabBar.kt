package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** One of the bottom bar's places. */
@Immutable
class LpmTab(val title: String, val icon: Painter, val selected: Boolean, val onClick: () -> Unit)

/**
 * The bottom bar (iOS `HomeTabBar`): the icons of [tabs] on a small card, floating over the
 * end of the screen, which fades into its [ground] under it.
 */
@Composable
fun LpmTabBar(
    tabs: List<LpmTab>,
    modifier: Modifier = Modifier,
    ground: Color = LpmTheme.colors.systemGroupedBackground
) {
    val colors = LpmTheme.colors
    Box(modifier.fillMaxWidth()) {
        Spacer(Modifier.matchParentSize().background(fadeInto(ground)))
        Row(
            Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(top = FadeHeight, bottom = LpmTabBarDefaults.Lift)
                .outerShadow(CircleShape, Shadow, blur = 12.dp, offsetY = 4.dp)
                .background(colors.secondarySystemGroupedBackground, CircleShape)
                .border(0.5.dp, colors.separator.copy(alpha = RIM_ALPHA), CircleShape)
                .padding(horizontal = 2.dp)
                .selectableGroup()
        ) {
            tabs.forEach { TabButton(it) }
        }
    }
}

@Composable
private fun TabButton(tab: LpmTab) {
    val colors = LpmTheme.colors
    val fill = if (tab.selected) colors.tint.copy(alpha = SELECTED_ALPHA) else Color.Transparent
    Box(
        Modifier
            .size(TabWidth, LpmTabBarDefaults.Height)
            .selectable(
                selected = tab.selected,
                interactionSource = null,
                indication = null,
                role = Role.Tab,
                onClick = tab.onClick
            )
            .padding(horizontal = 2.dp, vertical = 4.dp)
    ) {
        Box(Modifier.fillMaxSize().background(fill, CircleShape), Alignment.Center) {
            Icon(
                tab.icon,
                contentDescription = tab.title,
                Modifier.size(24.dp),
                tint = if (tab.selected) colors.tint else colors.label
            )
        }
    }
}

/** Rows are gone before they reach the bar's icons. */
private fun fadeInto(ground: Color) = Brush.verticalGradient(
    0f to ground.copy(alpha = 0f),
    0.5f to ground.copy(alpha = 0.94f),
    0.75f to ground
)

object LpmTabBarDefaults {
    val Height = 50.dp

    /** Above the system's own bar. */
    val Lift = 8.dp

    /** What it takes from a screen above the system's bar. */
    val Room = Height + Lift + 6.dp
}

private val TabWidth = 66.dp
private val FadeHeight = 28.dp
private val Shadow = Color.Black.copy(alpha = 0.14f)
private const val RIM_ALPHA = 0.18f
private const val SELECTED_ALPHA = 0.13f
