package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.ReviewThreadWork
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GitReviewThreadsTest {
    private val open =
        """{"t":"gitReviewThreads","project":"storefront","number":42,"ok":true,"prompt":"p",""" +
            """"threads":[{"id":"t1","path":"lib/payments.ts","line":18,"outdated":false,""" +
            """"url":"u","comments":[{"author":"samlee","body":"Return it.","createdAt":"c"}]},""" +
            """{"id":"t2","path":"a.ts","line":null,"outdated":true,"url":"u",""" +
            """"comments":[{"author":"samlee","body":"Why?","createdAt":"c"}]}]}"""

    private fun TestScope.connected(
        features: List<String> = listOf(LpmClient.GIT_REVIEW_THREADS_FEATURE)
    ) = SessionHarness(this).let { h ->
        val socket = h.connectReady(features)
        h.session.store<GitExtrasStore>() to socket
    }

    @Test
    fun `resolving takes the thread off, then asks again`() = runTest {
        val (store, socket) = connected()
        assertTrue(store.canAnswerThreads)
        store.loadThreads("storefront", 42)
        assertEquals(JsonPrimitive(42), socket.sentOf("gitReviewThreads").single()["number"])
        socket.receive(open)
        testScheduler.runCurrent()
        assertEquals(
            listOf("t1", "t2"),
            store.state.value.reviewThreads["storefront"]?.threads?.map { it.id }
        )

        store.resolveThread("storefront", 42, "t1")
        assertEquals(ReviewThreadWork.RESOLVE, store.state.value.threadsBusy["t1"])
        assertEquals(JsonPrimitive("t1"), socket.sentOf("gitReviewResolve").single()["thread"])
        socket.receive(
            """{"t":"gitReviewResolve","project":"storefront","number":42,"thread":"t1",""" +
                """"ok":true}"""
        )
        testScheduler.runCurrent()
        val state = store.state.value
        assertTrue(state.threadsBusy.isEmpty())
        assertEquals(listOf("t2"), state.reviewThreads["storefront"]?.threads?.map { it.id })
        assertEquals(2, socket.sentOf("gitReviewThreads").size)
    }

    @Test
    fun `a failed reply keeps the thread and the draft, and says why`() = runTest {
        val (store, socket) = connected()
        socket.receive(open)
        testScheduler.runCurrent()

        store.replyToThread("storefront", 42, "t1", "   ")
        assertTrue(socket.sentOf("gitReviewReply").isEmpty())

        store.replyToThread("storefront", 42, "t1", " Done. ")
        assertEquals(JsonPrimitive("Done."), socket.sentOf("gitReviewReply").single()["body"])
        assertEquals(ReviewThreadWork.REPLY, store.state.value.threadsBusy["t1"])
        socket.receive(
            """{"t":"gitReviewReply","project":"storefront","number":42,"thread":"t1",""" +
                """"ok":false,"error":"Not allowed"}"""
        )
        testScheduler.runCurrent()
        assertEquals("Not allowed", store.state.value.threadErrors["storefront"])
        assertEquals(" Done. ", store.threadDraft("t1"))
        assertEquals(2, store.state.value.reviewThreads["storefront"]?.threads?.size)

        store.replyToThread("storefront", 42, "t1", "Done.")
        assertNull("a new try clears the old error", store.state.value.threadErrors["storefront"])
        socket.receive(
            """{"t":"gitReviewReply","project":"storefront","number":42,"thread":"t1","ok":true}"""
        )
        testScheduler.runCurrent()
        assertEquals("", store.threadDraft("t1"))
        assertEquals(1, socket.sentOf("gitReviewThreads").size)
    }

    @Test
    fun `a Mac that can't read them shows none`() = runTest {
        val (store, socket) = connected()
        socket.receive(open)
        socket.receive(
            """{"t":"gitReviewThreads","project":"storefront","number":42,"ok":false,"error":"x"}"""
        )
        testScheduler.runCurrent()
        assertNull(store.state.value.reviewThreads["storefront"])
    }

    @Test
    fun `a Mac without gitReviewThreads isn't asked`() = runTest {
        val (store, socket) = connected(emptyList())
        assertFalse(store.canAnswerThreads)
        store.loadThreads("storefront", 42)
        assertTrue(socket.sentOf("gitReviewThreads").isEmpty())
    }

    @Test
    fun `a dropped link stops the spinners`() = runTest {
        val (store, _) = connected()
        store.resolveThread("storefront", 42, "t1")
        store.onConnectionReset()
        assertTrue(store.state.value.threadsBusy.isEmpty())
    }
}
