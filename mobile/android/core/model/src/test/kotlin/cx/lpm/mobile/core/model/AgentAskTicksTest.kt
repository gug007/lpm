package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentAskTicksTest {
    private fun option(key: String, label: String, on: Boolean? = null) =
        AgentDialogOption(key, label, description = "", typed = false, checked = on)

    private fun dialog(vararg ticked: String, question: String = "Which pages?") = AgentDialog(
        id = "d-${ticked.sorted()}",
        question = question,
        details = emptyList(),
        options = listOf("1" to "Login", "2" to "Search", "3" to "Checkout")
            .map { (key, label) -> option(key, label, key in ticked) },
        submit = option(AgentDialogOption.SUBMIT_KEY, "Submit")
    )

    @Test
    fun `boxes ticked in a row go one by one, then Submit`() {
        val first = dialog()
        val (login, search, checkout) = first.options
        val ticks = (AgentAskTicks.of(login, first)!! + search)!!.plus(checkout)!!
        assertEquals(listOf(true, true, true), first.options.map(ticks::shown))
        assertTrue(ticks.open)
        val all = (ticks + first.submit!!)!!
        assertFalse(all.open)
        assertNull("nothing follows Submit", all + login)

        val (two, second) = all.next(dialog("1"))!!
        assertEquals("2", second.key)
        val (three, third) = two.next(dialog("1", "2"))!!
        assertEquals("3", third.key)
        val (last, submit) = three.next(dialog("1", "2", "3"))!!
        assertEquals(AgentDialogOption.SUBMIT_KEY, submit.key)
        assertTrue(last.submits)
        assertNull(last.next(null))
    }

    @Test
    fun `a box tapped twice is cleared again`() {
        val first = dialog()
        val ticks = (AgentAskTicks.of(first.options[0], first)!! + first.options[0])!!
        assertEquals(false, ticks.shown(first.options[0]))
        val (rest, again) = ticks.next(dialog("1"))!!
        assertEquals("1", again.key)
        assertNull(rest.next(dialog()))
    }

    @Test
    fun `a box that stands as wanted is left alone`() {
        val first = dialog()
        val ticks = (AgentAskTicks.of(first.options[0], first)!! + first.options[1])!! +
            first.options[2]
        assertEquals("3", ticks!!.next(dialog("1", "2"))!!.second.key)
    }

    @Test
    fun `another question takes none of them, and only a box starts them`() {
        val first = dialog()
        val ticks = (AgentAskTicks.of(first.options[0], first)!! + first.options[1])!!
        assertNull(ticks.next(dialog(question = "Which browsers?")))
        assertNull(AgentAskTicks.of(first.submit!!, first))
    }

    private val own = AgentDialogOption(
        "4",
        "Something else",
        description = "",
        typed = true,
        checked = false,
        input = true,
        text = ""
    )

    private fun withOwn(from: AgentDialog, text: String = "") = from.copy(
        options = from.options + own.copy(checked = text.isNotEmpty(), text = text)
    )

    @Test
    fun `the person's own choice goes in after the boxes, before Submit`() {
        val first = withOwn(dialog())
        val ticks = AgentAskTicks.of(first.options[0], first)!!.adding("Settings", own)!!
        assertEquals(true, ticks.shown(own))
        val all = (ticks + first.submit!!)!!
        val (words, box) = all.next(withOwn(dialog("1")))!!
        assertEquals("4", box.key)
        assertEquals("Settings", words.text)
        assertFalse(words.wrote(withOwn(dialog("1"))))
        val written = withOwn(dialog("1"), "Settings")
        assertTrue(words.wrote(written))
        assertEquals(AgentDialogOption.SUBMIT_KEY, words.next(written)!!.second.key)
        assertNull("nothing follows Submit", all.adding("More", own))
    }

    @Test
    fun `new words in a ticked box are on their way until the box holds them`() {
        val shown = withOwn(dialog(), "Settings")
        val box = shown.options.last()
        val ticks = AgentAskTicks.writing("Settings and\nhelp", box, shown)!!
        assertFalse("still the old words", ticks.wrote(shown))
        assertTrue("a wrapped line", ticks.wrote(withOwn(dialog(), "Settings and help")))
        val cleared = AgentAskTicks.writing("", box, shown)!!
        assertEquals(false, cleared.shown(box))
        assertTrue(cleared.wrote(withOwn(dialog())))
        assertNull(
            "a plain question's box",
            AgentAskTicks.writing("a", own.copy(checked = null), shown)
        )
    }
}
