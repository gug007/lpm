package cx.lpm.mobile

import androidx.compose.foundation.background
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.navigation.HomeTab
import cx.lpm.mobile.core.navigation.Navigator

/**
 * In two panes there's no bottom bar: Automations and To-dos lead the projects list and
 * open beside it (iOS `HomeSidebarRows`).
 */
@Composable
internal fun HomeSidebarRows(session: MacSession, navigator: Navigator) {
    if (!navigator.besideList) return
    val counts = rememberHomeCounts(session)
    ListSection {
        counts.tabs.filter { it != HomeTab.Projects }.forEach { tab ->
            SidebarRow(
                tab = tab,
                count = counts.of(tab),
                picked = navigator.tab == tab,
                onPick = { navigator.pick(tab) }
            )
        }
    }
}

@Composable
private fun SidebarRow(tab: HomeTab, count: Int, picked: Boolean, onPick: () -> Unit) {
    val colors = LpmTheme.colors
    ListRow(
        modifier = Modifier
            .semantics { selected = picked }
            .background(if (picked) colors.tint else Color.Transparent),
        onClick = onPick,
        leading = {
            Icon(
                tab.icon(),
                contentDescription = null,
                tint = if (picked) Color.White else colors.tint
            )
        },
        trailing = {
            if (count > 0) {
                Text(
                    "$count",
                    style = LpmTheme.typography.body,
                    color = if (picked) Color.White else colors.secondaryLabel
                )
            }
        }
    ) {
        Text(
            tab.title,
            style = LpmTheme.typography.body,
            color = if (picked) Color.White else colors.label
        )
    }
}
