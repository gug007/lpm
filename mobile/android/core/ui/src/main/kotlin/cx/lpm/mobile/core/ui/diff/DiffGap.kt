package cx.lpm.mobile.core.ui.diff

import androidx.compose.runtime.Immutable

/**
 * Unchanged lines a diff leaves out: [count] of them (null below the last hunk, where the
 * diff alone doesn't say how many follow) from [start], numbered as in the old file.
 */
@Immutable
data class DiffGap(val place: Place, val count: Int?, val start: Int) {
    enum class Place { Above, Between, Below }

    /** How many one tap shows: all of a short gap, else the ones nearest the changes. */
    val next: Int?
        get() = when {
            count == null -> null
            count <= 2 * STEP -> count
            place == Place.Between -> 2 * STEP
            else -> STEP
        }

    /** The lines one tap shows, in the old file's numbers; none while [count] isn't known. */
    val opening: List<IntRange>
        get() {
            if (count == null || count <= 0) return emptyList()
            val all = start until start + count
            if (next == count) return listOf(all)
            val first = start until start + STEP
            val last = all.last - STEP + 1..all.last
            return when (place) {
                Place.Above -> listOf(last)
                Place.Between -> listOf(first, last)
                Place.Below -> listOf(first)
            }
        }

    private companion object {
        const val STEP = 20
    }
}
