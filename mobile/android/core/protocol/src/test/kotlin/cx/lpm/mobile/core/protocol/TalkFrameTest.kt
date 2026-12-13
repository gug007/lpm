package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.model.TalkFocus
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
                 "can": ["send", "steps", "when", "parts", "answer", "model"] }""",
            Wire.talkPlan("r1", "fix the latest issue in glimpse")
        )
        assertFrame(
            """{ "t": "talkPlan", "reqId": "r1", "text": "restart the api",
                 "can": ["send", "steps", "when", "answer"] }""",
            Wire.talkPlan("r1", "restart the api", can = WireTalk.WATCH_TALK_CAN)
        )
    }

    @Test
    fun theSentenceSaysWhatThePhoneHasOpen() {
        assertFrame(
            """{ "t": "talkPlan", "reqId": "r1", "text": "fix the tests here",
                 "can": ["send", "steps", "when", "parts", "answer", "model"],
                 "focus": { "project": "glimpse", "tab": "k1" } }""",
            Wire.talkPlan("r1", "fix the tests here", focus = TalkFocus("glimpse", "k1"))
        )
        assertFrame(
            """{ "t": "talkPlan", "reqId": "r1", "text": "what's running?",
                 "can": ["send", "steps", "when", "parts", "answer", "model"],
                 "focus": { "project": "", "tab": "" } }""",
            Wire.talkPlan("r1", "what's running?", focus = TalkFocus())
        )
    }

    @Test
    fun aChangeCarriesThePlanShown() {
        assertFrame(
            """{ "t": "talkPlan", "reqId": "r4", "text": "use codex",
                 "can": ["send", "steps", "when", "parts", "answer", "model"],
                 "focus": { "project": "", "tab": "" },
                 "current": { "kind": "agent", "project": "glimpse", "where": "copy",
                   "agent": "claude", "prompt": "fix the latest GitHub issue assigned to me",
                   "label": "latest-issue", "tab": "", "when": "now", "at": 0, "repeat": "",
                   "steps": [], "model": "opus", "effort": "high" } }""",
            Wire.talkPlan(
                "r4",
                "use codex",
                focus = TalkFocus(),
                current = plan.copy(model = "opus", effort = "high")
            )
        )
    }

    @Test
    fun aPlanOfSeveralGoesBackWhole() {
        val parts = TalkPlan(
            project = "",
            place = TalkPlace.Here,
            agent = "",
            prompt = "",
            label = "",
            kind = TalkKind.Parts,
            parts = listOf(
                TalkPlan(
                    project = "",
                    place = TalkPlace.Here,
                    agent = "",
                    prompt = "",
                    label = "",
                    kind = TalkKind.Steps,
                    steps = listOf(TalkStep(TalkVerb.Restart, "storefront"))
                ),
                TalkPlan(
                    "",
                    TalkPlace.Here,
                    "codex",
                    "fix the tests",
                    "",
                    candidates = listOf("blog", "api")
                )
            )
        )
        assertFrame(
            """{ "t": "talkRun", "reqId": "r5", "plan": { "kind": "parts", "project": "",
                 "where": "here", "agent": "", "prompt": "", "label": "", "tab": "",
                 "when": "now", "at": 0, "repeat": "", "steps": [], "parts": [
                   { "kind": "steps", "project": "", "where": "here", "agent": "", "prompt": "",
                     "label": "", "tab": "", "when": "now", "at": 0, "repeat": "",
                     "steps": [{ "do": "restart", "project": "storefront", "services": [],
                       "action": "", "label": "" }] },
                   { "kind": "agent", "project": "", "where": "here", "agent": "codex",
                     "prompt": "fix the tests", "label": "", "tab": "", "when": "now", "at": 0,
                     "repeat": "", "steps": [], "candidates": ["blog", "api"] }] } }""",
            Wire.talkRun("r5", parts)
        )
    }

    @Test
    fun aPlanOfSeveralComesWithEachPartsProjects() {
        val plan = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true, "candidates": [], "tabs": [],
                 "plan": { "kind": "parts", "project": "", "where": "here", "agent": "",
                   "prompt": "", "label": "", "tab": "", "when": "now", "at": 0, "repeat": "",
                   "steps": [], "todo": "", "parts": [
                     { "kind": "steps", "where": "here", "steps": [
                       { "do": "restart", "project": "storefront", "services": [] }] },
                     { "kind": "agent", "project": "", "where": "worktree", "agent": "claude",
                       "prompt": "fix the tests", "label": "talk", "model": "opus",
                       "effort": "high", "candidates": ["blog", "api-gateway"] }] } }"""
        ).plan!!
        assertEquals(TalkKind.Parts, plan.kind)
        assertEquals(listOf(TalkKind.Steps, TalkKind.Agent), plan.parts.map { it.kind })
        val agent = plan.parts[1]
        assertEquals(listOf("blog", "api-gateway"), agent.candidates)
        assertEquals("opus", agent.model)
        assertEquals("high", agent.effort)
        assertFalse(plan.canRun)
        assertEquals("4 steps", plan.stepCount)
        assertTrue(plan.copy(parts = listOf(plan.parts[0], agent.copy(project = "blog"))).canRun)
    }

    @Test
    fun aQuestionIsAnswered() {
        val f = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true, "answer": { "title": "2 running.",
                 "lines": ["storefront: web, api.", "blog: web."],
                 "say": "2 running. storefront: web, api. blog: web." } }"""
        )
        assertNull(f.plan)
        assertEquals(
            TalkAnswer(
                "2 running.",
                listOf("storefront: web, api.", "blog: web."),
                "2 running. storefront: web, api. blog: web."
            ),
            f.answer
        )
        val bare = decode<TalkPlanReply>(
            """{ "t": "talkPlan", "reqId": "r1", "ok": true, "answer": { "title": "Nothing is running." } }"""
        )
        assertEquals(
            TalkAnswer("Nothing is running.", emptyList(), "Nothing is running."),
            bare.answer
        )
        assertNull(
            decode<TalkPlanReply>(
                """{ "t": "talkPlan", "reqId": "r1", "ok": false, "answer": { "title": "x" } }"""
            ).answer
        )
    }

    @Test
    fun aTalkTakeAsksForTheNamesItHolds() {
        assertFrame(
            """{ "t": "dictateStart", "id": "d1", "hint": "talk" }""",
            Wire.dictateStart("d1", "talk")
        )
        assertFrame("""{ "t": "dictateStart", "id": "d1" }""", Wire.dictateStart("d1"))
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
