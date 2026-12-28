package cx.lpm.mobile.core.designsystem.component

import androidx.compose.animation.core.VisibilityThreshold
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** One of the bottom bar's places. */
@Immutable
class LpmTab(val title: String, val icon: Painter, val selected: Boolean, val onClick: () -> Unit)

/**
 * The bottom bar (iOS `HomeTabBar`): the icons of [tabs] on a small [glass] capsule, floating
 * over the end of the screen. Nothing blurs what's behind it here, so the screen fades into
 * its [ground] under it, further than on iOS.
 */
@Composable
fun LpmTabBar(
    tabs: List<LpmTab>,
    modifier: Modifier = Modifier,
    ground: Color = LpmTheme.colors.systemGroupedBackground
) {
    Box(modifier.fillMaxWidth()) {
        Spacer(Modifier.matchParentSize().background(fadeInto(ground)))
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(top = FadeHeight, bottom = LpmTabBarDefaults.Lift)
                .glass(CircleShape, LpmTheme.colors),
            Alignment.CenterStart
        ) {
            val picked = tabs.indexOfFirst { it.selected }
            if (picked >= 0) Bubble(picked)
            Row(Modifier.padding(horizontal = BubbleInset * 2).selectableGroup()) {
                tabs.forEach { TabButton(it) }
            }
        }
    }
}

/** Behind the picked tab's icon: it slides to the next one and reaches a little past its tab. */
@Composable
private fun Bubble(index: Int) {
    val x by animateDpAsState(
        targetValue = BubbleInset + TabWidth * index,
        animationSpec = spring(
            dampingRatio = 0.8f,
            stiffness = 500f,
            visibilityThreshold = Dp.VisibilityThreshold
        ),
        label = "bubble"
    )
    Spacer(
        Modifier
            .offset { IntOffset(x.roundToPx(), 0) }
            .size(TabWidth + BubbleInset * 2, LpmTabBarDefaults.Height - BubbleInset * 2)
            .background(LpmTheme.colors.glassSelection, CircleShape)
    )
}

@Composable
private fun TabButton(tab: LpmTab) {
    val colors = LpmTheme.colors
    Box(
        Modifier
            .size(TabWidth, LpmTabBarDefaults.Height)
            .selectable(
                selected = tab.selected,
                interactionSource = null,
                indication = null,
                role = Role.Tab,
                onClick = tab.onClick
            ),
        Alignment.Center
    ) {
        Icon(
            tab.icon,
            contentDescription = tab.title,
            Modifier.size(24.dp),
            tint = if (tab.selected) colors.tint else colors.label
        )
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

private val TabWidth = 63.dp

/** From the glass to the bubble, and from a tab to the end of its bubble. */
private val BubbleInset = 3.25.dp
private val FadeHeight = 28.dp
