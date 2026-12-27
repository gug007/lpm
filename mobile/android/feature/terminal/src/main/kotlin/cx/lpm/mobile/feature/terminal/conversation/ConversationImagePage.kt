package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.ui.rememberZoomState
import cx.lpm.mobile.core.ui.zoomable

/**
 * One of a prompt's images as large as the screen, to pinch or double tap closer, fetched
 * with [onLoad] when it isn't here yet. [onType] hears what kind of image it is.
 */
@Composable
internal fun ConversationImagePage(
    state: ConversationImage?,
    label: String,
    onLoad: () -> Unit,
    onType: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val load by rememberUpdatedState(onLoad)
    val tell by rememberUpdatedState(onType)
    LaunchedEffect(Unit) { load() }
    val image = (state as? ConversationImage.Loaded)?.let { rememberFullImage(it.data) }
    val zoom = rememberZoomState()
    LaunchedEffect(image) { image?.let { tell(it.mimeType) } }
    Box(modifier.fillMaxSize()) {
        if (image != null) {
            Image(
                bitmap = image.bitmap,
                contentDescription = label,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .fillMaxSize()
                    .zoomable(zoom, panWithOneFinger = true)
            )
        } else {
            ActivityIndicator(Modifier.align(Alignment.Center))
        }
    }
}
