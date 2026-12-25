package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.PrBranchPull
import cx.lpm.mobile.core.model.PrChecks
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.model.PrReviewer
import cx.lpm.mobile.core.model.PrStack
import cx.lpm.mobile.core.model.PrVerdict
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** `prReviewRequests`, `prReview`, `prFiles`, `prSubmitReview` and the rest (PROTOCOL.md). */
class PrReviewFrameTest {
    @Test
    fun readsThePullRequestsWaitingOnYou() {
        val reply = decode<PrWaitingReply>(
            """{ "t": "prReviewRequests", "project": "storefront", "ok": true, "prs": [
                 { "number": 418, "title": "Retry webhooks with backoff",
                   "author": "dana", "additions": 120, "deletions": 34, "changedFiles": 6,
                   "isDraft": false, "checks": "pass",
                   "stack": { "place": 1, "of": 2, "base": "main" } },
                 { "number": 0, "title": "no number" },
                 { "number": 423, "title": "List failed webhooks",
                   "stack": { "place": 2, "of": 2, "on": 418, "base": "retries" } },
                 { "number": 421, "title": "Cache product images", "checks": "weird" }
               ] }"""
        )
        val prs = reply.prs!!
        assertEquals(listOf(418, 423, 421), prs.map { it.number })
        assertEquals(
            listOf(PrStack(1, 2, null, "main"), PrStack(2, 2, 418, "retries"), null),
            prs.map { it.stack }
        )
        assertEquals("dana", prs[0].author)
        assertEquals(PrChecks.PASS, prs[0].checks)
        assertEquals(PrChecks.NONE, prs[2].checks)
        assertNull(reply.error)

        val failed = decode<PrWaitingReply>(
            """{ "t": "prReviewRequests", "project": "storefront", "ok": false,
                 "error": "Reviewing from your phone works with GitHub pull requests." }"""
        )
        assertNull(failed.prs)
        assertEquals("Reviewing from your phone works with GitHub pull requests.", failed.error)
    }

    @Test
    fun readsAPullRequestWithItsReviewersAndDiscussion() {
        val reply = decode<PrDetailsReply>(
            """{ "t": "prReview", "project": "storefront", "number": 418, "ok": true,
                 "pr": { "number": 418, "title": "Retry webhooks", "author": "dana",
                         "state": "OPEN", "headSha": "9f2c41d", "base": "main",
                         "head": "dana/webhook-retries", "checks": "pending", "mine": false,
                         "reviewers": [ { "login": "you", "state": "waiting" },
                                        { "login": "samlee", "state": "approved" },
                                        { "login": "" } ] },
                 "discussion": { "number": 418, "url": "u", "notes": [
                   { "kind": "review", "author": "samlee", "body": "Looks good.",
                     "state": "APPROVED" } ] } }"""
        )
        val pr = reply.pr!!
        assertEquals("9f2c41d", pr.headSha)
        assertTrue(pr.isOpen)
        assertFalse(pr.mine)
        assertEquals(
            listOf(
                PrReviewer("you", PrReviewer.State.WAITING),
                PrReviewer("samlee", PrReviewer.State.APPROVED)
            ),
            pr.reviewers
        )
        assertEquals(418, reply.discussion?.number)

        val missing = decode<PrDetailsReply>(
            """{ "t": "prReview", "project": "storefront", "number": 9, "ok": false }"""
        )
        assertNull(missing.pr)
        assertEquals(PR_REPLY_FALLBACK, missing.error)
    }

    @Test
    fun readsTheFilesAndWhatsLeftOut() {
        val reply = decode<PrFilesReply>(
            """{ "t": "prFiles", "project": "storefront", "number": 418, "ok": true,
                 "more": true, "commit": "9f2c41d", "files": [
                   { "path": "lib/webhooks/retry.ts", "status": "added", "additions": 48,
                     "deletions": 0, "diff": "@@ -0,0 +1,2 @@\n+a\n+b" },
                   { "path": "assets/logo.png", "binary": true },
                   { "path": "new.ts", "previousPath": "old.ts", "status": "renamed" }
                 ] }"""
        )
        assertTrue(reply.more)
        assertEquals("9f2c41d", reply.commit)
        val retry = reply.files[0]
        assertEquals("retry.ts", retry.name)
        assertEquals("lib/webhooks", retry.directory)
        assertTrue(reply.files[1].binary)
        assertEquals("modified", reply.files[1].status)
        assertEquals("old.ts", reply.files[2].previousPath)
        assertEquals("", reply.files[2].directory)
    }

    @Test
    fun readsHowASubmitReviewersAndUpdateWent() {
        val sent = decode<PrSubmitReply>(
            """{ "t": "prSubmitReview", "project": "storefront", "number": 418, "ok": true,
                 "verdict": "changes" }"""
        )
        assertEquals(PrVerdict.CHANGES, sent.verdict)
        assertNull(sent.error)

        val choices = decode<PrReviewersReply>(
            """{ "t": "prReviewers", "project": "storefront", "number": 42, "ok": true,
                 "reviewers": { "requested": ["samlee", "acme/core"],
                                "reviewed": [ { "login": "priya", "state": "commented" } ],
                                "candidates": ["acme/core", "dana", "priya", "samlee"] } }"""
        ).choices!!
        assertEquals(listOf("samlee", "acme/core"), choices.requested)
        assertEquals(PrReviewer.State.COMMENTED, choices.reviewed.single().state)

        val saved = decode<PrSetReviewersReply>(
            """{ "t": "prSetReviewers", "project": "storefront", "number": 42, "ok": true }"""
        )
        assertNull(saved.error)

        val updated = decode<PrUpdateBranchReply>(
            """{ "t": "prUpdateBranch", "project": "storefront", "number": 42, "ok": true,
                 "upToDate": true, "pulled": null }"""
        )
        assertTrue(updated.upToDate)
        assertNull(updated.pulled)
        val pulled = decode<PrUpdateBranchReply>(
            """{ "t": "prUpdateBranch", "project": "storefront", "number": 42, "ok": true,
                 "upToDate": false, "pulled": "changes" }"""
        )
        assertEquals(PrBranchPull.CHANGES, pulled.pulled)
        val refused = decode<PrUpdateBranchReply>(
            """{ "t": "prUpdateBranch", "project": "storefront", "number": 42, "ok": false,
                 "error": "Merge conflict" }"""
        )
        assertEquals("Merge conflict", refused.error)
    }

    @Test
    fun aReviewCarriesItsNotesOnTheirSides() {
        val frame = Json.parseToJsonElement(
            Wire.prSubmitReview(
                project = "storefront",
                number = 418,
                verdict = PrVerdict.CHANGES.wire,
                body = "Retry 408 as well.",
                commit = "9f2c41d",
                notes = listOf(
                    PrLineNote("lib/webhooks/retry.ts", 1, PrLineNote.Side.RIGHT, "Raise to 6?"),
                    PrLineNote("lib/webhooks/deliver.ts", 14, PrLineNote.Side.LEFT, "Why?")
                )
            )
        ) as JsonObject
        assertEquals(JsonPrimitive("prSubmitReview"), frame["t"])
        assertEquals(JsonPrimitive("changes"), frame["verdict"])
        assertEquals(JsonPrimitive("9f2c41d"), frame["commit"])
        val notes = frame["notes"] as JsonArray
        assertEquals(2, notes.size)
        assertEquals(JsonPrimitive("LEFT"), (notes[1] as JsonObject)["side"])
        assertEquals(JsonPrimitive(14), (notes[1] as JsonObject)["line"])
    }
}
