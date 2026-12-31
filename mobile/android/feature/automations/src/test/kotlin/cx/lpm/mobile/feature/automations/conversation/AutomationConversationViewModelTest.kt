package cx.lpm.mobile.feature.automations.conversation

import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.automations.automationKey
import cx.lpm.mobile.core.navigation.AutomationRunKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.automations.demoSession
import cx.lpm.mobile.feature.automations.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AutomationConversationViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val project = "storefront"
    private val jobId = "nightly-tests"

    /** The demo's runs of Nightly tests, oldest first. */
    private fun runs(
        t: TestSession,
        project: String = this.project,
        jobId: String = this.jobId
    ): List<Long> {
        val store = t.store<AutomationsStore>()
        store.loadHistory(project, jobId)
        t.settle()
        return store.state.value.history.getValue(automationKey(project, jobId)).map { it.at }
    }

    private fun TestScope.conversation(
        t: TestSession,
        rootAt: Long,
        project: String = this@AutomationConversationViewModelTest.project,
        jobId: String = this@AutomationConversationViewModelTest.jobId
    ): AutomationConversationViewModel {
        val vm = AutomationConversationViewModel(
            AutomationRunKey(project, jobId, rootAt),
            t.sessions,
            t.clock
        )
        keepCollecting(vm.uiState)
        vm.load()
        t.settle()
        return vm
    }

    @Test
    fun `opening the newest run reads it`() = runTest {
        val t = demoSession()
        val latest = runs(t).max()
        val vm = conversation(t, latest)
        val state = vm.uiState.value
        assertEquals("Nightly tests", state.job?.displayName)
        assertEquals(0, state.job?.unread)
        val message = state.messages.single()
        assertEquals("Done", message.label)
        assertEquals("1 min 12 sec", message.duration)
        assertFalse(message.quiet)
        assertTrue(message.output.contains("25 passed"))
        assertFalse(state.showsComposer)
        assertFalse(state.sending)
    }

    @Test
    fun `opening an older run leaves the newer one unread`() = runTest {
        val t = demoSession()
        val oldest = runs(t).min()
        val vm = conversation(t, oldest)
        assertEquals(1, vm.uiState.value.job?.unread)
        assertEquals("Problem during the run", vm.uiState.value.messages.single().label)
        assertNull("something ran since", vm.uiState.value.fixPrompt)
    }

    @Test
    fun `a reply shows as sent until the answer threads under the run`() = runTest {
        val t = demoSession()
        val latest = runs(t).max()
        val vm = conversation(t, latest)
        vm.send("Why did it pass?")
        t.scheduler.runCurrent()
        assertEquals("Why did it pass?", vm.uiState.value.pendingMessage)
        assertTrue(vm.uiState.value.sending)

        t.settle(3_000)
        assertTrue(vm.uiState.value.running)
        t.settle(15_000)
        val state = vm.uiState.value
        assertNull(state.pendingMessage)
        assertFalse(state.sending)
        assertEquals(2, state.messages.size)
        assertEquals("Why did it pass?", state.messages.last().question)
    }

    @Test
    fun `a stopped run goes again on a page of its own, or on in a terminal`() = runTest {
        val t = demoSession()
        val store = t.store<AutomationsStore>()
        fun job() = store.state.value.jobs.single { it.id == "weekly-deps" }
        store.setEnabled(job(), true)
        t.settle()
        store.run(job())
        t.settle(500)
        store.stop(job())
        t.settle()
        val vm = conversation(t, runs(t, "blog", "weekly-deps").max(), "blog", "weekly-deps")
        val message = vm.uiState.value.messages.last()
        assertEquals("Stopped", message.label)
        assertEquals("Run by hand", message.startedBy)
        val offered = vm.uiState.value.runActions!!
        assertTrue(offered.runAgain)
        assertNull(offered.blocked)

        vm.runAgain()
        t.settle(500)
        assertTrue(vm.uiState.value.startedAgain)
        assertNull(vm.uiState.value.runActions)
        vm.openedStarted()
        t.settle(20_000)
        assertFalse(vm.uiState.value.startedAgain)

        val done = conversation(t, runs(t, "blog", "weekly-deps").max(), "blog", "weekly-deps")
        val actions = done.uiState.value.runActions!!
        assertFalse(actions.runAgain)
        assertTrue(actions.terminal)
        assertNull(actions.continuedIn)
        done.continueInTerminal()
        t.settle()
        assertEquals("blog", done.uiState.value.runActions?.continuedIn)
    }

    @Test
    fun `a failed check goes back to the agent until something follows it`() = runTest {
        val t = demoSession()
        val oldest = runs(t, "blog", "release-notes").min()
        val vm = conversation(t, oldest, "blog", "release-notes")
        val check = vm.uiState.value.messages.single().check!!
        assertEquals("npm run check-links", check.command)
        assertEquals("exit 1", check.exit)
        assertEquals("Claude", check.agent)
        assertTrue(check.said.endsWith("1 broken link"))

        vm.send(check.prompt!!)
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.messages.single().check?.prompt)
        t.settle(18_000)
        val state = vm.uiState.value
        assertEquals(2, state.messages.size)
        assertEquals(check.prompt, state.messages.last().question)
        assertNull(state.messages.first().check?.prompt)
    }

    @Test
    fun `a reply the Mac refuses clears the pending bubble and says why`() = runTest {
        val t = demoSession()
        val latest = runs(t).max()
        val vm = conversation(t, latest)
        t.store<AutomationsStore>().run(vm.uiState.value.job!!)
        t.settle(500)
        vm.send("Too soon")
        t.settle()
        assertNull(vm.uiState.value.pendingMessage)
        assertEquals("The automation is already running.", vm.uiState.value.followupError)
        vm.dismissFollowupError()
        assertNull(vm.uiState.value.followupError)
    }
}
