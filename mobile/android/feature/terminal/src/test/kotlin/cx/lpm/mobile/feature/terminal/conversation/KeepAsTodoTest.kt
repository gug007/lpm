package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.composer.ComposerSessions
import cx.lpm.mobile.feature.terminal.composer.FakeMedia
import cx.lpm.mobile.feature.terminal.composer.TodoNotice
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Words of a chat kept as a to-do of its project. */
@OptIn(ExperimentalCoroutinesApi::class)
class KeepAsTodoTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val term = TerminalInfo.parse(
        Json.parseToJsonElement(
            """{"id":"t1","label":"Claude","project":"shop","cli":"claude"}"""
        ) as JsonObject
    )

    private fun TestScope.session(): TestSession {
        val media = FakeMedia(Files.createTempDirectory("composer").toFile())
        val io = StandardTestDispatcher(testScheduler)
        return TestSession(
            this,
            stores = setOf(
                SessionStore.Factory {
                    ComposerSessions(it, media, io, "phone") { testScheduler.currentTime }
                },
                SessionStore.Factory(::TodosStore)
            )
        )
    }

    private fun TestSession.notice(): TodoNotice? =
        store<ComposerSessions>().store("t1", "shop", "Claude").state.value.todoNotice

    @Test
    fun `they go to the project's list, and the composer says so`() = runTest {
        val t = session()
        val socket = t.connectReady(features = listOf(LpmClient.TODOS_FEATURE))
        assertTrue(t.session.keepAsTodo(term, "Refund the double charge"))
        val sent = socket.sentOf("todoAdd").single()
        assertEquals("shop", sent.string("project"))
        assertEquals("Refund the double charge", sent.string("text"))
        assertEquals(TodoNotice.Saved("shop"), t.notice())
    }

    @Test
    fun `with no Mac to keep them it says that`() = runTest {
        val t = session()
        assertFalse(t.session.keepAsTodo(term, "Refund the double charge"))
        assertEquals(TodoNotice.Offline, t.notice())
    }
}
