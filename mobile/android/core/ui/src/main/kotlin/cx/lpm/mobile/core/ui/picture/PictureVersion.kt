package cx.lpm.mobile.core.ui.picture

import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap

/** One version of a changed picture, as a row has it. */
sealed interface PictureVersion {
    data object Loading : PictureVersion

    data object Absent : PictureVersion

    @Immutable
    data class Shown(
        val image: ImageBitmap,
        /** The picture's own size, however large it's drawn. */
        val pixels: Size,
        val bytes: Long,
        /** The same for the same picture. */
        val stamp: Long
    ) : PictureVersion

    /** [message] is null for one that arrived and can't be drawn here. */
    data class Failed(val message: String?) : PictureVersion

    /** A picture, or one on its way. */
    val isPicture: Boolean get() = this is Loading || this is Shown
}
