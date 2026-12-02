package cx.lpm.mobile.core.model

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * How a site's icon reads against the list, as the desktop (src/iconTone.ts) and iOS
 * `IconTone` judge it. Some are drawn for one background only: GitHub's is a black
 * octocat on nothing, made for light browser tabs.
 */
data class IconTone(
    /** A square of its own, whatever it holds: it reads on any background. */
    val tile: Boolean,
    /** One gray tone on clear ground: drawn in the label color instead. */
    val glyph: Boolean,
    /** How much of it shows against a dark background, 0 to 1. */
    val onDark: Double,
    /** How much of it shows against a light background, 0 to 1. */
    val onLight: Double
) {
    enum class Look { Plain, Tint, Plate }

    /**
     * A glyph takes the label color; an icon that would all but vanish on this
     * background sits on a small plate of the label color.
     */
    fun look(dark: Boolean): Look = when {
        tile -> Look.Plain
        glyph -> Look.Tint
        (if (dark) onDark else onLight) < 0.15 -> Look.Plate
        else -> Look.Plain
    }

    companion object {
        /** The side the icon is drawn at to be measured, in pixels. */
        const val SIDE = 32

        private fun linear(v: Int): Double {
            val c = v / 255.0
            return if (c <= 0.04045) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
        }

        /** The tone of an icon from its ARGB pixels, not premultiplied. */
        fun of(argb: IntArray): IconTone {
            var clear = 0
            var solid = 0
            var colorful = 0
            var dark = 0
            var light = 0
            var seenOnDark = 0
            var seenOnLight = 0
            for (p in argb) {
                val a = p ushr 24 and 0xff
                if (a < 32) clear++
                if (a < 128) continue
                solid++
                val r = p shr 16 and 0xff
                val g = p shr 8 and 0xff
                val b = p and 0xff
                if (max(r, max(g, b)) - min(r, min(g, b)) > 48) colorful++
                val y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
                if (y < 0.2) {
                    dark++
                } else if (y > 0.5) {
                    light++
                }
                if (y > 0.07) seenOnDark++
                if (y < 0.45) seenOnLight++
            }
            if (solid ==
                0
            ) {
                return IconTone(tile = false, glyph = false, onDark = 1.0, onLight = 1.0)
            }
            val n = solid.toDouble()
            return IconTone(
                tile = clear.toDouble() / argb.size < 0.1,
                glyph = colorful / n < 0.15 && min(dark, light) / n < 0.08,
                onDark = seenOnDark / n,
                onLight = seenOnLight / n
            )
        }
    }
}
