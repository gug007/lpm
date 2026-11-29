package cx.lpm.mobile.core.data.runafter

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RunAfterStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: RunAfterStore = h.session.store()
        val state: RunAfterState get() = store.state.value

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.ready(offered: Boolean = true): Fixture {
        val h = SessionHarness(this)
        val features = if (offered) listOf(LpmClient.RUN_AFTER_FEATURE) else emptyList()
        return Fixture(h, h.connectReady(features))
    }

    private val lint = Action.parse(
        Json.parseToJsonElement(
            """{"name":"lint","label":"Lint","cmd":"npm run lint"}"""
        ) as JsonObject
    )

    private val ci =
        RunAfterOption("ciPassed", "main", "CI passes on main", "after CI", "4 running")

    private fun waitFrame(target: String) =
        """{"project":"web","action":"lint","actionLabel":"Lint","on":"ciPassed",""" +
            """"target":"$target","label":"CI passes on $target","chip":"after CI",""" +
            """"now":"","inputValues":{}}"""

    @Test
    fun `a Mac that holds waits is asked for them once it's ready`() = runTest {
        val f = ready()
        assertTrue(f.state.available)
        assertEquals(1, f.socket.sentOf("runAfterList").size)
        assertTrue(f.state.canWait(lint))

        val none = ready(offered = false)
        assertFalse(none.state.available)
        assertFalse(none.state.canWait(lint))
        assertTrue(none.socket.sentOf("runAfterList").isEmpty())
    }

    @Test
    fun `every runAfter frame replaces the list, and a drop clears it`() = runTest {
        val f = ready()
        f.receive("""{"t":"runAfter","waits":[${waitFrame("main")}]}""")
        assertEquals("main", f.state.wait("web", "lint")?.target)
        f.receive("""{"t":"runAfter","waits":[]}""")
        assertNull(f.state.wait("web", "lint"))

        f.receive("""{"t":"runAfter","waits":[${waitFrame("next")}]}""")
        f.socket.fail()
        f.h.scheduler.runCurrent()
        assertTrue(f.state.waits.isEmpty())
    }

    @Test
    fun `an action option is worded with its button's name`() = runTest {
        val f = ready()
        f.receive(
            """{"t":"projects","projects":[{"name":"web","actions":[""" +
                """{"name":"group","children":[""" +
                """{"name":"release","emoji":"🚀","label":"Release · v2","cmd":"x"}]}]}]}"""
        )
        f.store.loadOptions("web", "lint")
        assertEquals("lint", f.socket.sentOf("runAfterOptions").single().string("action"))
        assertNull(f.state.options[RunAfterWait.key("web", "lint")])
        f.receive(
            """{"t":"runAfterOptions","project":"web","action":"lint","ok":true,"options":[""" +
                """{"on":"actionFinished","target":"run-1","action":"release",""" +
                """"label":"release finishes",""" +
                """"chip":"after release","now":"running"}]}"""
        )
        val option = f.state.options[RunAfterWait.key("web", "lint")]!!.single()
        assertEquals("🚀 Release finishes", option.label)
        assertEquals("after 🚀 Release", option.chip)
    }

    @Test
    fun `arming sends the wait and a refusal is kept for the button`() = runTest {
        val f = ready()
        f.store.arm("web", lint, ci, mapOf("fix" to "yes"))
        val sent = f.socket.sentOf("runAfterArm").single()
        assertEquals("main", sent.string("target"))
        assertEquals("Lint", sent.string("actionLabel"))
        assertEquals("yes", sent.obj("inputValues")?.string("fix"))

        f.receive(
            """{"t":"runAfterArm","project":"web","ok":false,"error":"Nothing to wait for."}"""
        )
        assertEquals("Nothing to wait for.", f.state.errors[RunAfterWait.key("web", "lint")])
        assertEquals(Haptic.Error, f.state.feedback?.haptic)
        f.store.clearError("web", "lint")
        assertTrue(f.state.errors.isEmpty())

        f.store.arm("web", lint, ci, emptyMap())
        f.receive("""{"t":"runAfterArm","project":"web","ok":true}""")
        assertEquals(Haptic.Success, f.state.feedback?.haptic)
    }

    @Test
    fun `don't run ends the wait here at once`() = runTest {
        val f = ready()
        f.receive("""{"t":"runAfter","waits":[${waitFrame("main")}]}""")
        f.store.cancel("web", "lint")
        assertNull(f.state.wait("web", "lint"))
        assertEquals("lint", f.socket.sentOf("runAfterCancel").single().string("action"))
    }
}
