package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoTellWhenTest {
    private val terminal = "demo-storefront-1"

    /** `npm test` typed in storefront's shell, and the run it's told by. */
    private fun TestScope.testing(): Pair<DemoHarness, String> {
        val demo = DemoHarness(this)
        val run = demo.request("in", "id" to terminal, "d" to "npm test\r").single("terminalRun")
        assertEquals("npm test", run.sub("run").string("name"))
        return demo to checkNotNull(run.sub("run").string("run"))
    }

    private fun DemoHarness.tell(run: String): List<Pushed> = exchange(
        0.2,
        "tellWhen",
        "project" to "storefront",
        "terminal" to terminal,
        "run" to run
    )

    private fun DemoHarness.news(): List<Dict> =
        pushed.filter { it.t == "tellWhenDone" }.map { it.frame }

    @Test
    fun theCommandAskedAboutIsToldOnce() = runTest {
        val (demo, run) = testing()
        val armed = demo.tell(run)
        assertEquals(listOf("tellWhen", "tellWhens"), armed.map { it.t })
        val wait = armed.single("tellWhens").dictList("waits").single()
        assertEquals(terminal, wait.string("terminal"))

        demo.advance(20.0)
        val news = demo.news().single()
        assertEquals("storefront", news.string("title"))
        assertEquals("npm test succeeded after 20s.", news.string("body"))
        assertEquals(terminal, news.string("terminal"))
        assertEquals(true, news.bool("tab"))
        assertFalse(demo.server.demoRunsCommand(terminal))

        val over = demo.tell(run).single("tellWhen")
        assertEquals(true, over.bool("over"))
        assertEquals("npm test succeeded after 20s.", over.string("body"))
        assertEquals(1, demo.news().size)
    }

    @Test
    fun ctrlCStopsItAndNothingElseIsTyped() = runTest {
        val (demo, run) = testing()
        demo.tell(run)
        demo.advance(4.8)
        assertTrue(demo.request("in", "id" to terminal, "d" to "ls\r").isEmpty())
        demo.send("in", "id" to terminal, "d" to "\u0003")
        assertEquals("npm test was stopped after 5s.", demo.news().single().string("body"))
        val typed = demo.request("in", "id" to terminal, "d" to "pwd\r")
        assertTrue(typed.any { "/Users/demo/dev/storefront" in it.frame.string("d").orEmpty() })
    }

    @Test
    fun turnedOffOrClosedItSaysNothing() = runTest {
        val (demo, run) = testing()
        demo.tell(run)
        val off = demo.exchange(0.2, "tellWhenCancel", "terminal" to terminal)
        assertTrue(off.single("tellWhens").dictList("waits").isEmpty())
        demo.advance(20.0)
        assertTrue(demo.news().isEmpty())

        val (again, next) = testing()
        again.tell(next)
        again.server.demoCloseTerminal("storefront", terminal)
        again.advance(30.0)
        assertTrue(again.news().isEmpty())
        assertTrue(again.server.world.tellWhenWaits.isEmpty())
    }

    private fun DemoHarness.deploy(): List<Pushed> {
        send(
            "runActionBackground",
            "project" to "api-gateway",
            "action" to "release",
            "inputValues" to emptyMap<String, String>(),
            "runId" to "r"
        )
        return exchange(
            0.2,
            "tellWhen",
            "project" to "api-gateway",
            "runId" to "r",
            "label" to "Release"
        )
    }

    @Test
    fun aBackgroundActionIsToldTooUnlessItsStoppedHere() = runTest {
        val demo = DemoHarness(this)
        assertEquals(true, demo.deploy().single("tellWhen").bool("ok"))
        demo.advance(30.0)
        val news = demo.news().single()
        assertTrue(news.string("body").orEmpty().startsWith("Release succeeded after "))
        assertEquals("r", news.string("runId"))
        assertNull(news.string("terminal"))

        val stopped = DemoHarness(this)
        stopped.deploy()
        stopped.send("cancelActionBackground", "runId" to "r")
        stopped.advance(30.0)
        assertTrue(stopped.news().isEmpty())
    }

    @Test
    fun whatTheMacNoLongerHasIsRefused() = runTest {
        val demo = DemoHarness(this)
        val command = demo.tell("demo-9").single("tellWhen")
        assertEquals(false, command.bool("ok"))
        assertEquals("That command is already over.", command.string("error"))
        val action = demo.exchange(0.2, "tellWhen", "runId" to "gone").single("tellWhen")
        assertEquals("That action is already over.", action.string("error"))
    }
}
