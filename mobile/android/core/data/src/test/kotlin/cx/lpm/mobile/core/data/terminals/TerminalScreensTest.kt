package cx.lpm.mobile.core.data.terminals

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TerminalScreensTest {
    private val screens = TerminalScreens()
    private val got = mutableListOf<String>()

    private fun hooks(
        name: String,
        resume: () -> Unit = {},
        submitting: () -> Boolean = { false }
    ) = TerminalHooks(
        seed = { _, _, _, _ -> },
        output = { got += "$name:$it" },
        submit = {},
        capture = { _, _ -> },
        submitting = submitting,
        resume = resume
    )

    private fun output(data: String): List<String> {
        got.clear()
        screens.live("t").forEach { it.output(data) }
        return got.toList()
    }

    @Test
    fun aScreenThatIsLeftFollowsTheTerminalUntilItsMessageIsIn() {
        var sending = true
        screens.open("t", "left", hooks("left") { sending })
        assertEquals(listOf("left:a"), output("a"))
        assertEquals(TerminalScreens.Closed.Unseen, screens.leave("t", "left"))
        assertNull(screens.current("t"))
        assertEquals(listOf("left:a"), output("a"))
        screens.open("t", "back", hooks("back"))
        assertEquals(listOf("left:b", "back:b"), output("b"))
        sending = false
        assertEquals(listOf("back:c"), output("c"))
        assertEquals(TerminalScreens.Closed.Covered, screens.close("t", "left"))
        assertEquals(TerminalScreens.Closed.Last, screens.close("t", "back"))
        assertEquals(emptyList<String>(), output("d"))
    }

    @Test
    fun aCopyThatIsLeftShowsTheOneUnderIt() {
        screens.open("t", "under", hooks("under"))
        screens.open("t", "pushed", hooks("pushed") { true })
        assertEquals(TerminalScreens.Closed.Revealed, screens.leave("t", "pushed"))
        assertEquals(listOf("under:a", "pushed:a"), output("a"))
        assertEquals(TerminalScreens.Closed.Unseen, screens.close("t", "under"))
        assertEquals(TerminalScreens.Closed.Last, screens.close("t", "pushed"))
    }

    @Test
    fun oneCopyTypesAtATime() {
        var resumed = 0
        screens.open("t", "left", hooks("left") { true })
        screens.open("t", "back", hooks("back", resume = { resumed++ }))
        assertTrue(screens.mayType("t", "left"))
        assertTrue(screens.mayType("t", "left"))
        assertFalse(screens.mayType("t", "back"))
        assertTrue(screens.mayType("other", "back"))
        screens.typed("t", "back")
        assertEquals(0, resumed)
        screens.close("t", "left")
        assertEquals(1, resumed)
        assertTrue(screens.mayType("t", "back"))
    }
}
