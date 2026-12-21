package cx.lpm.mobile.core.data.codex

import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CodexAccountsStoreTest {
    private val features = listOf("codexAccounts")
    private val accounts =
        """{"t":"codexAccounts","ok":true,"accounts":[""" +
            """{"id":"default","signedIn":true,"email":"you@example.com","plan":"Pro"},""" +
            """{"id":"team","label":"Team","signedIn":true,"email":"you@work.example"}]}"""

    @Test
    fun `the accounts arrive, and a failed read keeps the last ones`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        val store = h.session.store<CodexAccountsStore>()
        assertNull(store.state.value)

        socket.receive(accounts)
        testScheduler.runCurrent()
        assertEquals(listOf("default", "team"), store.state.value?.accounts?.map { it.id })

        socket.receive("""{"t":"codexAccounts","ok":false}""")
        testScheduler.runCurrent()
        assertEquals(2, store.state.value?.accounts?.size)
    }

    @Test
    fun `only a Mac that has them is asked`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        h.session.store<CodexAccountsStore>().load()
        assertEquals(0, socket.sentOf("codexAccounts").size)

        val newer = SessionHarness(this)
        val answering = newer.connectReady(features)
        newer.session.store<CodexAccountsStore>().load()
        assertEquals(1, answering.sentOf("codexAccounts").size)
    }

    @Test
    fun `a choice shows at once, and a refusal raises it and rereads`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features)
        socket.receive(
            """{"t":"projects","projects":[{"name":"storefront"},""" +
                """{"name":"storefront-2","parentName":"storefront","codexAccount":""}]}"""
        )
        testScheduler.runCurrent()
        val store = h.session.store<CodexAccountsStore>()

        store.setCodexAccount("storefront", "team")
        assertEquals("team", h.projects.state.value.project("storefront")?.codexAccount)
        store.setCodexAccount("storefront-2", null)
        assertNull(h.projects.state.value.project("storefront-2")?.codexAccount)
        assertEquals(
            listOf("\"team\"", "null"),
            socket.sentOf("setCodexAccount").map { it.getValue("account").toString() }
        )

        val projectsBefore = socket.sentOf("projects").size
        socket.receive(
            """{"t":"setCodexAccount","project":"storefront","ok":false,"error":"No such account"}"""
        )
        testScheduler.runCurrent()
        assertEquals("No such account", h.session.alerts.alerts.value.actionError)
        assertEquals(projectsBefore + 1, socket.sentOf("projects").size)
        assertEquals(1, socket.sentOf("codexAccounts").size)
    }
}
