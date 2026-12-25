package cx.lpm.mobile.feature.memory.search

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.MemorySession
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.feature.memory.data.MemorySearchAnswer
import cx.lpm.mobile.feature.memory.demoSession
import cx.lpm.mobile.feature.memory.liveSession
import cx.lpm.mobile.feature.memory.memory
import cx.lpm.mobile.feature.memory.memoryReply
import cx.lpm.mobile.feature.memory.settle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases of the iOS `MemorySearchTests`, so both phones find the same rows. */
class MemorySearchTest {
    private fun session(name: String, title: String, content: String) =
        MemorySession(name, title, path = "", updatedAt = 1, size = 1, content = content)

    private val billing = session(
        "billing-flow",
        "Billing with Stripe",
        """
        # Billing with Stripe

        ## Goal
        Retire the invoice job.

        ## Current state
        - The **Webhook** runs twice on a slow network.
        """.trimIndent()
    )
    private val login = session("login", "Login loop", "# Login loop")

    private fun names(query: String, hits: List<MemorySearchHit>? = null) =
        listOf(billing, login).searched(query, hits).map { it.session.name }

    private fun found(session: MemorySession, query: String, hits: List<MemorySearchHit>? = null) =
        listOf(session).searched(query, hits).firstOrNull()?.found

    @Test
    fun `every word has to be in the title, the id or the text`() {
        assertEquals(listOf("billing-flow"), names("STRIPE webhook"))
        assertEquals(listOf("billing-flow"), names("billing-flow"))
        assertEquals(emptyList<String>(), names("stripe login"))
        assertEquals(listOf("billing-flow", "login"), names("  "))
    }

    @Test
    fun `a row says where its text has the words only when title and goal don't`() {
        assertEquals("The Webhook runs twice on a slow network.", found(billing, "webhook"))
        assertEquals("", found(billing, "stripe invoice"))
        assertEquals("billing-flow", found(billing, "billing-flow"))
    }

    @Test
    fun `the Mac's hits join what the phone finds, in the list's order`() {
        val hits = listOf(MemorySearchHit("login", "The cookie from stripe is dropped"))
        assertEquals(listOf("billing-flow", "login"), names("stripe", hits))
        assertEquals("The cookie from stripe is dropped", found(login, "stripe", hits))
    }

    @Test
    fun `a long line starts near the word`() {
        val line = found(session("a", "A", "word ".repeat(60) + "needle and more"), "needle")!!
        assertTrue(line.startsWith("…word"))
        assertTrue("needle" in line.take(60))
    }

    @Test
    fun `an older Mac is not waited for`() = runTest {
        val t = liveSession()
        val socket = t.connectReady()
        val search = t.memory.search
        search.ask("web", "stripe")
        assertTrue(socket.sentOf("memorySearch").isEmpty())
        assertFalse(search.searching("web", "stripe"))
        search.apply("web", "stripe", listOf(MemorySearchHit("late", "")), null)
        assertNull("nobody asked", search.state.value.answer("web", "stripe"))
    }

    @Test
    fun `only the answer to what's asked now counts, and a changed list asks again`() = runTest {
        val t = liveSession()
        val socket = t.connectReady(features = listOf(LpmClient.MEMORY_SEARCH_FEATURE))
        val search = t.memory.search
        search.ask("web", "str")
        search.ask("web", " stripe ")
        socket.receive(reply("str", "a"))
        t.settle(0)
        assertTrue(search.searching("web", "stripe"))
        socket.receive(reply("stripe", "b"))
        t.settle(0)
        assertEquals(
            MemorySearchAnswer("stripe", listOf(MemorySearchHit("b", "x"))),
            search.state.value.answer("web", "stripe")
        )

        socket.receive(memoryReply("web", names = arrayOf("b")))
        t.settle(0)
        val asked = socket.sentOf("memorySearch").map { it.string("query") }
        assertEquals(listOf("str", "stripe", "stripe"), asked)
        assertFalse("the old hits stay meanwhile", search.searching("web", "stripe"))

        search.clear("web")
        assertNull(search.state.value.answer("web", "stripe"))
    }

    @Test
    fun `a Mac that doesn't answer says so`() = runTest {
        val t = liveSession()
        val socket = t.connectReady(features = listOf(LpmClient.MEMORY_SEARCH_FEATURE))
        t.memory.search.ask("web", "stripe")
        repeat(3) {
            t.settle(10_000)
            socket.receive("""{"t":"pong"}""")
        }
        assertEquals(
            "Search timed out. Try again.",
            t.memory.search.state.value.answer("web", "stripe")?.error
        )
    }

    @Test
    fun `the demo Mac searches the whole text`() = runTest {
        val t = demoSession()
        t.memory.search.ask("storefront", " cold run ")
        assertTrue(t.memory.search.searching("storefront", "cold run"))
        t.settle()
        val hits = t.memory.search.state.value.answer("storefront", "cold run")!!.hits
        assertEquals(listOf("checkout-redesign"), hits.map { it.name })
        assertTrue("cold run" in hits.first().line)
    }

    private fun reply(query: String, name: String): String =
        """{"t":"memorySearch","project":"web","query":"$query","ok":true,""" +
            """"hits":[{"name":"$name","line":"x"}]}"""
}
