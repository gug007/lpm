package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Finding notes on the demo Mac, a copy's shared notebook, and naming a chat. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoNotesSearchTest {
    private fun DemoHarness.search(project: String, query: String): List<Dict> =
        exchange(0.35, "notesSearch", "project" to project, "query" to query)
            .single("notesSearch").dictList("hits")

    private fun DemoHarness.chats(project: String): List<Dict> =
        exchange(0.4, "notesChats", "project" to project).single("notesChats").dictList("chats")

    @Test
    fun `every word has to be there, in the note or an attached file's name`() = runTest {
        val demo = DemoHarness(this)
        assertEquals(1, demo.search("storefront", "SPINNER slow").size)
        assertTrue(demo.search("storefront", "spinner nowhere-to-be-found").isEmpty())
        val file = demo.search("storefront", "summary-card.png").first()
        assertEquals("summary-card.png", file.dictList("files").single().string("name"))
        assertTrue(demo.search("storefront", "spinner").all { it.dictList("files").isEmpty() })
    }

    @Test
    fun `the other projects' notes answer on their own`() = runTest {
        val demo = DemoHarness(this)
        val reply = demo.exchange(
            0.45,
            "notesSearchOthers",
            "project" to "storefront",
            "query" to "bug"
        ).single("notesSearchOthers")
        assertEquals("bug", reply.string("query"))
        assertEquals(listOf("api-gateway"), reply.dictList("hits").map { it.string("project") })
    }

    @Test
    fun `a copy writes in its original's notebook`() = runTest {
        val demo = DemoHarness(this)
        val copy = demo.server.world.projects.first { it.name == "blog" }
        copy.parentName = "storefront"
        assertEquals(demo.chats("storefront"), demo.chats("blog"))
        assertEquals(demo.search("storefront", "spinner"), demo.search("blog", "spinner"))
    }

    @Test
    fun `a chat without a name takes its first note's words, and no later one's`() = runTest {
        val demo = DemoHarness(this)
        fun add(chatId: String?, text: String) = demo.exchange(
            0.5,
            "notesAddMessage",
            "project" to "storefront",
            "chatId" to chatId,
            "text" to text
        )
        val chat = demo.exchange(
            0.4,
            "notesCreateChat",
            "project" to "storefront",
            "title" to "New chat"
        ).single("notesCreateChat").dict("chat")!!.string("id")
        add(chat, "\n  Ask the bank about the refund limits before Monday\nThen write back")
        fun title() = demo.chats("storefront").single { it.string("id") == chat }.string("title")
        assertEquals("Ask the bank about the refund…", title())
        add(chat, "Another")
        assertEquals("Ask the bank about the refund…", title())
    }
}
