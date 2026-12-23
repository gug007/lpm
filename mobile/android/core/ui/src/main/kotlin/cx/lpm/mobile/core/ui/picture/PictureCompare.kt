package cx.lpm.mobile.core.ui.picture

import cx.lpm.mobile.core.ui.R

/** How a changed picture is compared, one choice for every review. */
enum class PictureCompare(val key: String, val label: Int) {
    Sides("sides", R.string.ui_picture_sides),
    Swipe("swipe", R.string.ui_picture_swipe),
    Fade("fade", R.string.ui_picture_fade);

    companion object {
        fun of(key: String?): PictureCompare = entries.firstOrNull { it.key == key } ?: Sides
    }
}
