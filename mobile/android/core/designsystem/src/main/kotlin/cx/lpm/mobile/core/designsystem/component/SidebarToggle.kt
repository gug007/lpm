package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf

/** Hides and shows the sidebar, as the button iOS's split view adds to its bars does. */
@Immutable
data class SidebarToggle(val hidden: Boolean, val onToggle: () -> Unit)

/**
 * The sidebar [LpmTopBar] has the button of: last in the sidebar's own bar, and first
 * in a screen's while it's hidden. Null where there's no sidebar, and in a sheet.
 */
val LocalSidebarToggle = compositionLocalOf<SidebarToggle?> { null }
