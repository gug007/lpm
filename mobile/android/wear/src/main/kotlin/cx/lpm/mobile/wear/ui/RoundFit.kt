package cx.lpm.mobile.wear.ui

import kotlin.math.sqrt

/**
 * How far a list's row has to shrink to stay inside a round screen, from where its top and
 * bottom are. Lengths are fractions of the screen's height, which is the circle's diameter.
 */
object RoundFit {
    /** Room on each side of a full row. */
    const val SIDE = 0.052f

    /** Smaller than this a row can't be read, so it fades out on its way off the screen. */
    private const val SMALLEST = 0.5f
    private const val GONE = 0.25f

    private const val RADIUS = 0.5f
    private const val MARGIN = 0.005f

    /** A row's corners, a little squarer than a button's. */
    private const val CORNER = 0.1f

    /** A row this tall is read as it scrolls, so it keeps its size. */
    private const val TALL = 0.65f
    private const val TALLEST = 0.9f

    /** [width] is how much of a full row the item's content takes. */
    fun scale(top: Float, bottom: Float, width: Float = 1f): Float =
        fit(top, bottom, width).coerceAtLeast(SMALLEST)

    fun alpha(top: Float, bottom: Float, width: Float = 1f): Float =
        ((fit(top, bottom, width) - GONE) / (SMALLEST - GONE)).coerceIn(0f, 1f)

    /**
     * The scale at which the corner nearest the screen's edge touches the circle, the row
     * held by its other end. With the corner's center at (s·x, inner + s·y) that is
     * hypot(s·x, inner + s·y) + s·corner = reach, a quadratic in s.
     */
    private fun fit(top: Float, bottom: Float, width: Float): Float {
        val height = bottom - top
        if (height <= 0f) return 1f
        val inner = if (top + bottom >= 2 * RADIUS) top - RADIUS else RADIUS - bottom
        val reach = RADIUS - MARGIN
        if (inner >= reach) return 0f
        val corner = minOf(CORNER, height / 2)
        val x = (RADIUS - SIDE) * width - corner
        val y = height - corner
        val a = x * x + y * y - corner * corner
        val b = inner * y + reach * corner
        val c = inner * inner - reach * reach
        val root = b * b - a * c
        val scale = if (a <= 0f || root < 0f) 1f else ((sqrt(root) - b) / a).coerceIn(0f, 1f)
        val tall = ((height - TALL) / (TALLEST - TALL)).coerceIn(0f, 1f)
        return scale + (1f - scale) * tall
    }
}
