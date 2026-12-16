package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.designsystem.component.LpmTabBar
import cx.lpm.mobile.core.designsystem.component.LpmTabBarItem
import cx.lpm.mobile.core.navigation.Navigator

/** A phone's first level (iOS `HomeTabs`): Projects, Automations and To-dos. */
@Composable
internal fun HomeTabBar(counts: HomeCounts, navigator: Navigator, modifier: Modifier = Modifier) {
    LpmTabBar(modifier) {
        counts.tabs.forEach { tab ->
            val selected = navigator.tab == tab
            LpmTabBarItem(
                title = tab.title,
                icon = tab.icon(selected),
                selected = selected,
                onClick = { navigator.select(tab) },
                count = counts.of(tab)
            )
        }
    }
}
