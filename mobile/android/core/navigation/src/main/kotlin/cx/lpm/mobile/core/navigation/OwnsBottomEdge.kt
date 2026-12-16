package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavMetadataKey
import androidx.navigation3.runtime.metadata

/**
 * Marks a screen whose own bar or composer has the bottom edge, so the tabs make way for
 * it (iOS's `ownsBottomEdge()`): `entry<K>(metadata = OwnsBottomEdge.metadata)`.
 */
object OwnsBottomEdge : NavMetadataKey<Boolean> {
    val metadata: Map<String, Any> = metadata { put(OwnsBottomEdge, true) }
}
