package cx.lpm.mobile.feature.terminal.history

import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Undo of a deleted message and what a search shows (iOS `HistoryUndoTests`). */
@OptIn(ExperimentalCoroutinesApi::class)
class HistoryUndoTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.connected(): Pair<TestSession, FakeSocket> {
        val t = TestSession(this, stores = setOf(SessionStore.Factory(::HistoryStore)))
        return t to t.connectReady()
    }

    private fun item(id: String, at: Long, kind: String = "sent") =
        """{"id":"$id","text":"message $id","kind":"$kind","favorite":true,"folder":null,"at":$at,"seq":1,"timestamp":$at}"""

    private fun FakeSocket.page(vararg items: String, hasMore: Boolean = false) =
        receive("""{"t":"historyQuery","items":[${items.joinToString(",")}],"hasMore":$hasMore}""")

    private fun FakeSocket.deleted(item: String?) =
        receive("""{"t":"historyDelete","ok":true,"deleted":$item}""")

    private fun HistoryStore.open(project: String? = null, search: String = "") =
        loadFirst(project, search, favoritesOnly = false, folder = null)

    private fun HistoryStore.ids() = state.value.items.map { it.id }

    @Test
    fun `an undone delete puts the message back in its place, as the Mac gave it`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open()
        socket.page(item("a", 3), item("b", 2), item("c", 1))
        testScheduler.runCurrent()
        store.delete("b")
        testScheduler.runCurrent()
        assertEquals(listOf("a", "c"), store.ids())
        assertNull(store.state.value.notice)
        socket.deleted(item("b", 2))
        testScheduler.runCurrent()
        val notice = store.state.value.notice as HistoryNotice.Deleted
        assertEquals("message b", notice.messages.single().message.string("text"))

        store.undoDelete()
        testScheduler.runCurrent()
        assertNull(store.state.value.notice)
        assertEquals(listOf("a", "b", "c"), store.ids())
        assertEquals(
            Json.parseToJsonElement(item("b", 2)),
            socket.sentOf("historyRestore").single().obj("message")
        )
        socket.receive("""{"t":"historyRestore","ok":true}""")
        testScheduler.runCurrent()
        assertEquals("nothing to ask for again", 1, socket.sentOf("historyQuery").size)
    }

    @Test
    fun `deletes in a row share one Undo`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open()
        socket.page(item("a", 3), item("b", 2), item("c", 1))
        testScheduler.runCurrent()
        store.delete("a")
        store.delete("c")
        testScheduler.runCurrent()
        assertEquals(listOf("b"), store.ids())
        socket.deleted(item("a", 3))
        socket.deleted(item("c", 1))
        testScheduler.runCurrent()
        assertEquals(2, (store.state.value.notice as HistoryNotice.Deleted).messages.size)
        store.undoDelete()
        testScheduler.runCurrent()
        assertEquals(listOf("a", "b", "c"), store.ids())
        assertEquals(2, socket.sentOf("historyRestore").size)
    }

    @Test
    fun `no Undo where there is nothing to put back`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open()
        socket.page(item("a", 3), item("b", 2))
        testScheduler.runCurrent()
        store.delete("a")
        socket.deleted(null)
        store.delete("b")
        socket.receive("""{"t":"historyDelete","ok":true}""")
        testScheduler.runCurrent()
        assertNull(store.state.value.notice)
        assertTrue(store.ids().isEmpty())

        store.screenDidClose()
        socket.deleted(item("a", 3))
        testScheduler.runCurrent()
        assertNull("the sheet is closed", store.state.value.notice)
    }

    @Test
    fun `a delete that failed says why and asks for the list again`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open()
        socket.page(item("a", 3))
        testScheduler.runCurrent()
        store.delete("a")
        socket.receive("""{"t":"historyDelete","ok":false,"error":"The disk is full"}""")
        testScheduler.runCurrent()
        assertEquals(HistoryNotice.DeleteFailed("The disk is full"), store.state.value.notice)
        socket.page(item("a", 3))
        testScheduler.runCurrent()
        assertEquals(listOf("a"), store.ids())
    }

    @Test
    fun `a message back after the list moved on is asked for again`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open("shop")
        socket.page(item("a", 3), item("b", 2))
        testScheduler.runCurrent()
        store.delete("a")
        socket.deleted(item("a", 3))
        testScheduler.runCurrent()
        store.open()
        socket.page(item("b", 2))
        testScheduler.runCurrent()
        store.undoDelete()
        assertEquals(listOf("b"), store.ids())
        socket.receive("""{"t":"historyRestore","ok":true}""")
        testScheduler.runCurrent()
        assertEquals(3, socket.sentOf("historyQuery").size)
        socket.page(item("a", 3), item("b", 2))
        testScheduler.runCurrent()
        assertEquals(listOf("a", "b"), store.ids())
    }

    @Test
    fun `a search with nothing in the project counts the other projects`() = runTest {
        val (t, socket) = connected()
        val vm = HistoryViewModel(SessionKey.Live, "storefront", t.sessions)
        backgroundScope.launch { vm.uiState.collect {} }
        vm.setSearch(" cart ")
        testScheduler.advanceTimeBy(301)
        testScheduler.runCurrent()
        socket.page()
        testScheduler.runCurrent()
        assertTrue(vm.uiState.value.showsEmpty)
        assertNull(vm.uiState.value.elsewhere)
        val counting = socket.sentOf("historyQuery").last()
        assertNull(counting.string("project"))
        assertEquals("cart", counting.string("search"))
        socket.page(item("a", 3), item("b", 2), hasMore = true)
        testScheduler.runCurrent()
        assertEquals(HistoryElsewhere("cart", 2, more = true), vm.uiState.value.elsewhere)
        assertTrue("counted, not listed", vm.uiState.value.items.isEmpty())

        vm.setSearch("cart badge")
        testScheduler.runCurrent()
        assertNull("another search's count", vm.uiState.value.elsewhere)
    }

    @Test
    fun `the Drafts filter counts drafts, past pages without one`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.loadFirst("shop", "cart", favoritesOnly = false, folder = null, draftsOnly = true)
        socket.page(item("a", 9))
        testScheduler.runCurrent()
        socket.page(item("a", 9), item("b", 8), hasMore = true)
        testScheduler.runCurrent()
        assertNull(store.state.value.elsewhere)
        assertEquals("8", socket.sentOf("historyQuery").last().obj("before")!!["at"].toString())
        socket.page(item("c", 7, kind = "draft"), item("d", 6))
        testScheduler.runCurrent()
        assertEquals(HistoryElsewhere("cart", 1, more = false), store.state.value.elsewhere)
    }

    @Test
    fun `deleting the last match counts the others once the Mac has deleted it`() = runTest {
        val (t, socket) = connected()
        val store = t.store<HistoryStore>()
        store.open("shop", search = "cart")
        socket.page(item("a", 3))
        testScheduler.runCurrent()
        store.delete("a")
        testScheduler.runCurrent()
        assertEquals(1, socket.sentOf("historyQuery").size)
        socket.deleted(item("a", 3))
        testScheduler.runCurrent()
        assertNull(socket.sentOf("historyQuery").last().string("project"))
        socket.page(item("b", 2))
        testScheduler.runCurrent()
        assertEquals(HistoryElsewhere("cart", 1, more = false), store.state.value.elsewhere)
        assertEquals(1, (store.state.value.notice as HistoryNotice.Deleted).messages.size)
    }

    @Test
    fun `matches are marked`() {
        val row = HistoryExcerpt.of("Fix the Cart, then the cart badge", " the cart ")
        assertEquals(
            listOf(
                "Fix " to false,
                "the Cart" to true,
                ", then " to false,
                "the cart" to true,
                " badge" to false
            ),
            row.pieces.map { it.text to it.match }
        )
        assertEquals(
            "as the Mac's search finds it",
            listOf(false),
            HistoryExcerpt.of("École", "éc").pieces.map { it.match }
        )
    }

    @Test
    fun `a match further down brings the words around it`() {
        val long = "Look through the files here. ".repeat(8) +
            "Then fix the\n\nbadge in the header"
        assertEquals(
            listOf("… ", "files here. Then fix the ", "badge", " in the header"),
            HistoryExcerpt.of(long, "badge").pieces.map { it.text }
        )
        assertEquals(
            listOf("One Two Three Four ", "badge"),
            HistoryExcerpt.of("One\nTwo\nThree\nFour badge", "badge").pieces.map { it.text }
        )
        assertEquals(
            listOf("One\nTwo ", "badge"),
            HistoryExcerpt.of("One\nTwo badge", "badge").pieces.map { it.text }
        )
    }
}
