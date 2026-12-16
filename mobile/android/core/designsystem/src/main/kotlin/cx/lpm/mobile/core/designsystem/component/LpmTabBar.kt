package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The bottom bar (iOS `TabView`), [LpmTabBarItem]s in a row over the system's own bar.
 * It spans the width under a hairline rather than floating: content ends above it.
 */
@Composable
fun LpmTabBar(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    val density = LocalDensity.current
    val sized = remember(density) {
        Density(density.density, density.fontScale.coerceAtMost(MAX_LABEL_FONT_SCALE))
    }
    Column(
        modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        Spacer(Modifier.fillMaxWidth().height(0.5.dp).background(LpmTheme.colors.separator))
        CompositionLocalProvider(LocalDensity provides sized) {
            Row(
                Modifier
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .fillMaxWidth()
                    .height(LpmTabBarHeight)
                    .selectableGroup(),
                content = content
            )
        }
    }
}

/** One tab: its icon over its name, with how many things wait there when there are any. */
@Composable
fun RowScope.LpmTabBarItem(
    title: String,
    icon: Painter,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    count: Int = 0
) {
    val color = if (selected) LpmTheme.colors.tint else LpmTheme.colors.secondaryLabel
    Column(
        modifier
            .weight(1f)
            .fillMaxHeight()
            .selectable(selected = selected, role = Role.Tab, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically)
    ) {
        Box {
            Icon(icon, contentDescription = null, Modifier.size(26.dp), tint = color)
            if (count > 0) {
                CountBadge(count, Modifier.align(Alignment.TopStart).offset(x = 16.dp, y = (-4).dp))
            }
        }
        Text(
            text = title,
            style = LpmTheme.typography.caption2,
            color = color,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun CountBadge(count: Int, modifier: Modifier = Modifier) {
    val spoken = pluralStringResource(R.plurals.tab_bar_items, count, count)
    Box(
        modifier
            .clearAndSetSemantics { contentDescription = spoken }
            .height(18.dp)
            .defaultMinSize(minWidth = 18.dp)
            .background(LpmTheme.colors.tint, CircleShape)
            .padding(horizontal = 5.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = "$count",
            style = LpmTheme.typography.caption2,
            color = Color.White,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

/** Without the system's bar under it. */
val LpmTabBarHeight = 52.dp

/** A bigger name would no longer fit its third of the bar; iOS keeps its tab names small too. */
private const val MAX_LABEL_FONT_SCALE = 1.3f
