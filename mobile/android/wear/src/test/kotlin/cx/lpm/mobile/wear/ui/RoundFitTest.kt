package cx.lpm.mobile.wear.ui

import kotlin.math.hypot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RoundFitTest {
    /** A 52 dp button on the smallest round watch, 192 dp across. */
    private val button = 52f / 192f

    @Test
    fun aRowInTheMiddleKeepsItsSize() {
        val top = 0.5f - button / 2
        assertEquals(1f, RoundFit.scale(top, top + button))
        assertEquals(1f, RoundFit.alpha(top, top + button))
    }

    @Test
    fun aButtonStaysInsideTheCircleWhereverItCanBeRead() {
        for (step in 0..1000) {
            val top = step / 1000f
            val scale = RoundFit.scale(top, top + button)
            if (RoundFit.alpha(top, top + button) < 1f) continue
            val lower = top + button / 2 >= 0.5f
            val outer = if (lower) {
                top - 0.5f + scale * button
            } else {
                0.5f - top - button +
                    scale * button
            }
            val corner = scale * button / 2
            val x = scale * (0.5f - RoundFit.SIDE) - corner
            assertTrue("a row at $top sticks out", hypot(x, outer - corner) + corner <= 0.5f)
        }
    }

    @Test
    fun theTopAndBottomShrinkAlike() {
        val above = RoundFit.scale(0.1f, 0.1f + button)
        val below = RoundFit.scale(0.9f - button, 0.9f)
        assertEquals(above, below, 0.0001f)
        assertTrue(above < 1f)
    }

    @Test
    fun aRowLeavingTheScreenFadesOut() {
        assertEquals(0f, RoundFit.alpha(1f, 1f + button))
        assertTrue(RoundFit.scale(1f, 1f + button) > 0f)
    }

    @Test
    fun aRowTallerThanTheScreenKeepsItsSizeWhileItsRead() {
        for (step in -100..50) {
            val top = step / 100f
            assertEquals(1f, RoundFit.scale(top, top + 1.2f))
        }
    }

    @Test
    fun fewerWordsNeedLessShrinking() {
        assertTrue(RoundFit.scale(0.1f, 0.2f, 0.6f) > RoundFit.scale(0.1f, 0.2f))
    }
}
