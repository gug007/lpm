package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.DecodedImage
import cx.lpm.mobile.core.ui.decodeImage
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val THUMB_PIXELS = 480
private const val FULL_PIXELS = 4096

/**
 * An image attached to a prompt, small in its bubble, fetched from the Mac as it
 * shows; tapped, it opens full size.
 */
@Composable
internal fun ConversationImageThumb(
    state: ConversationImage?,
    index: Int,
    onLoad: () -> Unit,
    modifier: Modifier = Modifier
) {
    val load by rememberUpdatedState(onLoad)
    LaunchedEffect(Unit) { load() }
    val bytes = (state as? ConversationImage.Loaded)?.data
    // Decoded once loaded: null while that's under way, and for bytes that aren't one.
    val thumb by produceState<Result<DecodedImage?>?>(null, bytes) {
        value = bytes?.let {
            Result.success(
                withContext(Dispatchers.Default) {
                    decodeImage(it, THUMB_PIXELS)
                }
            )
        }
    }
    var opened by remember { mutableStateOf(false) }
    val label = stringResource(R.string.conversation_image, index + 1)
    val shown = thumb?.getOrNull()
    Box(
        modifier
            .size(width = 120.dp, height = 84.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(LpmTheme.colors.label.copy(alpha = 0.08f))
            .clickableNoIndication({ if (shown != null) opened = true })
            .clearAndSetSemantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        when {
            shown != null -> Image(
                bitmap = shown.bitmap,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )

            state is ConversationImage.Failed || thumb != null -> Unavailable()

            else -> ActivityIndicator(size = ActivityIndicatorSize.Small)
        }
    }
    if (opened && bytes != null) {
        ConversationImageViewer(bytes = bytes, onDismiss = { opened = false })
    }
}

@Composable
private fun Unavailable() {
    Icon(
        painter = painterResource(DesignR.drawable.ic_image),
        contentDescription = null,
        tint = LpmTheme.colors.secondaryLabel,
        modifier = Modifier.size(22.dp)
    )
}

/** [bytes] decoded at full size, null until then and for bytes that aren't an image. */
@Composable
internal fun rememberFullImage(bytes: ByteArray): DecodedImage? {
    val image by produceState<DecodedImage?>(null, bytes) {
        value = withContext(Dispatchers.Default) { decodeImage(bytes, FULL_PIXELS) }
    }
    return image
}
