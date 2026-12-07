package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.ReviewThread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** `gitReviewThreads`, `gitReviewReply` and `gitReviewResolve` (PROTOCOL.md). */
class ReviewThreadsFrameTest {
    @Test
    fun readsTheOpenThreadsAndSkipsEmptyOnes() {
        val reply = decode<ReviewThreadsReply>(
            """{ "t": "gitReviewThreads", "project": "storefront", "number": 42, "ok": true,
                 "threads": [
                   { "id": "PRRT_1", "path": "src/export/csv.ts", "line": 14, "outdated": false,
                     "url": "https://github.com/o/r/pull/42#discussion_r1",
                     "comments": [
                       { "author": "maria", "body": "Names with commas break the row.",
                         "createdAt": "2026-10-01T09:00:00Z" },
                       { "author": "ghost", "body": "Quoting now?",
                         "createdAt": "2026-10-01T10:00:00Z" }
                     ] },
                   { "id": "PRRT_2", "path": "src/routes/export.ts", "line": null, "outdated": true,
                     "url": "u", "comments": [
                       { "author": "maria", "body": "Stream this instead.", "createdAt": "x" }
                     ] },
                   { "id": "PRRT_3", "path": "a.ts", "line": 1, "comments": [] }
                 ],
                 "prompt": "2 review comments are still open" }"""
        )
        assertEquals("storefront", reply.project)
        val open = reply.open!!
        assertEquals(42, open.number)
        assertEquals("2 review comments are still open", open.prompt)
        assertEquals(listOf("PRRT_1", "PRRT_2"), open.threads.map { it.id })
        val first = open.threads[0]
        assertEquals("src/export/csv.ts:14", first.place)
        assertEquals(
            ReviewThread.Comment("ghost", "Quoting now?", "2026-10-01T10:00:00Z"),
            first.comments[1]
        )
        assertEquals("src/routes/export.ts", open.threads[1].place)
        assertTrue(open.threads[1].outdated)

        val failed = decode<ReviewThreadsReply>(
            """{ "t": "gitReviewThreads", "project": "storefront", "number": 42, "ok": false,
                 "error": "GitHub didn't find this pull request." }"""
        )
        assertNull(failed.open)
    }

    @Test
    fun readsHowAReplyOrResolveWent() {
        val replied = decode<ReviewThreadChange>(
            """{ "t": "gitReviewReply", "project": "storefront", "number": 42, "thread": "PRRT_1",
                 "ok": true }"""
        )
        assertEquals(ReviewThreadChange("storefront", 42, "PRRT_1", false, null), replied)
        val refused = decode<ReviewThreadChange>(
            """{ "t": "gitReviewResolve", "project": "storefront", "number": 42, "thread": "PRRT_1",
                 "ok": false }"""
        )
        assertTrue(refused.resolved)
        assertEquals("Couldn't resolve it on GitHub.", refused.error)
        val empty = decode<ReviewThreadChange>(
            """{ "t": "gitReviewReply", "ok": false, "error": "Write a reply first." }"""
        )
        assertEquals("Write a reply first.", empty.error)
    }

    @Test
    fun writesEachRequest() {
        assertFrame(
            """{ "t": "gitReviewThreads", "project": "storefront", "number": 42 }""",
            Wire.gitReviewThreads("storefront", 42)
        )
        assertFrame(
            """{ "t": "gitReviewReply", "project": "storefront", "number": 42, "thread": "PRRT_1",
                 "body": "Fixed." }""",
            Wire.gitReviewReply("storefront", 42, "PRRT_1", "Fixed.")
        )
        assertFrame(
            """{ "t": "gitReviewResolve", "project": "storefront", "number": 42,
                 "thread": "PRRT_1" }""",
            Wire.gitReviewResolve("storefront", 42, "PRRT_1")
        )
    }
}
