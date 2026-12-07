package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.designsystem.component.SidebarToggle
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/** Whether the projects list is hidden, kept between launches and when a phone folds. */
@Composable
internal fun rememberSidebarToggle(prefs: AppPreferences): SidebarToggle {
    val changes = remember(prefs) { prefs.data.map { prefs.sidebarHidden }.distinctUntilChanged() }
    val hidden by changes.collectAsStateWithLifecycle(prefs.sidebarHidden)
    return remember(prefs, hidden) {
        SidebarToggle(hidden) { prefs.setBool(PreferenceKeys.SIDEBAR_HIDDEN, !hidden) }
    }
}

private val AppPreferences.sidebarHidden: Boolean
    get() = bool(PreferenceKeys.SIDEBAR_HIDDEN) == true
