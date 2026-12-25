package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.PrBranchPull
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.model.PrReviewDraft
import cx.lpm.mobile.core.model.PrVerdict
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PrReviewStoreTest {
    private val key = PrKey("storefront", 418)

    private val waiting =
        """{"t":"prReviewRequests","project":"storefront","ok":true,"prs":[""" +
            """{"number":418,"title":"Retry webhooks with backoff","author":"dana"},""" +
            """{"number":421,"title":"Cache product images at the edge","author":"samlee"}]}"""

    private val details =
        """{"t":"prReview","project":"storefront","number":418,"ok":true,"pr":{""" +
            """"number":418,"title":"Retry webhooks with backoff","author":"dana",""" +
            """"state":"OPEN","headSha":"9f2c41d","mine":false}}"""

    private fun TestScope.connected(features: List<String> = listOf(LpmClient.PR_REVIEW_FEATURE)) =
        SessionHarness(this).let { h ->
            val socket = h.connectReady(features)
            h.session.store<PrReviewStore>() to socket
        }

    @Test
    fun `a review goes with its notes on the pull request's commit, then leaves the list`() =
        runTest {
            val (store, socket) = connected()
            store.loadWaiting("storefront")
            socket.receive(waiting)
            store.load(key)
            socket.receive(details)
            testScheduler.runCurrent()
            assertEquals(2, store.state.value.waiting["storefront"]?.size)

            val note = PrLineNote("lib/webhooks/retry.ts", 1, PrLineNote.Side.RIGHT, "Raise to 6?")
            store.setNote(key, note)
            store.setNote(key, note.copy(body = "Raise this to 6?"))
            assertEquals(listOf("Raise this to 6?"), store.state.value.notes[key]?.map { it.body })
            store.setDraft(key, PrReviewDraft(PrVerdict.CHANGES, "Retry 408 as well."))

            store.submit(key)
            assertTrue(key in store.state.value.submitting)
            val sent = socket.sentOf("prSubmitReview").single()
            assertEquals(JsonPrimitive("changes"), sent["verdict"])
            assertEquals(JsonPrimitive("9f2c41d"), sent["commit"])
            assertEquals(1, (sent["notes"] as JsonArray).size)

            socket.receive(
                """{"t":"prSubmitReview","project":"storefront","number":418,"ok":true,""" +
                    """"verdict":"changes"}"""
            )
            testScheduler.runCurrent()
            val s = store.state.value
            assertFalse(key in s.submitting)
            assertEquals(PrVerdict.CHANGES, s.submitted[key])
            assertNull("the notes went with it", s.notes[key])
            assertEquals(listOf(421), s.waiting["storefront"]?.map { it.number })
            assertEquals(
                "the list is asked again right away",
                2,
                socket.sentOf("prReviewRequests").size
            )

            store.consumeSubmitted(key)
            assertNull(store.state.value.submitted[key])
        }

    @Test
    fun `a refused review keeps the notes and says why`() = runTest {
        val (store, socket) = connected()
        store.load(key)
        socket.receive(details)
        store.setNote(key, PrLineNote("a.ts", 3, PrLineNote.Side.LEFT, "Why?"))
        store.submit(key)
        socket.receive(
            """{"t":"prSubmitReview","project":"storefront","number":418,"ok":false,""" +
                """"error":"Say what needs to change."}"""
        )
        testScheduler.runCurrent()
        val s = store.state.value
        assertEquals("Say what needs to change.", s.submitErrors[key])
        assertEquals(1, s.notes[key]?.size)
        assertNull(s.submitted[key])
    }

    @Test
    fun `your own pull request starts as a comment`() = runTest {
        val (store, socket) = connected()
        store.load(key)
        socket.receive(details.replace("\"mine\":false", "\"mine\":true"))
        testScheduler.runCurrent()
        assertEquals(PrVerdict.COMMENT, store.state.value.drafts[key]?.verdict)
    }

    @Test
    fun `the waiting list is asked at most once a minute`() = runTest {
        val (store, socket) = connected()
        store.loadWaiting("storefront", now = 1_000)
        store.loadWaiting("storefront", now = 30_000)
        assertEquals(1, socket.sentOf("prReviewRequests").size)
        store.loadWaiting("storefront", now = 70_000)
        assertEquals(2, socket.sentOf("prReviewRequests").size)
        store.loadWaiting("storefront", fresh = true, now = 71_000)
        assertEquals(3, socket.sentOf("prReviewRequests").size)
    }

    @Test
    fun `an opened pull request is asked at most once a minute, and again after a failure`() =
        runTest {
            val (store, socket) = connected()
            store.load(key, now = 1_000)
            store.load(key, now = 30_000)
            assertEquals(1, socket.sentOf("prReview").size)
            store.load(key, fresh = true, now = 31_000)
            store.load(key, now = 90_000)
            assertEquals(3, socket.sentOf("prReview").size)

            socket.receive(
                """{"t":"prReview","project":"storefront","number":418,"ok":false,"error":"No"}"""
            )
            testScheduler.runCurrent()
            store.load(key, now = 91_000)
            store.onConnectionReset()
            store.load(key, now = 92_000)
            assertEquals(5, socket.sentOf("prReview").size)
        }

    @Test
    fun `saving reviewers asks and stops asking, then closes the sheet once`() = runTest {
        val (store, socket) = connected()
        val own = PrKey("storefront", 42)
        store.saveReviewers(own, listOf("dana"), listOf("samlee"))
        val sent = socket.sentOf("prSetReviewers").single()
        assertEquals(JsonArray(listOf(JsonPrimitive("dana"))), sent["add"])
        assertEquals(JsonArray(listOf(JsonPrimitive("samlee"))), sent["remove"])
        socket.receive("""{"t":"prSetReviewers","project":"storefront","number":42,"ok":true}""")
        testScheduler.runCurrent()
        assertTrue(own in store.state.value.reviewersSaved)
        store.consumeReviewersSaved(own)
        assertFalse(own in store.state.value.reviewersSaved)
    }

    @Test
    fun `update branch from the CI sheet says what it did`() = runTest {
        val (store, socket) = connected()
        val own = PrKey("storefront", 42)
        store.updateBranch(own)
        assertTrue(own in store.state.value.updating)
        assertEquals(1, socket.sentOf("prUpdateBranch").size)
        socket.receive(
            """{"t":"prUpdateBranch","project":"storefront","number":42,"ok":true,""" +
                """"upToDate":false}"""
        )
        testScheduler.runCurrent()
        assertFalse(own in store.state.value.updating)
        assertEquals(
            "Brought in the latest changes from its base branch. Checks run again.",
            store.state.value.updated["storefront"]
        )
    }

    @Test
    fun `a Mac without prReview isn't asked`() = runTest {
        val (store, socket) = connected(emptyList())
        assertFalse(store.available)
        store.loadWaiting("storefront")
        store.load(key)
        store.submit(key)
        assertTrue(socket.sentOf("prReviewRequests").isEmpty())
        assertTrue(socket.sentOf("prReview").isEmpty())
        assertTrue(socket.sentOf("prSubmitReview").isEmpty())
    }

    @Test
    fun `a dropped link stops the spinners`() = runTest {
        val (store, _) = connected()
        store.submit(key)
        store.onConnectionReset()
        assertTrue(store.state.value.submitting.isEmpty())
        assertEquals(PrReviewStore.UNCONFIRMED, store.state.value.submitErrors[key])
    }

    @Test
    fun `new commits are said until the files are opened`() = runTest {
        val (store, socket) = connected()
        socket.receive(files("aaa", before))
        socket.receive(files("aaa", before))
        testScheduler.runCurrent()
        assertFalse(key in store.state.value.newCommits)
        socket.receive(files("bbb", after))
        testScheduler.runCurrent()
        assertTrue(key in store.state.value.newCommits)
        store.openedFiles(key)
        assertFalse(key in store.state.value.newCommits)
    }

    private val before = "@@ -1,3 +1,4 @@\\n const a = 1\\n+const retries = 5\\n }\\n }"
    private val after =
        "@@ -1,3 +1,6 @@\\n const a = 1\\n+const base = 500\\n+const jitter = 2\\n" +
            "+const retries = 5\\n }\\n }"

    private fun files(commit: String, diff: String) =
        """{"t":"prFiles","project":"storefront","number":418,"ok":true,"commit":"$commit",""" +
            """"files":[{"path":"retry.ts","status":"modified","additions":1,"diff":"$diff"}]}"""

    private fun noted(line: Int, body: String = "Why 5?") =
        PrLineNote("retry.ts", line, PrLineNote.Side.RIGHT, body)

    @Test
    fun `a push in the middle of a review reads the files again and notes follow their code`() =
        runTest {
            val (store, socket) = connected()
            store.load(key)
            socket.receive(details)
            store.loadFiles(key)
            socket.receive(files("9f2c41d", before))
            testScheduler.runCurrent()
            store.setNote(key, noted(2))

            store.load(key, fresh = true)
            socket.receive(details.replace("9f2c41d", "b0b"))
            testScheduler.runCurrent()
            assertEquals("the files are of another commit", 2, socket.sentOf("prFiles").size)
            store.submit(key)
            val early = socket.sentOf("prSubmitReview").single()
            assertEquals(JsonPrimitive("9f2c41d"), early["commit"])
            socket.receive(
                """{"t":"prSubmitReview","project":"storefront","number":418,"ok":false,""" +
                    """"error":"The commits you reviewed were replaced by new ones."}"""
            )
            testScheduler.runCurrent()
            assertEquals("asked again at once", 3, socket.sentOf("prReview").size)

            socket.receive(files("b0b", after))
            testScheduler.runCurrent()
            assertEquals(listOf(4), store.state.value.notes[key]?.map { it.line })
            store.submit(key)
            assertEquals(
                JsonPrimitive("b0b"),
                socket.sentOf("prSubmitReview").last()["commit"]
            )
        }

    @Test
    fun `a note whose code a push took away goes into the summary`() = runTest {
        val (store, socket) = connected()
        socket.receive(files("aaa", before))
        testScheduler.runCurrent()
        store.setDraft(key, PrReviewDraft(PrVerdict.CHANGES, "Nearly there."))
        store.setNote(key, noted(2, " Why 5? "))
        socket.receive(files("bbb", "@@ -1,3 +1,3 @@\\n const a = 1\\n }\\n }"))
        testScheduler.runCurrent()
        assertEquals(emptyList<PrLineNote>(), store.state.value.notes[key])
        assertEquals(
            PrReviewDraft(PrVerdict.CHANGES, "Nearly there.\n\n`retry.ts` line 2: Why 5?"),
            store.state.value.drafts[key]
        )
    }

    @Test
    fun `a note on a line that repeats never moves to another one`() = runTest {
        val (store, socket) = connected()
        socket.receive(files("aaa", "@@ -1,2 +1,4 @@\\n+if (a) {\\n+}\\n+if (b) {\\n+}"))
        testScheduler.runCurrent()
        store.setNote(key, noted(4, "Empty?"))
        socket.receive(
            files("bbb", "@@ -1,2 +1,5 @@\\n+// new\\n+if (a) {\\n+}\\n+if (b) {\\n+}")
        )
        testScheduler.runCurrent()
        assertEquals(listOf(5), store.state.value.notes[key]?.map { it.line })
        socket.receive(files("ccc", "@@ -1,2 +1,4 @@\\n+x()\\n+}\\n+y()\\n+}"))
        testScheduler.runCurrent()
        assertEquals(emptyList<PrLineNote>(), store.state.value.notes[key])
        assertEquals("`retry.ts` line 5: Empty?", store.state.value.drafts[key]?.body)
    }

    @Test
    fun `a note written while the files changed lands on its code`() = runTest {
        val (store, socket) = connected()
        socket.receive(files("aaa", before))
        socket.receive(files("bbb", after))
        testScheduler.runCurrent()
        store.setNote(key, noted(2), commit = "aaa")
        assertEquals(listOf(4), store.state.value.notes[key]?.map { it.line })
        store.setNote(key, noted(2), commit = "older")
        assertEquals(listOf(4), store.state.value.notes[key]?.map { it.line })
        assertEquals("`retry.ts` line 2: Why 5?", store.state.value.drafts[key]?.body)
    }

    @Test
    fun `reviews are offered only where the Mac says the repository has them`() = runTest {
        fun git(fields: String) = GitSnapshot.parse(
            Json.parseToJsonElement("""{"isRepo":true,"ghCli":true$fields}""").jsonObject
        )
        val (store, _) = connected()
        assertTrue(store.canReview(git(""","canReviewPrs":true""")))
        assertFalse("a GitLab repository", store.canReview(git(""","canReviewPrs":false""")))
        assertFalse(store.canReview(git("")))
        assertFalse(store.canReview(null))
        assertFalse(connected(emptyList()).first.canReview(git(""","canReviewPrs":true""")))
    }

    @Test
    fun `a push takes Viewed off only the files it changed`() = runTest {
        val (store, socket) = connected()
        fun files(commit: String, vararg held: Pair<String, String?>) = socket.receive(
            """{"t":"prFiles","project":"storefront","number":418,"ok":true,"commit":"$commit",""" +
                """"files":[""" + held.joinToString { (path, contents) ->
                    """{"path":"$path"${contents?.let { ""","contents":"$it"""" }.orEmpty()}}"""
                } + "]}"
        )
        fun state() = store.state.value
        fun file(path: String) = state().files[key]!!.single { it.path == path }

        files("aaa", "retry.ts" to "1", "queue.ts" to "2", "old.ts" to null)
        testScheduler.runCurrent()
        for (path in listOf("retry.ts", "queue.ts", "old.ts")) {
            store.toggleViewed(key, file(path))
            assertTrue(state().isViewed(key, file(path)))
        }

        files("bbb", "retry.ts" to "9", "queue.ts" to "2", "old.ts" to null)
        testScheduler.runCurrent()
        assertFalse(state().isViewed(key, file("retry.ts")))
        assertTrue(state().changedSinceViewed(key, file("retry.ts")))
        assertTrue(state().isViewed(key, file("queue.ts")))
        assertTrue(state().changedSinceViewed(key, file("old.ts")))

        store.toggleViewed(key, file("retry.ts"))
        assertTrue(state().isViewed(key, file("retry.ts")))
        store.toggleViewed(key, file("retry.ts"))
        assertFalse(state().changedSinceViewed(key, file("retry.ts")))
    }

    private val brought = "Brought in the latest changes from its base branch. Checks run again."

    private fun updated(fields: String) =
        """{"t":"prUpdateBranch","project":"storefront","number":42,"ok":true,$fields}"""

    @Test
    fun `update branch says how the pull into the folder went`() = runTest {
        val (store, socket) = connected()
        val own = PrKey("storefront", 42)
        val lines = mapOf(
            "here" to "The new commit is in this folder too.",
            "changes" to "This folder has uncommitted changes, so the new commit wasn't " +
                "pulled. Pull it when you're ready.",
            "unpushed" to "This folder has commits you haven't pushed, so the new commit " +
                "wasn't pulled. Pull it when you're ready.",
            "failed" to "The new commit couldn't be pulled into this folder. Pull it when " +
                "you're ready."
        )
        for ((pulled, line) in lines) {
            store.updateBranch(own)
            socket.receive(updated(""""upToDate":false,"pulled":"$pulled""""))
            testScheduler.runCurrent()
            assertEquals("$brought $line", store.state.value.updated["storefront"])
        }
        assertEquals("the folder moved once", 1, socket.sentOf("git").size)
    }

    @Test
    fun `from the menu the notice carries the pull, and stays to be read`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.PR_REVIEW_FEATURE))
        val store = h.session.store<PrReviewStore>()
        val git = h.session.store<GitStore>()
        store.updateBranch(PrKey("storefront", 42), fromMenu = true)
        socket.receive(updated(""""upToDate":false,"pulled":"changes""""))
        testScheduler.runCurrent()
        val notice = git.state.value.notice.getValue("storefront")
        assertEquals("Branch updated", notice.text)
        assertEquals(PrBranchPull.CHANGES.text, notice.detail)
        assertEquals(6_000L, notice.shownMs)

        store.updateBranch(PrKey("storefront", 42), fromMenu = true)
        socket.receive(updated(""""upToDate":false"""))
        testScheduler.runCurrent()
        assertNull(git.state.value.notice.getValue("storefront").detail)
    }

    @Test
    fun `a pull that didn't concern the folder adds nothing`() = runTest {
        val (store, socket) = connected()
        val own = PrKey("storefront", 42)
        for (pulled in listOf("null", "\"otherBranch\"", "\"later\"")) {
            store.updateBranch(own)
            socket.receive(updated(""""upToDate":false,"pulled":$pulled"""))
            testScheduler.runCurrent()
            assertEquals(brought, store.state.value.updated["storefront"])
        }
        store.updateBranch(own)
        socket.receive(updated(""""upToDate":true,"pulled":"here""""))
        testScheduler.runCurrent()
        assertEquals(
            "Already up to date with its base branch.",
            store.state.value.updated["storefront"]
        )
    }
}
