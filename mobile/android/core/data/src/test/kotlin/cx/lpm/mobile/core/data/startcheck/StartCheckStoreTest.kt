package cx.lpm.mobile.core.data.startcheck

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StartCheckStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: StartCheckStore = h.session.store()
        val held get() = store.state.value.held
        val starts get() = socket.sentOf("start").size
        val toggles get() = socket.sentOf("toggleService").size

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }

        fun tapStart() = h.projects.startProject(h.projects.state.value.projects.single())

        fun found(vararg items: String) = receive(
            """{"t":"startCheck","project":"portal","profile":"","items":[${items.joinToString()}]}"""
        )

        fun advance(millis: Long) {
            h.scheduler.advanceTimeBy(millis)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.ready(
        features: List<String> = listOf(LpmClient.START_CHECK_FEATURE),
        project: String = """{"name":"portal","label":"Portal","running":false}"""
    ): Fixture {
        val h = SessionHarness(this)
        return Fixture(h, h.connectReady(features = features))
            .also { it.receive("""{"t":"projects","projects":[$project]}""") }
    }

    @Test
    fun `a start with nothing missing goes ahead`() = runTest {
        val f = ready()
        f.tapStart()
        assertEquals("portal", f.socket.sentOf("startCheck").single().string("project"))
        assertEquals(0, f.starts)
        f.found()
        assertEquals(1, f.starts)
        assertNull(f.held)
    }

    @Test
    fun `no answer within a second starts it, and a late one holds nothing`() = runTest {
        val f = ready()
        f.tapStart()
        f.advance(1_001)
        assertEquals(1, f.starts)
        f.found(ENV)
        assertNull(f.held)
        assertEquals(1, f.starts)
    }

    @Test
    fun `one service starts once its ports are free, or as it is`() = runTest {
        val f = ready(features = listOf(LpmClient.START_CHECK_SERVICE_FEATURE), project = API)
        f.h.projects.toggleService("portal", "api")
        f.advance(0)
        val asked = f.socket.sentOf("startCheck").single()
        assertEquals("api", asked.string("service"))
        assertEquals(0, f.toggles)
        f.receive(serviceCheck(PORT))
        assertEquals("api", f.held?.name)
        assertEquals(0, f.toggles)
        f.store.start()
        f.advance(0)
        assertEquals("api", f.socket.sentOf("toggleService").single().string("service"))
        assertEquals(0, f.starts)
    }

    @Test
    fun `an older Mac isn't asked about one service`() = runTest {
        val f = ready(project = API)
        f.h.projects.toggleService("portal", "api")
        f.advance(0)
        assertEquals(0, f.socket.sentOf("startCheck").size)
        assertEquals(1, f.toggles)
    }

    private fun serviceCheck(item: String) =
        """{"t":"startCheck","project":"portal","profile":"","service":"api","items":[$item]}"""

    @Test
    fun `an older Mac, a running project and one on another computer aren't asked about`() =
        runTest {
            for (f in listOf(
                ready(features = emptyList()),
                ready(project = """{"name":"portal","running":true}"""),
                ready(project = """{"name":"portal","isRemote":true}""")
            )) {
                f.tapStart()
                assertEquals(0, f.socket.sentOf("startCheck").size)
                assertEquals(1, f.starts)
            }
        }

    @Test
    fun `something missing holds the start until it's sorted out`() = runTest {
        val f = ready()
        f.tapStart()
        f.found(PACKAGES, ENV)
        assertEquals(0, f.starts)
        assertEquals("Portal", f.held?.label)
        assertEquals(2, f.held?.items?.size)

        f.store.fix(f.held!!.items[1])
        assertEquals("env:.env", f.store.state.value.fixing)
        assertEquals("env:.env", f.socket.sentOf("startFix").single().string("id"))
        f.receive(
            """{"t":"startFix","project":"portal","profile":"","id":"env:.env","ok":true,""" +
                """"open":".env","items":[$PACKAGES]}"""
        )
        assertEquals(MadeFile("portal", ".env"), f.store.state.value.opened)
        assertNull(f.store.state.value.fixing)
        assertEquals(listOf("packages:"), f.held?.items?.map { it.id })

        f.found()
        assertTrue(f.held!!.ready)
        assertEquals("ready offers Start, it doesn't start by itself", 0, f.starts)
        f.store.start()
        f.advance(0)
        assertEquals(1, f.starts)
        assertNull(f.held)
    }

    @Test
    fun `a fix that fails or never answers says so`() = runTest {
        val f = ready()
        f.tapStart()
        f.found(PACKAGES)
        f.store.fix(f.held!!.items[0])
        f.receive(
            """{"t":"startFix","project":"portal","profile":"","id":"packages:","ok":false,""" +
                """"error":"Open lpm on the Mac.","items":[$PACKAGES]}"""
        )
        assertEquals("Open lpm on the Mac.", f.store.state.value.error)
        f.store.fix(f.held!!.items[0])
        f.advance(15_001)
        assertEquals("The Mac didn't answer.", f.store.state.value.error)
        assertNull(f.store.state.value.fixing)
    }

    @Test
    fun `start anyway is remembered, and only something new holds it again`() = runTest {
        val f = ready()
        f.tapStart()
        f.found(PACKAGES)
        f.store.start()
        assertEquals(1, f.starts)

        f.tapStart()
        f.found(PACKAGES)
        assertEquals("the same thing doesn't nag", 2, f.starts)
        assertNull(f.held)

        f.tapStart()
        f.found(PACKAGES, ENV)
        assertEquals(2, f.starts)
        assertEquals(listOf("env:.env"), f.held?.items?.map { it.id })
    }

    @Test
    fun `cancel starts nothing`() = runTest {
        val f = ready()
        f.tapStart()
        f.found(ENV)
        f.store.dismiss()
        f.advance(20_000)
        assertNull(f.held)
        assertEquals(0, f.starts)
    }

    private companion object {
        const val PACKAGES =
            """{"id":"packages:","title":"Packages aren't installed","action":"Install"}"""
        const val API =
            """{"name":"portal","label":"Portal","running":true,"allServices":[{"name":"api"}]}"""
        const val PORT = """{"id":"port:4000","title":"Port 4000 is taken"}"""
        const val ENV =
            """{"id":"env:.env","title":"There's no .env file","action":"Create .env"}"""
    }
}
