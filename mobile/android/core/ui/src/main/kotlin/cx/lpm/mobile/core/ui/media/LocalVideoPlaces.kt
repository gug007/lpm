package cx.lpm.mobile.core.ui.media

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.prefs.VideoPlaces
import kotlinx.coroutines.flow.map

/** Where videos were left; nowhere where nothing provides it (tests, previews). */
val LocalVideoPlaces = staticCompositionLocalOf<VideoPlaces?> { null }

/** The second the video at [path] was left at; 0 when it isn't partway. */
@Composable
internal fun videoPlace(path: String): Double {
    val places = LocalVideoPlaces.current ?: return 0.0
    val at by remember(places, path) { places.all.map { it[path] ?: 0.0 } }
        .collectAsStateWithLifecycle(places.place(path))
    return at
}
