package cx.lpm.mobile.feature.notes.attachment

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import cx.lpm.mobile.core.ui.decodeImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** [bytes] decoded off the main thread, no larger than [maxDimension] pixels; null until then. */
@Composable
internal fun rememberNoteImage(bytes: ByteArray?, maxDimension: Int): State<ImageBitmap?> =
    produceState<ImageBitmap?>(null, bytes, maxDimension) {
        value =
            bytes?.let {
                withContext(Dispatchers.Default) { decodeImage(it, maxDimension)?.bitmap }
            }
    }
