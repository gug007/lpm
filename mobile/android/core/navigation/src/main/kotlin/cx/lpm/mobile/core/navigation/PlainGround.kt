package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavMetadataKey
import androidx.navigation3.runtime.metadata

/**
 * Marks a screen on the plain background rather than the grouped one, which its end fades
 * into under the bottom bar (iOS's `onPlainGround()`).
 */
object PlainGround : NavMetadataKey<Boolean> {
    val metadata: Map<String, Any> = metadata { put(PlainGround, true) }
}
