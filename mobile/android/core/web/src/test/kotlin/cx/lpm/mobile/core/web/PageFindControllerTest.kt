package cx.lpm.mobile.core.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PageFindControllerTest {
    private val asked = mutableListOf<String>()
    private val page = object : FindablePage {
        override fun findAll(text: String) {
            asked += "all $text"
        }

        override fun findNext(forward: Boolean) {
            asked += if (forward) "next" else "previous"
        }

        override fun clear() {
            asked += "clear"
        }
    }

    @Test
    fun stepsOnlyThroughMatches() {
        val find = PageFindController()
        assertFalse(find.ready)
        find.attach(page)
        assertTrue(find.ready)
        find.find("churn")
        find.step(forward = true)
        find.found(0, 2)
        find.step(forward = true)
        find.step(forward = false)
        assertEquals(listOf("all churn", "next", "previous"), asked)
    }

    @Test
    fun searchesAgainOnlyWhileFinding() {
        val find = PageFindController()
        find.attach(page)
        find.again()
        find.find("churn")
        find.again()
        assertEquals(listOf("all churn", "all churn"), asked)
        find.clear()
        find.again()
        assertEquals(listOf("all churn", "all churn", "clear"), asked)
    }

    @Test
    fun forgetsTheMatchesWithTheQueryOrThePage() {
        val find = PageFindController()
        find.attach(page)
        find.find("churn")
        find.found(1, 3)
        find.find("")
        assertEquals(0, find.count)
        find.found(1, 3)
        find.detach()
        assertEquals(0, find.count)
        assertFalse(find.ready)
    }
}
