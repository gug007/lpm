package cx.lpm.mobile.core.navigation

import androidx.compose.runtime.compositionLocalOf
import androidx.navigation3.runtime.NavMetadataKey
import androidx.navigation3.runtime.metadata

/**
 * In two panes, the project open beside the projects list, so its row shows as
 * picked (iOS's sidebar selection); null on a phone, where the list is covered.
 */
val LocalOpenProject = compositionLocalOf<String?> { null }

/** Marks the root projects list, which stays at the side when there's room for two panes. */
object ProjectsListPane : NavMetadataKey<Boolean> {
    val metadata: Map<String, Any> = metadata { put(ProjectsListPane, true) }
}
