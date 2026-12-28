package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.CopyMerge
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CopyWorkFrameTest {
    @Test
    fun `reads what a setup printed, and that there is more`() {
        assertEquals(
            CopyWorkReply.Output("web-2", "npm ci"),
            decode<CopyWorkReply.Output>(
                """{ "t": "copySetupOutput", "project": "web-2", "ok": true, "output": "npm ci" }"""
            )
        )
        assertNull(
            decode<CopyWorkReply.Output>(
                """{ "t": "copySetupOutput", "project": "web-2", "ok": true, "output": null }"""
            ).text
        )
        assertEquals(
            CopyWorkReply.More("web-2"),
            decode<CopyWorkReply.More>("""{ "t": "copySetupMore", "project": "web-2" }""")
        )
        assertEquals(
            "Gone.",
            decode<CopyWorkReply.Stopped>(
                """{ "t": "stopCopySetup", "project": "web-2", "ok": false, "error": "Gone." }"""
            ).error
        )
    }

    @Test
    fun `reads what a merge would bring and how it ended`() {
        assertEquals(
            CopyMerge(into = "main", commits = 2, uncommitted = 1, open = false),
            decode<CopyWorkReply.Merge>(
                """{ "t": "copyMerge", "project": "web-2", "ok": true, "merge": {
                     "into": "main", "commits": 2, "uncommitted": 1, "open": false } }"""
            ).merge
        )
        assertEquals(
            CopyWorkReply.Merged("web-2", error = null, conflicts = false),
            decode<CopyWorkReply.Merged>(
                """{ "t": "copyMergeInto", "project": "web-2", "ok": true }"""
            )
        )
        assertEquals(
            CopyWorkReply.Merged("web-2", error = "CONFLICT", conflicts = true),
            decode<CopyWorkReply.Merged>(
                """{ "t": "copyMergeInto", "project": "web-2", "ok": false, "error": "CONFLICT",
                     "conflicts": true }"""
            )
        )
    }
}
