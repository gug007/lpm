package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.IconTone.Look
import kotlin.math.hypot
import org.junit.Assert.assertEquals
import org.junit.Test

class IconToneTest {
    private fun argb(a: Int, r: Int, g: Int, b: Int) = (a shl 24) or (r shl 16) or (g shl 8) or b

    private val clear = 0

    /** A SIDE square: [inner] inside a disc of radius [r], [outer] around it, [core] in its middle. */
    private fun disc(
        r: Double,
        inner: Int,
        outer: Int = clear,
        core: Pair<Double, Int>? = null
    ): IntArray {
        val c = IconTone.SIDE / 2.0
        return IntArray(IconTone.SIDE * IconTone.SIDE) { i ->
            val d = hypot(i % IconTone.SIDE + 0.5 - c, i / IconTone.SIDE + 0.5 - c)
            when {
                core != null && d < core.first -> core.second
                d < r -> inner
                else -> outer
            }
        }
    }

    private fun looks(px: IntArray) = IconTone.of(px).let { listOf(it.look(true), it.look(false)) }

    @Test
    fun drawsAOneToneGlyphInTheLabelColor() {
        assertEquals(listOf(Look.Tint, Look.Tint), looks(disc(12.0, argb(255, 24, 23, 23))))
        assertEquals(listOf(Look.Tint, Look.Tint), looks(disc(12.0, argb(255, 255, 255, 255))))
    }

    @Test
    fun leavesTwoToneMarksAndTilesAlone() {
        val white = argb(255, 255, 255, 255)
        val ring = disc(14.0, white, core = 7.0 to argb(255, 0, 0, 0))
        assertEquals(listOf(Look.Plain, Look.Plain), looks(ring))
        assertEquals(listOf(Look.Plain, Look.Plain), looks(disc(8.0, white, argb(255, 20, 20, 30))))
    }

    @Test
    fun putsADarkColoredMarkOnAPlateInTheDarkOnly() {
        assertEquals(listOf(Look.Plate, Look.Plain), looks(disc(12.0, argb(255, 26, 43, 92))))
        assertEquals(listOf(Look.Plain, Look.Plain), looks(disc(12.0, argb(255, 244, 128, 36))))
    }

    @Test
    fun drawsAnEmptyIconAsItIs() {
        assertEquals(listOf(Look.Plain, Look.Plain), looks(IntArray(16)))
    }
}
