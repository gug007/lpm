package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.RunAfterWait
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * `runAfterList`, `runAfterOptions`, `runAfterArm`, `runAfterCancel` and `runAfter`
 * (PROTOCOL.md, Run after).
 */
class RunAfterFrameTest {
    @Test
    fun theRequestsCarryTheirKeys() {
        assertFrame("""{ "t": "runAfterList" }""", Wire.runAfterList())
        assertFrame(
            """{ "t": "runAfterOptions", "project": "lpm", "action": "release" }""",
            Wire.runAfterOptions("lpm", "release")
        )
        assertFrame(
            """{ "t": "runAfterCancel", "project": "lpm", "action": "release" }""",
            Wire.runAfterCancel("lpm", "release")
        )
    }

    @Test
    fun armingSendsTheOptionAndTheAnswersButNotTheTime() {
        val wait = RunAfterWait(
            project = "lpm",
            action = "release",
            actionLabel = "🚀 Release",
            on = "ciPassed",
            target = "main",
            label = "CI passes on main",
            chip = "after CI",
            now = "4 running",
            inputValues = mapOf("bump" to "patch"),
            armedAt = 99
        )
        assertFrame(
            """{ "t": "runAfterArm", "project": "lpm", "action": "release",
                 "actionLabel": "🚀 Release", "on": "ciPassed", "target": "main",
                 "label": "CI passes on main", "chip": "after CI", "now": "4 running",
                 "inputValues": { "bump": "patch" } }""",
            Wire.runAfterArm(wait)
        )
    }

    @Test
    fun theListDropsWaitsItCantRead() {
        val f = decode<RunAfterList>(
            """{ "t": "runAfter", "waits": [
                 { "project": "lpm", "action": "release", "actionLabel": "🚀 Release",
                   "on": "agentFinished", "target": "pty-3", "label": "Claude finishes in Fix tests",
                   "chip": "after Claude", "now": "working", "inputValues": { "bump": "minor" },
                   "armedAt": 1760000000000, "state": null },
                 { "project": "lpm", "on": "ciPassed", "target": "main" } ] }"""
        )
        val wait = f.waits.single()
        assertEquals("lpm\u0000release", wait.key)
        assertEquals(mapOf("bump" to "minor"), wait.inputValues)
        assertEquals(1_760_000_000_000L, wait.armedAt)
    }

    @Test
    fun optionsNeedATargetAndFailuresSayWhy() {
        val f = decode<RunAfterOptionsReply>(
            """{ "t": "runAfterOptions", "project": "lpm", "action": "deploy", "ok": true,
                 "options": [
                 { "on": "ciPassed", "target": "main", "label": "CI passes on main",
                   "chip": "after CI", "now": "passed", "disabled": true },
                 { "on": "actionFinished", "target": "run-1", "action": "release",
                   "label": "release finishes", "chip": "after release", "now": "running" },
                 { "on": "agentFinished", "target": "" } ] }"""
        )
        assertEquals(listOf("ciPassed:main", "actionFinished:run-1"), f.options.map { it.id })
        assertEquals(true, f.options[0].disabled)
        assertEquals("release", f.options[1].action)
        assertNull(f.error)
        val failed = decode<RunAfterOptionsReply>("""{ "t": "runAfterOptions", "ok": false }""")
        assertEquals("The Mac couldn't say what it can wait for.", failed.error)
    }

    @Test
    fun armingRepliesSayWhetherItWentThrough() {
        assertNull(
            decode<RunAfterArmReply>(
                """{ "t": "runAfterArm", "project": "lpm", "ok": true }"""
            ).error
        )
        val refused = decode<RunAfterArmReply>(
            """{ "t": "runAfterArm", "project": "lpm", "ok": false,
                 "error": "Nothing to wait for." }"""
        )
        assertEquals("Nothing to wait for.", refused.error)
        assertFalse(
            decode<RunAfterArmReply>(
                """{ "t": "runAfterArm", "ok": false }"""
            ).error.isNullOrEmpty()
        )
    }
}
