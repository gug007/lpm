package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoAlertsTest {
    @Test
    fun theDemoHasStartedOnceItsQuestionsAndProjectsAreThere() = runTest {
        val h = SessionHarness(this)
        val demo = DemoAlerts(h.session)
        val heard = mutableListOf<Boolean>()
        backgroundScope.launch {
            demo.switched.collect { on ->
                heard += on
                assertEquals(on, demo.current().isNotEmpty())
                if (on) {
                    assertTrue(h.session.store<ProjectsStore>().state.value.projects.isNotEmpty())
                }
            }
        }
        testScheduler.runCurrent()
        assertEquals(emptyList<Boolean>(), heard)

        h.session.enterDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        assertEquals(listOf(true), heard)

        h.session.exitDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        assertEquals(listOf(true, false), heard)
    }
}
