package cx.lpm.mobile.feature.commands.data

import cx.lpm.mobile.core.data.commands.CommandOutcome
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.feature.commands.commands
import cx.lpm.mobile.feature.commands.demoSession
import cx.lpm.mobile.feature.commands.liveSession
import cx.lpm.mobile.feature.commands.other.sourcesUi
import cx.lpm.mobile.feature.commands.settle
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SkillUpdatesStoreTest {
    @Test
    fun `opening the lists asks where the global skills came from`() = runTest {
        val t = demoSession()
        t.commands.open("storefront")
        t.settle()
        val state = t.commands.state.value
        assertTrue(state.sourcesUi(CommandScope.Global).updateAvailable("find-docs"))
        assertFalse(state.sourcesUi(CommandScope.Project).updateAvailable("find-docs"))
        assertEquals("~/code/agent-skills", state.updates?.source("playwright-cli")?.label)
        assertNull(state.updates?.source("testflight-upload"))
        val others = state.lists.getValue("storefront").global.others.associateBy { it.name }
        assertTrue(others.getValue("playwright-cli").linked)
        assertFalse(others.getValue("find-docs").shared)
    }

    @Test
    fun `sharing lands the list with the skill shared`() = runTest {
        val t = demoSession()
        t.commands.open("storefront")
        t.settle()
        val share = async { t.commands.share("storefront", "find-docs", shared = true) }
        t.settle()
        assertEquals(CommandOutcome.Done(Unit), share.await())
        val global = t.commands.state.value.lists.getValue("storefront").global
        assertTrue(global.others.first { it.name == "find-docs" }.shared)
    }

    @Test
    fun `an update marks its skills until the Mac answers`() = runTest {
        val t = demoSession()
        t.commands.open("storefront")
        t.settle()
        val update = async { t.commands.update("storefront", listOf("find-docs")) }
        t.settle(500)
        assertEquals(setOf("find-docs"), t.commands.state.value.updating)
        t.settle(2_000)
        assertEquals(CommandOutcome.Done(Unit), update.await())
        assertTrue(t.commands.state.value.updating.isEmpty())
        assertFalse(
            t.commands.state.value.sourcesUi(CommandScope.Global).updateAvailable("find-docs")
        )
    }

    @Test
    fun `what an update changes is read without updating`() = runTest {
        val t = demoSession()
        t.commands.open("storefront")
        t.settle()
        assertTrue(t.commands.skillChangesAvailable)
        val read = async { t.commands.changes("storefront", "find-docs") }
        t.settle()
        val changes = (read.await() as CommandOutcome.Done).value
        val added = "\n+Find the official docs for the version this project uses."
        assertTrue(added in changes.diff.orEmpty())
        assertEquals(listOf("references/sites.md"), changes.others)
        assertTrue(
            t.commands.state.value.sourcesUi(CommandScope.Global).updateAvailable("find-docs")
        )
        val unknown = async { t.commands.changes("storefront", "testflight-upload") }
        t.settle()
        assertEquals(
            CommandOutcome.Failed("/testflight-upload has no source lpm can compare it with."),
            unknown.await()
        )
    }

    @Test
    fun `a Mac without the feature is never asked`() = runTest {
        val t = liveSession()
        val socket = t.connectReady(features = listOf("lpmCommands"))
        t.commands.open("api")
        t.settle()
        assertTrue(socket.sentOf("lpmSkillUpdates").isEmpty())
    }

    @Test
    fun `an update that fails says the first failure`() = runTest {
        val t = liveSession()
        val socket = t.connectReady(features = listOf("lpmCommands", "lpmSkillUpdates"))
        val update = async { t.commands.update("api", listOf("lint", "docs")) }
        t.settle()
        val sent = socket.sentOf("lpmSkillUpdate").single()
        socket.receive(
            """{"t":"lpmSkillUpdate","ok":true,"reqId":"${sent.string("reqId")}",""" +
                """"updated":["docs"],"failed":[{"name":"lint","error":"git pull stopped."}],""" +
                """"updates":{"sources":[],"checkedAt":null}}"""
        )
        t.settle()
        assertEquals(CommandOutcome.Failed("git pull stopped."), update.await())
        assertTrue(t.commands.state.value.updating.isEmpty())
    }
}
