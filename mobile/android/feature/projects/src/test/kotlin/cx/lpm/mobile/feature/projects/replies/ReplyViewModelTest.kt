package cx.lpm.mobile.feature.projects.replies

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ReplyShown
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.navigation.ReplyKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.ScreenStores
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ReplyViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private class Mac(val t: TestSession, val socket: FakeSocket) {
        val asked: Int get() = socket.sentOf("answers").size

        /** Answers the newest `answers` request with [answers]. */
        fun answer(answers: String) {
            val reqId = socket.sentOf("answers").last().string("reqId")
            socket.receive(
                """{"t":"answers","id":"t1","ok":true,"reqId":"$reqId","answers":[$answers]}"""
            )
            t.settle(0)
        }
    }

    /** A Mac whose `api` Claude tab finished a turn, its answer kept by the phone. */
    private fun TestScope.finished(): Pair<Mac, ReplyViewModel> {
        val t = TestSession(this, ScreenStores)
        val mac = Mac(t, t.connectReady(features = listOf(LpmClient.AGENT_ANSWERS_FEATURE)))
        mac.socket.receive(
            """{"t":"projects","projects":[{"name":"api","label":"api","statusEntries":[""" +
                """{"key":"claude_code_t1","value":"Done","timestamp":50,"paneID":"t1"}]}]}"""
        )
        t.settle(3_000)
        mac.answer("""{"text":${text(reply)},"at":50}""")
        val vm = ReplyViewModel(ReplyKey("api", "t1"), t.sessions, t.device)
        backgroundScope.launch { vm.uiState.collect() }
        t.settle(0)
        return mac to vm
    }

    private val reply = "Here's the card.\n\n`screenshots/card.png`"

    private fun text(words: String) = JsonPrimitive(words).toString()
    private val media =
        """"media":[{"path":"/p/screenshots/card.png","kind":"image","width":6,"height":8},""" +
            """{"path":"/m/x.mp4","kind":"video","made":true,"poster":"/m/x.jpg"},""" +
            """{"path":"/p/screenshots/card.png","kind":"image"}]"""

    @Test
    fun `the pictures and videos the reply names show once its words match`() = runTest {
        val (mac, vm) = finished()
        assertEquals(reply, vm.uiState.value.reply?.text)
        assertTrue(vm.uiState.value.media.made.isEmpty() && vm.uiState.value.media.named.isEmpty())

        vm.loadMedia(reply)
        assertEquals(2, mac.asked)
        mac.answer("""{"text":${text("  $reply\n\n")},"at":50,$media}""")
        val shown = vm.uiState.value.media
        assertEquals(listOf("/m/x.mp4"), shown.made.map { it.path })
        assertEquals(ConversationMedia.Kind.Video, shown.made.single().kind)
        assertEquals(listOf("/p/screenshots/card.png"), shown.named.map { it.path })

        vm.loadMedia(reply)
        assertEquals("already here, so not asked again", 2, mac.asked)
    }

    @Test
    fun `a newer answer than the reply's shows nothing, and is asked again next time`() = runTest {
        val (mac, vm) = finished()
        vm.loadMedia(reply)
        mac.answer("""{"text":"Started on the next thing.","at":90,$media}""")
        assertTrue(vm.uiState.value.media.made.isEmpty() && vm.uiState.value.media.named.isEmpty())

        vm.loadMedia(reply)
        assertEquals(3, mac.asked)
        mac.answer("""{"text":${text(reply)},"at":50,$media}""")
        assertEquals(listOf("/m/x.mp4"), vm.uiState.value.media.made.map { it.path })
    }

    @Test
    fun `a reply stays while its agent goes on, until the reader asks for the next`() = runTest {
        val (mac, vm) = finished()
        fun now(status: String) {
            mac.socket.receive(
                """{"t":"projects","projects":[{"name":"api","label":"api","statusEntries":[""" +
                    """{"key":"claude_code_t1",$status,"paneID":"t1"}]}]}"""
            )
            mac.t.settle(0)
        }
        assertEquals(ReplyShown.Since.Nothing, vm.uiState.value.since)

        now(""""value":"Running","timestamp":60,"turnStart":60""")
        assertEquals(reply, vm.uiState.value.reply?.text)
        assertEquals(ReplyShown.Since.Working, vm.uiState.value.since)

        now(""""value":"Waiting","timestamp":70,"turnStart":60""")
        assertEquals(reply, vm.uiState.value.reply?.text)
        assertEquals(ReplyShown.Since.Asked, vm.uiState.value.since)

        now(""""value":"Done","timestamp":90,"turnStart":60,"endedAt":90""")
        assertEquals(reply, vm.uiState.value.reply?.text)
        val next = (vm.uiState.value.since as ReplyShown.Since.Newer).reply
        vm.show(next)
        mac.t.settle(0)
        assertEquals(90L, vm.uiState.value.reply?.at)
        assertEquals(ReplyShown.Since.Nothing, vm.uiState.value.since)

        mac.socket.receive("""{"t":"projects","projects":[{"name":"api","label":"api"}]}""")
        mac.t.settle(0)
        assertEquals(ReplyShown.Gone, vm.uiState.value.shown)
    }
}
