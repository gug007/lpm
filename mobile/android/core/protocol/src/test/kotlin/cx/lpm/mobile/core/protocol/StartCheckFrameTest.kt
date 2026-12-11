package cx.lpm.mobile.core.protocol

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StartCheckFrameTest {
    @Test
    fun `asks and fixes by project, profile and item`() {
        assertFrame(
            """{ "t": "startCheck", "project": "portal", "profile": "web" }""",
            Wire.startCheck("portal", "web")
        )
        assertFrame(
            """{ "t": "startFix", "project": "portal", "profile": "", "id": "env:.env" }""",
            Wire.startFix("portal", "", "env:.env")
        )
    }

    @Test
    fun `reads what the Mac found`() {
        val reply = decode<StartCheckReply>(
            """{ "t": "startCheck", "project": "portal", "profile": "", "items": [
                 { "id": "packages:web", "kind": "packages", "title": "Packages aren't installed in web",
                   "detail": "web needs them to run.", "action": "Install",
                   "command": "pnpm install", "started": true },
                 { "id": "tool:uv", "kind": "tool", "title": "uv isn't installed", "detail": "",
                   "action": null, "command": null, "started": false },
                 { "title": "No id" } ] }"""
        )
        val items = reply.items!!
        assertEquals(listOf("packages:web", "tool:uv"), items.map { it.id })
        assertEquals("Install", items[0].action)
        assertEquals("pnpm install", items[0].command)
        assertEquals(true, items[0].started)
        assertNull(items[1].action)
    }

    @Test
    fun `no list is no telling`() {
        assertNull(
            decode<StartCheckReply>(
                """{ "t": "startCheck", "project": "portal", "profile": "", "items": null }"""
            ).items
        )
    }

    @Test
    fun `a fix says what it made or why it couldn't`() {
        val made = decode<StartFixReply>(
            """{ "t": "startFix", "project": "portal", "profile": "", "id": "env:.env", "ok": true,
                 "open": ".env", "items": [] }"""
        )
        assertEquals(".env", made.open)
        assertNull(made.error)
        assertEquals(emptyList<Any>(), made.items)
        val failed = decode<StartFixReply>(
            """{ "t": "startFix", "project": "portal", "ok": false, "error": "Open lpm on the Mac." }"""
        )
        assertEquals("Open lpm on the Mac.", failed.error)
        assertNull(failed.open)
    }
}
