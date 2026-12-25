package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.testing.InMemoryDataStore
import cx.lpm.mobile.core.data.testing.SchedulerClock
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.RemoteMachine
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AwayComputersTest {
    private val store = InMemoryDataStore()
    private val source = "studio"

    private suspend fun TestScope.away() = AwayComputers(
        AppPreferences(store, backgroundScope).also { it.load() },
        SchedulerClock(testScheduler)
    ).also { it.load() }

    private fun machine(state: String, projects: List<String>? = null, slug: String = "mini") =
        RemoteMachine.parse(
            Json.parseToJsonElement(
                buildString {
                    append("""{"slug":"$slug","name":"Mac mini","state":"$state"""")
                    projects?.let { names ->
                        val list = names.joinToString(",") {
                            """{"name":"$it","label":"${it.uppercase()}","running":true}"""
                        }
                        append(""","projects":[$list]""")
                    }
                    append("}")
                }
            ).jsonObject
        )

    private val on = machine("ready", listOf("home-lab", "web"))
    private val off = machine("offline")

    @Test
    fun `projects are kept by name while their computer is away`() = runTest {
        val away = away()
        away.listed(listOf(on), before = emptyList(), source = source)
        away.listed(listOf(off), before = listOf(on), source = source)
        testScheduler.runCurrent()

        val kept = away().state.value.seen["studio/mini"]!!
        assertEquals(listOf("HOME-LAB", "WEB"), kept.projects.map { it.label })
        assertFalse(kept.projects.first().project.running)
    }

    @Test
    fun `a computer that left the list is forgotten`() = runTest {
        val away = away()
        away.listed(listOf(on), before = emptyList(), source = source)
        away.saw(emptyList(), "another/mini")
        away.listed(emptyList(), before = listOf(on), source = source)
        assertEquals(setOf("another/mini"), away.state.value.seen.keys)
    }

    @Test
    fun `last seen is when it went away`() = runTest {
        val away = away()
        val projects = on.projects!!
        val start = SchedulerClock(testScheduler).millis()
        away.saw(projects, "a")
        testScheduler.advanceTimeBy(60_000)
        away.saw(projects, "a")
        assertEquals(start, away.state.value.seen["a"]?.at)
        testScheduler.advanceTimeBy(30_000)
        away.left("a")
        assertEquals(start + 90_000, away.state.value.seen["a"]?.at)
    }

    @Test
    fun `the demo Mac's machine is never written down`() = runTest {
        val away = away()
        away.listed(listOf(on), before = emptyList(), source = DemoServer.SERVER_ID)
        testScheduler.runCurrent()
        assertTrue(away.state.value.seen.isNotEmpty())
        assertTrue(away().state.value.seen.isEmpty())
    }

    @Test
    fun `a pressed step shows until the Mac says how it went`() = runTest {
        val away = away()
        away.start(MachineTrouble.Waking, "mini")
        assertTrue(away.isTrying(MachineTrouble.Waking, "mini"))
        away.listed(listOf(off), before = emptyList(), source = source)
        assertNull(away.state.value.trying["mini"])
    }

    @Test
    fun `this phone's own connection fails in the same words`() {
        assertEquals(
            MachineTrouble.Step.Wake,
            ownTrouble(LpmClient.OFFLINE_HINT, wakes = true).step
        )
        assertEquals(
            MachineTrouble("Not responding", step = MachineTrouble.Step.Reconnect),
            ownTrouble(LpmClient.OFFLINE_HINT, wakes = false)
        )
        assertEquals(
            MachineTrouble("lpm isn't answering", step = MachineTrouble.Step.Reconnect),
            ownTrouble(LpmClient.REFUSED_ERROR, wakes = true)
        )
        assertEquals(
            MachineTrouble("No longer authorized", step = MachineTrouble.Step.PairAgain),
            ownTrouble(LpmClient.REVOKED_ERROR, wakes = true)
        )
    }
}
