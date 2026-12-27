package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GitHistorySearchTest {
    @Test
    fun `an answer to an earlier search is dropped`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf(LpmClient.GIT_HISTORY_SEARCH_FEATURE))
        val store: GitHistoryStore = h.session.store()
        fun receive(query: String) {
            socket.receive(
                """{"t":"gitHistorySearch","project":"web","query":"$query","ok":true,""" +
                    """"commits":[{"hash":"a1"}],"hasMore":false}"""
            )
            h.scheduler.runCurrent()
        }
        assertTrue(store.canSearch)
        store.search("web", " cart ")
        store.search("web", "cart badge")
        assertEquals(
            listOf("cart", "cart badge"),
            socket.sentOf("gitHistorySearch").map { it.string("query") }
        )
        receive("cart")
        assertTrue(store.state.value.searches.getValue("web").searching)
        assertNull(store.state.value.searches.getValue("web").commits)
        receive("cart badge")
        val found = store.state.value.searches.getValue("web")
        assertFalse(found.searching)
        assertEquals(1, found.commits?.size)
        store.search("web", "  ")
        assertNull(store.state.value.searches["web"])
    }
}
