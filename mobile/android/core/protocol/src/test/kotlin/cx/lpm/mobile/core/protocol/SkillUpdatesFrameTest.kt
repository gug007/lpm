package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.SkillChanges
import cx.lpm.mobile.core.model.SkillSource
import cx.lpm.mobile.core.model.SkillUpdateFailure
import cx.lpm.mobile.core.model.SkillUpdates
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SkillUpdatesFrameTest {
    @Test
    fun framesCarryTheirFields() {
        assertFrame(
            """{ "t": "lpmSkillShare", "project": "api", "name": "find-docs", "shared": true, "reqId": "h1" }""",
            Wire.lpmSkillShare("api", "h1", "find-docs", shared = true)
        )
        assertFrame(
            """{ "t": "lpmSkillUpdates", "project": "api", "force": false, "reqId": "u1" }""",
            Wire.lpmSkillUpdates("api", "u1")
        )
        assertFrame(
            """{ "t": "lpmSkillChanges", "project": "api", "name": "find-docs", "reqId": "w1" }""",
            Wire.lpmSkillChanges("api", "w1", "find-docs")
        )
        assertFrame(
            """{ "t": "lpmSkillUpdate", "project": "api", "names": ["find-docs", "lint"], "reqId": "p1" }""",
            Wire.lpmSkillUpdate("api", "p1", listOf("find-docs", "lint"))
        )
    }

    @Test
    fun updatesDecodeEachSource() {
        val reply = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillUpdates", "project": "api", "ok": true, "reqId": "u1", "updates": {
                 "sources": [
                   { "name": "find-docs", "kind": "skills", "label": "acme/agent-skills", "updateAvailable": true },
                   { "name": "lint", "kind": "git", "label": "~/code/skills", "updateAvailable": false,
                     "problem": "The clone's remote couldn't be reached." }],
                 "checkedAt": 1792089000123 } }"""
        )
        assertEquals(
            SkillUpdates(
                listOf(
                    SkillSource("find-docs", "skills", "acme/agent-skills", updateAvailable = true),
                    SkillSource(
                        "lint",
                        "git",
                        "~/code/skills",
                        problem = "The clone's remote couldn't be reached."
                    )
                ),
                checkedAt = 1792089000123
            ),
            reply.updates
        )
        val updates = reply.updates!!
        assertTrue(updates.updateAvailable("find-docs"))
        assertFalse(updates.updateAvailable("nope"))
    }

    @Test
    fun changesDecodeAsTheMacSendsThem() {
        val read = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillChanges", "project": "api", "ok": true, "reqId": "w1", "changes": {
                 "diff": "@@ -1 +1 @@", "others": ["a.md", "b.md"],
                 "url": "https://github.com/acme/skills", "problem": null } }"""
        )
        assertEquals(
            SkillChanges(
                "@@ -1 +1 @@",
                listOf("a.md", "b.md"),
                "https://github.com/acme/skills"
            ),
            read.changes
        )
        val unread = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillChanges", "ok": true, "reqId": "w2", "changes": {
                 "diff": null, "others": ["a.md"], "url": null, "problem": "Couldn't reach it." } }"""
        )
        assertNull(unread.changes?.diff)
        assertEquals("Couldn't reach it.", unread.changes?.problem)
        val refused = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillChanges", "ok": false, "reqId": "w3" }"""
        )
        assertNull(refused.changes)
        assertEquals("Couldn't reach your skills on the Mac.", refused.error)
    }

    @Test
    fun anUpdateSaysWhatFailedAndABeforeCheckHasNoTime() {
        val reply = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillUpdate", "project": "api", "ok": true, "reqId": "p1",
                 "updated": ["find-docs"], "failed": [{ "name": "lint", "error": "git pull stopped." }],
                 "updates": { "sources": [], "checkedAt": null } }"""
        )
        assertEquals(listOf("find-docs"), reply.updated)
        assertEquals(listOf(SkillUpdateFailure("lint", "git pull stopped.")), reply.failed)
        assertNull(reply.updates?.checkedAt)
        val refused = decode<LpmCommandsInbound.Reply>(
            """{ "t": "lpmSkillShare", "ok": false, "reqId": "h2" }"""
        )
        assertEquals("Couldn't reach your skills on the Mac.", refused.error)
    }
}
