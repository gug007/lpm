package cx.lpm.mobile.core.ui.media

import cx.lpm.mobile.core.data.session.MacFileBytes
import cx.lpm.mobile.core.model.MediaFile
import cx.lpm.mobile.core.ui.DecodedImage
import cx.lpm.mobile.core.ui.decodeImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** A picture an answer names, as the phone has it. */
sealed interface ConversationMediaPicture {
    /** What it holds decoded. */
    val bytes: Int get() = 0

    data object Loading : ConversationMediaPicture

    class Loaded(val image: DecodedImage) : ConversationMediaPicture {
        override val bytes = image.bitmap.width * image.bitmap.height * 4
    }

    /** Moved, deleted, or not to be read. */
    data object Failed : ConversationMediaPicture
}

/**
 * The pictures answers name and videos' stills (iOS `ConversationMediaStore`), pulled
 * off the Mac a range at a time as their rows show and scaled to what a row needs. A few
 * screens' worth are kept.
 */
class ConversationMediaPictures(
    private val files: MacFileBytes?,
    private val scope: CoroutineScope,
    private val project: String
) {
    private val mutable = MutableStateFlow<Map<MediaFile, ConversationMediaPicture>>(emptyMap())
    val pictures: StateFlow<Map<MediaFile, ConversationMediaPicture>> = mutable.asStateFlow()

    fun load(file: MediaFile) {
        val files = files ?: return
        when (mutable.value[file]) {
            ConversationMediaPicture.Loading, is ConversationMediaPicture.Loaded -> return
            else -> Unit
        }
        mutable.update { it + (file to ConversationMediaPicture.Loading) }
        scope.launch {
            val image = files.read(project, file.path)?.let { bytes ->
                withContext(Dispatchers.Default) { decodeImage(bytes, LONG_SIDE) }
            }
            mutable.update { shown ->
                val next = LinkedHashMap(shown)
                next.remove(file)
                next[file] =
                    image?.let(ConversationMediaPicture::Loaded) ?: ConversationMediaPicture.Failed
                var total = next.values.sumOf { it.bytes }
                val oldest = next.values.iterator()
                while (total > BUDGET && next.size > 1) {
                    total -= oldest.next().bytes
                    oldest.remove()
                }
                next
            }
        }
    }

    private companion object {
        /** Pixels on the long side: a full-width row at 3×. */
        const val LONG_SIDE = 1400

        /** Decoded pixels kept: a few screens' worth. */
        const val BUDGET = 64 shl 20
    }
}
