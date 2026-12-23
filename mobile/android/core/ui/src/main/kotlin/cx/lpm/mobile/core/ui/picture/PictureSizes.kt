package cx.lpm.mobile.core.ui.picture

import androidx.compose.ui.geometry.Size

/** How big two pictures drawn over each other are, and the box that holds both. */
data class PictureSizes(val stage: Size, val before: Size, val after: Size) {
    companion object {
        /**
         * Both at one scale, so a picture that grew looks bigger, and never larger than
         * they are.
         */
        fun of(before: Size, after: Size, box: Size): PictureSizes {
            val width = maxOf(before.width, after.width)
            val height = maxOf(before.height, after.height)
            if (width <= 0 || height <= 0) return PictureSizes(Size.Zero, Size.Zero, Size.Zero)
            val scale = minOf(1f, box.width / width, box.height / height)
            return PictureSizes(Size(width, height) * scale, before * scale, after * scale)
        }
    }
}
