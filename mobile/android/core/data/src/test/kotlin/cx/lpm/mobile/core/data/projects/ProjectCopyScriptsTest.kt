package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.CopyScript
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProjectCopyScriptsTest {
    private fun TestScope.settle() = testScheduler.runCurrent()

    private val listed = """{"t":"projects","projects":[{"name":"web"}]}"""

    private fun scripts(t: String, setup: String, held: Boolean = false) =
        """{"t":"$t","project":"web","ok":true,"scripts":{
            "setup":{"command":"$setup","repo":"npm ci","held":$held},
            "cleanup":{"command":"","repo":"","held":false}}}"""

    @Test
    fun `what was typed is saved once, and only when it's news`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.COPY_SCRIPTS_FEATURE))
        socket.receive(listed)
        settle()
        val store = h.projects
        val web = store.state.value.project("web")!!
        store.saveCopyScripts(web, CopyScriptsDraft(setup = "make db"))
        assertTrue(socket.sentOf("setCopyScripts").isEmpty())

        store.loadCopyScripts(web)
        assertEquals("web", socket.sentOf("copyScripts").single().string("project"))
        socket.receive(scripts("copyScripts", "npm ci", held = true))
        settle()
        assertEquals(
            CopyScript("npm ci", repo = "npm ci", held = true),
            store.state.value.copyScripts.getValue("web").setup
        )

        store.saveCopyScripts(web, CopyScriptsDraft(setup = "npm ci "))
        assertTrue(socket.sentOf("setCopyScripts").isEmpty())
        repeat(2) { store.saveCopyScripts(web, CopyScriptsDraft(setup = " make db ")) }
        val sent = socket.sentOf("setCopyScripts").single()
        assertEquals("make db", sent.string("setup"))
        assertEquals("", sent.string("cleanup"))
    }

    @Test
    fun `only a repo's script that was shown is allowed`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.COPY_SCRIPTS_FEATURE))
        socket.receive(listed)
        socket.receive(scripts("copyScripts", "npm ci", held = true))
        settle()
        val web = h.projects.state.value.project("web")!!
        h.projects.allowCopyScripts(web)
        h.projects.saveCopyScripts(web, CopyScriptsDraft(setup = "make db"))
        h.projects.allowCopyScripts(web)
        val sent = socket.sentOf("allowCopyScripts")
        assertEquals(listOf("npm ci", ""), sent.map { it.string("setup") })
        assertEquals(listOf("", ""), sent.map { it.string("cleanup") })
    }

    @Test
    fun `a refused save is shown and what was typed is dropped`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.COPY_SCRIPTS_FEATURE))
        socket.receive(listed)
        socket.receive(scripts("copyScripts", ""))
        settle()
        val web = h.projects.state.value.project("web")!!
        h.projects.saveCopyScripts(web, CopyScriptsDraft(cleanup = "make drop"))
        socket.receive("""{"t":"setCopyScripts","project":"web","ok":false,"error":"disk full"}""")
        settle()
        assertNull(h.projects.state.value.copyScripts["web"])
    }

    @Test
    fun `a Mac without it is left alone`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        socket.receive(listed)
        settle()
        assertFalse(h.projects.canSetCopyScripts)
        h.projects.loadCopyScripts(h.projects.state.value.project("web")!!)
        assertTrue(socket.sentOf("copyScripts").isEmpty())
    }
}
