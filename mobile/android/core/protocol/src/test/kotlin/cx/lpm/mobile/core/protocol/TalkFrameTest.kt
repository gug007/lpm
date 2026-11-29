package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlace
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkRepeat
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkTab
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.model.TalkWhen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** `talkPlan` and `talkRun` (PROTOCOL.md, Talk). */
class TalkFrameTest {
    private val plan = TalkPlan(
        project = "glimpse",
        place = TalkPlace.Copy,
        agent = "claude",
        prompt = "fix the latest GitHub issue assigned to me",
        label = "latest-issue"
    )

    @Test
    fun theSentenceGoesAsText() {
        assertFrame(
            """{ "t": "talkPlan", "reqId": "r1", "text": "fix the latest issue in glimpse",
                 "can": ["send", "steps", "when"] }""",
            Wire.talkPlan("r1", "fix the latest issue in glimpse")
        )
    }

    @Test
    fun theWholePlanGoesBack() {
        assertFrame(
            """{ "t": "talkRun", "reqId": "r2", "plan": { "kind": "agent", "project": "glimpse",
                 "where": "copy", "agent": "claude",
                 "prompt": "fix the latest GitHub issue assigned to me", "label": "latest-issue",
                 "tab": "", "when": "now", "at": 0, "repeat": "", "steps": [] } }""",
            Wire.talkRun("r2", plan)
        )
        val steps = TalkPlan(
            project = "",
            place = TalkPlace.Here,
            agent = "",
            prompt = "",
            label = "",
            kind = TalkKind.Steps,
            steps = listOf(TalkStep(TalkVerb.Restart, "saas-app", listOf("web")))
        )
        assertFrame(
            """{ "t": "talkRun", "reqId": "r3", "plan": { "kind": "steps", "project": "",
                 "where": "here", "agent": "", "prompt": "", "label": "", "tab": "",
                 "when": "now", "at": 0, "repeat": "", "steps": [{ "do": "restart",
                 "project": "saas-app", "services": ["web"], "action": "", "label": "" }] } }""",
            Wire.talkRun("r3", steps)
        )
    }

    @Test
    fun aPlanComesWithTheProjectsItCouldMean() {
        val f = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true,
                 "plan": { "project": "", "where": "worktree", "agent": "codex",
                   "prompt": "tidy the README", "label": "readme" },
                 "candidates": ["glimpse", "glimpse-api"] }"""
        )
        assertEquals("r1", f.reqId)
        assertEquals(TalkPlan("", TalkPlace.Worktree, "codex", "tidy the README", "readme"), f.plan)
        assertEquals(listOf("glimpse", "glimpse-api"), f.candidates)
        assertFalse(f.unsupported)
    }

    @Test
    fun aMessageComesWithTheOpenTabsAndATime() {
        val f = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true,
                 "plan": { "kind": "send", "project": "saas-app", "where": "here",
                   "agent": "claude", "prompt": "add tests too", "label": "", "tab": "k1",
                   "when": "at", "at": 1796000000000, "repeat": "", "steps": [] },
                 "candidates": [],
                 "tabs": [{ "key": "k1", "project": "saas-app", "label": "Fix checkout",
                   "agent": "claude" }, { "key": "" }] }"""
        )
        val plan = f.plan!!
        assertEquals(TalkKind.Send, plan.kind)
        assertEquals("k1", plan.tab)
        assertEquals(TalkWhen.At, plan.whenRun)
        assertEquals(1796000000000, plan.at)
        assertTrue(plan.later)
        assertEquals(listOf(TalkTab("k1", "saas-app", "Fix checkout", "claude")), f.tabs)

        val daily = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true,
                 "plan": { "kind": "agent", "project": "saas-app", "where": "copy",
                   "agent": "codex", "prompt": "bump deps", "label": "deps",
                   "when": "at", "at": 1796000000000, "repeat": "weekdays" } }"""
        ).plan!!
        assertEquals(TalkRepeat.Weekdays, daily.repeat)
        assertEquals("4 steps", daily.stepCount)
    }

    @Test
    fun stepsNameTheirServicesAndActions() {
        val plan = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true,
                 "plan": { "kind": "steps", "where": "here", "steps": [
                   { "do": "start", "project": "saas-app", "services": [] },
                   { "do": "action", "project": "saas-app", "action": "deploy",
                     "label": "Deploy preview" },
                   { "do": "explode", "project": "saas-app" }] } }"""
        ).plan!!
        assertEquals(
            listOf(
                TalkStep(TalkVerb.Start, "saas-app"),
                TalkStep(TalkVerb.Action, "saas-app", action = "deploy", label = "Deploy preview")
            ),
            plan.steps
        )
        assertTrue(plan.canRun)
        assertEquals("2 steps", plan.stepCount)
    }

    @Test
    fun aRequestAPlanCannotCarryOutSaysSo() {
        val f = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": false, "unsupported": true,
                 "error": "A plan can only duplicate a project." }"""
        )
        assertNull(f.plan)
        assertTrue(f.unsupported)
        assertEquals("A plan can only duplicate a project.", f.error)
    }

    @Test
    fun aFailureIsOneToOfferAgain() {
        val f = decode<TalkPlanReply>("""{ "t": "talkPlan", "reqId": "r1", "ok": false }""")
        assertNull(f.plan)
        assertFalse(f.unsupported)
        assertEquals("The Mac couldn't do it.", f.error)
        assertEquals(emptyList<String>(), f.candidates)

        val unreadable = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true, "unsupported": true,
                 "plan": { "project": "glimpse", "where": "elsewhere" } }"""
        )
        assertNull(unreadable.plan)
        assertFalse(unreadable.unsupported)
    }

    @Test
    fun aRunStartsOrIsRefused() {
        assertEquals(
            TalkRunReply("r2", null),
            decode<TalkRunReply>("""{ "t": "talkRun", "reqId": "r2", "ok": true }""")
        )
        assertEquals(
            TalkRunReply("r2", "That project isn't available."),
            decode<TalkRunReply>(
                """{ "t": "talkRun", "reqId": "r2", "ok": false,
                     "error": "That project isn't available." }"""
            )
        )
        assertEquals(
            TalkRunReply("", "The Mac couldn't do it."),
            decode<TalkRunReply>("""{ "t": "talkRun" }""")
        )
    }
}
