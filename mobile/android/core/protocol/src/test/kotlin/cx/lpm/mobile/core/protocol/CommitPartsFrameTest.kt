package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.CommitChange
import cx.lpm.mobile.core.model.CommitPick
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A commit of only some of a file's changes, over the wire. */
class CommitPartsFrameTest {
    private val pick = CommitPick("b.ts", "1:2", setOf(2, 0), List(3) { CommitChange(it, it) })
    private val parts = """[{ "path": "b.ts", "stamp": "1:2", "parts": [0, 2] }]"""

    @Test
    fun picksTravelWithTheCommitItsMessageAndItsLookForSecrets() {
        assertFrame(
            """{ "t": "gitCommit", "project": "p", "message": "m", "files": ["a.ts"], "parts": $parts }""",
            Wire.gitCommit("p", "m", listOf("a.ts"), listOf(pick))
        )
        assertFrame(
            """{ "t": "gitGenMessage", "project": "p", "files": ["a.ts"], "parts": $parts }""",
            Wire.gitGenMessage("p", listOf("a.ts"), listOf(pick))
        )
        assertFrame(
            """{ "t": "gitScanSecrets", "project": "p", "files": ["a.ts"], "parts": $parts }""",
            Wire.gitScanSecrets("p", listOf("a.ts"), listOf(pick))
        )
    }

    @Test
    fun withoutPicksTheFramesAreAsBefore() {
        assertFrame(
            """{ "t": "gitCommit", "project": "p", "message": "m", "files": ["a.ts"] }""",
            Wire.gitCommit("p", "m", listOf("a.ts"))
        )
        assertFrame(
            """{ "t": "gitScanSecrets", "project": "p", "files": ["a.ts"] }""",
            Wire.gitScanSecrets("p", listOf("a.ts"))
        )
    }

    @Test
    fun aFileComesBackAsItsChanges() {
        assertFrame(
            """{ "t": "gitFileParts", "project": "p", "path": "a.ts", "reqId": "r" }""",
            Wire.gitFileParts("p", "a.ts", "r")
        )
        val read = Inbound.parse(
            """{ "t": "gitFileParts", "project": "p", "path": "a.ts", "reqId": "r", "ok": true,
                "file": { "stamp": "1:2", "diff": "@@ -1,1 +1,1 @@\n-a\n+b", "parts": 1,
                "modeChanged": true } }"""
        ) as FilePartsReply
        assertEquals("r", read.reqId)
        assertEquals("1:2", read.file?.stamp)
        assertEquals(listOf(listOf("b")), read.file?.changes?.map { it.added })
        assertEquals(true, read.file?.modeChanged)
        assertNull(read.error)
    }

    @Test
    fun aFileThatOnlyGoesInWholeAndOneThatCouldNotBeRead() {
        val whole = """{ "t": "gitFileParts", "reqId": "r", "ok": true, "file": null }"""
        assertEquals(FilePartsReply("r", null, null), Inbound.parse(whole))
        val failed = """{ "t": "gitFileParts", "reqId": "r", "ok": false, "error": "gone" }"""
        assertEquals(FilePartsReply("r", null, "gone"), Inbound.parse(failed))
        val silent = """{ "t": "gitFileParts", "reqId": "r", "ok": false }"""
        assertEquals(
            FilePartsReply("r", null, "Couldn't read the file's changes."),
            Inbound.parse(silent)
        )
    }
}
