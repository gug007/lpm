package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.component.LpmTab
import cx.lpm.mobile.core.designsystem.component.LpmTabBar
import cx.lpm.mobile.core.navigation.HomeTab
import cx.lpm.mobile.core.navigation.Navigator

/** A phone's first level (iOS `HomeTabBar`): Projects, Automations and To-dos. */
@Composable
internal fun HomeTabBar(
    tabs: List<HomeTab>,
    navigator: Navigator,
    ground: Color,
    modifier: Modifier = Modifier
) {
    LpmTabBar(
        tabs = tabs.map { tab ->
            val selected = navigator.tab == tab
            LpmTab(tab.title, tab.icon(selected), selected) { navigator.select(tab) }
        },
        modifier = modifier,
        ground = ground
    )
}
