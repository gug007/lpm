package cx.lpm.mobile.core.data.talk

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.push.WaitingHeadsUp
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlace
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Changes said to a plan, answers, plans of several and what the phone has open. */
@OptIn(ExperimentalCoroutinesApi::class)
class TalkStoreChangeTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: TalkStore = h.session.store()
        val state: TalkState get() = store.state.value

        fun settle() = h.scheduler.runCurrent()

        fun lastId(type: String): String = socket.sentOf(type).last().string("reqId")!!

        fun ask(sentence: String) {
            store.setText(sentence)
            store.makePlan()
            settle()
        }

        fun reply(body: String) {
            socket.receive("""{"t":"talkPlan","reqId":"${lastId("talkPlan")}",$body}""")
            settle()
        }

        fun plan(where: String = "here", agent: String = "claude") = reply(
            """"ok":true,"plan":{"kind":"agent","project":"glimpse","where":"$where",""" +
                """"agent":"$agent","prompt":"Fix the tests","label":""},"candidates":[]"""
        )
    }

    private fun TestScope.ready(change: Boolean = true): Fixture {
        val h = SessionHarness(this)
        val features = listOfNotNull(
            LpmClient.TALK_FEATURE,
            LpmClient.TALK_CHANGE_FEATURE.takeIf { change }
        )
        return Fixture(h, h.connectReady(features)).also { it.store.begin() }
    }

    @Test
    fun `a change is said to the plan shown, which comes back changed`() = runTest {
        val f = ready()
        assertTrue(f.state.changeable)
        f.ask(" fix the tests in glimpse ")
        f.plan()

        f.store.startChange()
        assertEquals(TalkPhase.Ask, f.state.phase)
        assertTrue(f.state.changing)
        assertEquals("", f.state.text)
        assertEquals("fix the tests in glimpse", f.state.sentence)
        f.ask("use codex in a worktree")
        val sent = f.socket.sentOf("talkPlan").last()
        assertEquals("use codex in a worktree", sent.string("text"))
        assertEquals("claude", sent.obj("current")?.string("agent"))
        assertEquals("here", sent.obj("current")?.string("where"))

        f.plan(where = "worktree", agent = "codex")
        assertEquals(TalkPhase.Plan, f.state.phase)
        assertFalse(f.state.changing)
        assertEquals("fix the tests in glimpse", f.state.sentence)
        assertEquals(listOf("use codex in a worktree"), f.state.changes)
        assertEquals("Changed where it runs and the agent", f.state.changed)
        assertEquals(TalkPlace.Worktree, f.state.plan?.place)

        f.store.startChange()
        f.ask("never mind")
        f.plan(where = "worktree", agent = "codex")
        assertEquals(listOf("use codex in a worktree", "never mind"), f.state.changes)
        assertEquals("Nothing changed", f.state.changed)

        f.store.askAgain()
        f.ask("something new")
        f.plan()
        assertEquals(emptyList<String>(), f.state.changes)
        assertEquals("", f.state.changed)
    }

    @Test
    fun `a change that fails or is cancelled leaves the plan as it was`() = runTest {
        val f = ready()
        f.ask("fix the tests in glimpse")
        f.plan()
        val shown = f.state.plan

        f.store.startChange()
        f.store.cancel()
        assertEquals(TalkPhase.Plan, f.state.phase)
        assertEquals(shown, f.state.plan)
        assertTrue(f.state.open)

        f.store.startChange()
        f.ask("make it faster")
        f.reply(""""ok":false,"error":"I didn't catch what to change.","unsupported":false""")
        assertEquals(TalkPhase.Failed(false, "I didn't catch what to change."), f.state.phase)
        f.store.editSentence()
        assertEquals(TalkPhase.Ask, f.state.phase)
        assertEquals("make it faster", f.state.text)
        assertTrue(f.state.changing)

        f.store.makePlan()
        f.settle()
        val late = f.lastId("talkPlan")
        f.store.cancel()
        assertEquals(TalkPhase.Plan, f.state.phase)
        assertEquals(shown, f.state.plan)
        assertEquals("fix the tests in glimpse", f.state.text)
        f.socket.receive(
            """{"t":"talkPlan","reqId":"$late","ok":true,""" +
                """"plan":{"kind":"agent","project":"x","where":"copy"}}"""
        )
        f.settle()
        assertEquals(shown, f.state.plan)

        f.store.cancel()
        assertFalse(f.state.open)
    }

    @Test
    fun `only a Mac that changes plans is asked to`() = runTest {
        val f = ready(change = false)
        f.ask("fix the tests in glimpse")
        f.plan()
        f.store.startChange()
        assertEquals(TalkPhase.Plan, f.state.phase)
        assertFalse(f.state.changing)
    }

    @Test
    fun `a question is answered, and the field comes back empty`() = runTest {
        val f = ready()
        f.store.insertDictated("what's running?")
        f.settle()
        assertTrue(f.state.spoken)
        f.reply(
            """"ok":true,"answer":{"title":"1 running.","lines":["glimpse: web."],""" +
                """"say":"1 running. glimpse: web."}"""
        )
        assertEquals(TalkPhase.Answer, f.state.phase)
        assertEquals(
            TalkAnswer("1 running.", listOf("glimpse: web."), "1 running. glimpse: web."),
            f.state.answer
        )
        assertEquals("what's running?", f.state.sentence)

        f.store.askAgain()
        assertEquals(TalkPhase.Ask, f.state.phase)
        assertEquals("", f.state.text)
        assertNull(f.state.answer)
        assertTrue(f.state.open)

        f.ask("is it done")
        assertFalse(f.state.spoken)
    }

    @Test
    fun `a plan of several is edited part by part, and a dropped part can leave one`() = runTest {
        val f = ready()
        f.ask("restart glimpse then fix the tests")
        f.reply(
            """"ok":true,"candidates":[],"plan":{"kind":"parts","where":"here","parts":[""" +
                """{"kind":"steps","where":"here","steps":""" +
                """[{"do":"restart","project":"glimpse","services":[]}]},""" +
                """{"kind":"agent","project":"","where":"here","agent":"claude",""" +
                """"prompt":" Fix the tests ",""" +
                """"label":"","candidates":["glimpse","api"]}]}"""
        )
        val plan = f.state.plan!!
        assertEquals(TalkKind.Parts, plan.kind)
        assertFalse(plan.canRun)

        f.store.setProject("api", part = 1)
        f.store.addStep(part = 0)
        f.store.moveStep(0, 1, part = 0)
        assertEquals("api", f.state.plan?.parts?.get(1)?.project)
        val verbs = f.state.plan?.parts?.get(0)?.steps?.map { it.verb.wire }
        assertEquals(listOf("start", "restart"), verbs)

        f.store.approve()
        f.settle()
        val sent = f.socket.sentOf("talkRun").single().obj("plan")!!
        assertEquals("parts", sent.string("kind"))
        val parts = sent.objects("parts")!!
        assertEquals("Fix the tests", parts[1].string("prompt"))
        assertEquals(listOf("glimpse", "api"), parts[1].strings("candidates"))
    }

    @Test
    fun `dropping all but one part makes it the plan, with its projects to pick from`() = runTest {
        val f = ready()
        f.ask("restart glimpse then fix the tests")
        f.reply(
            """"ok":true,"candidates":[],"plan":{"kind":"parts","where":"here","parts":[""" +
                """{"kind":"steps","where":"here","steps":""" +
                """[{"do":"restart","project":"glimpse","services":[]}]},""" +
                """{"kind":"agent","project":"","where":"here","agent":"claude","prompt":"Fix",""" +
                """"label":"","candidates":["glimpse","api"]}]}"""
        )
        f.store.dropPart(0)
        assertEquals(TalkKind.Agent, f.state.plan?.kind)
        assertEquals(emptyList<String>(), f.state.plan?.candidates)
        assertEquals(listOf("glimpse", "api"), f.state.candidates)
    }

    @Test
    fun `every sentence says what the phone has open`() = runTest {
        val f = ready()
        f.ask("fix it")
        assertEquals("", f.socket.sentOf("talkPlan").last().obj("focus")?.string("project"))

        f.store.showProject("glimpse")
        f.store.askAgain()
        f.ask("fix it here")
        val project = f.socket.sentOf("talkPlan").last().obj("focus")!!
        assertEquals("glimpse", project.string("project"))
        assertEquals("", project.string("tab"))

        f.socket.receive(
            """{"t":"terminals","project":"glimpse","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"glimpse","cli":"claude",""" +
                """"tabKey":"k1"},""" +
                """{"id":"t2","label":"zsh","project":"glimpse","cli":""}]}"""
        )
        f.settle()
        f.h.session.store<WaitingHeadsUp>().showTerminal("t1")
        f.store.askAgain()
        f.ask("tell this agent to commit")
        val tab = f.socket.sentOf("talkPlan").last().obj("focus")!!
        assertEquals("glimpse", tab.string("project"))
        assertEquals("k1", tab.string("tab"))

        f.h.session.store<WaitingHeadsUp>().showTerminal("t2")
        f.store.askAgain()
        f.ask("run it")
        assertEquals("", f.socket.sentOf("talkPlan").last().obj("focus")?.string("tab"))

        f.h.session.store<WaitingHeadsUp>().hideTerminal("t2")
        f.store.hideProject("glimpse")
        f.store.askAgain()
        f.ask("fix it")
        assertEquals("", f.socket.sentOf("talkPlan").last().obj("focus")?.string("project"))
    }
}
