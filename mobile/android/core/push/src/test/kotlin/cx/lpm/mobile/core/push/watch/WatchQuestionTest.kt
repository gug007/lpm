package cx.lpm.mobile.core.push.watch

import android.Manifest
import android.app.Application
import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.AgentAnswers
import cx.lpm.mobile.core.data.push.DemoAlerts
import cx.lpm.mobile.core.data.push.JobAnswers
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.talk.TalkRequests
import cx.lpm.mobile.core.data.talk.TalkStore
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.data.widget.widgetAsk
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.push.AlertExtras
import cx.lpm.mobile.core.push.AnswerHandler
import cx.lpm.mobile.core.push.AnswerNotices
import cx.lpm.mobile.core.push.alertNotification
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.watch.WatchRequest
import cx.lpm.mobile.core.watch.WatchWire
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/**
 * A question left open on the watch while the agent goes on to another: a press answers
 * the one the watch shows, or none.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class WatchQuestionTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private val widget = AgentWidgetStore(app) {}
    private val began = System.currentTimeMillis() - 60_000
    private val changed = "The question changed. Check it again before answering."

    private fun dialog(id: String) =
        PushDialog(id, "Do you want to proceed?", listOf("rm -rf $id"), "Yes", "1")

    private fun notify(id: String, ts: Long = began) = manager.notify(
        "c1",
        AlertExtras.NOTIFICATION_ID,
        app.alertNotification(
            PushAlert(
                serverId = "srv-1",
                project = "api",
                title = "API",
                body = "Claude — Do you want to proceed?",
                kind = PushKind.Waiting,
                target = "terminal",
                terminalId = "t-1",
                automationId = null,
                statusKey = "claude_code_t-1",
                status = "Waiting",
                ts = ts,
                actions = listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny),
                dialog = dialog(id),
                terminal = "Claude"
            ),
            "c1"
        ).build()
    )

    private fun waiting(id: String, ts: Long = began) = widget.publish(
        AgentWidgetMac(
            "srv-1",
            listOf(
                AgentWidgetRow(
                    "web",
                    "claude_code_t-2",
                    "t-2",
                    "Fix tax",
                    AgentState.NeedsYou,
                    since = ts,
                    ask = dialog(id).widgetAsk(ts)
                )
            )
        )
    )

    @Before
    fun allowNotifications() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
    }

    private suspend fun TestScope.link(): Pair<TestSession, WatchLink> {
        val t = TestSession(
            this,
            setOf(
                SessionStore.Factory(::AutomationsStore),
                SessionStore.Factory(::TalkStore),
                SessionStore.Factory(::AgentLaunchStore),
                SessionStore.Factory(::AgentDialogStore)
            )
        )
        t.credentials.load()
        t.prefs.load()
        t.savedMac(name = "MacBook Pro")
        t.prober.reachable += "192.168.1.20"
        val feed = WatchFeed(
            app,
            backgroundScope,
            DemoAlerts(t.session),
            t.session,
            widget,
            t.macStore,
            t.prefs
        )
        val handler = AnswerHandler(
            AgentAnswers(t.prefs, t.credentials, t.macStore, t.clients, t.prober, t.device),
            JobAnswers(
                t.session,
                t.prefs,
                t.credentials,
                t.macStore,
                t.clients,
                t.prober,
                t.device
            ),
            AnswerNotices(app),
            widget,
            backgroundScope
        )
        val talk =
            TalkRequests(
                t.session,
                t.prefs,
                t.credentials,
                t.macStore,
                t.clients,
                t.prober,
                t.device
            )
        return t to WatchLink(app, feed, handler, WatchTalk(app, talk), backgroundScope)
    }

    /** A press as the watch sends it, on the question it was showing. */
    private suspend fun WatchLink.press(
        item: String,
        action: String,
        dialog: String,
        ts: Long,
        text: String? = null
    ) = handle(
        (
            """{"t":"answer","item":"$item","action":"$action",""" +
                (if (text == null) "" else """"text":"$text",""") +
                """"asked":{"dialog":"$dialog","ts":$ts}}"""
            ).encodeToByteArray()
    )

    private suspend fun TestScope.taken(
        t: TestSession,
        link: WatchLink,
        item: String,
        action: String,
        dialog: String,
        ts: Long
    ) {
        val reply = async { link.press(item, action, dialog, ts) }
        testScheduler.runCurrent()
        val socket = t.transport.last
        socket.open()
        testScheduler.runCurrent()
        socket.receive("""{"t":"ready","serverId":"srv-1","features":["answerAgent"]}""")
        testScheduler.runCurrent()
        val frame = socket.sentOf("answerAgent").single()
        assertEquals(action, frame.string("action"))
        assertEquals(dialog, frame.string("dialog"))
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${frame.string("reqId")}"}""")
        testScheduler.runCurrent()
        assertNull(reply.await().error)
    }

    @Test
    fun aPressOnTheQuestionANotificationAskedBeforeSendsNothing() = runTest {
        val (t, link) = link()
        notify("d2", began + 5_000)
        for (action in listOf("allow", "deny")) {
            val reply = link.press("c1", action, "d1", began)
            assertEquals(changed, reply.error)
            assertEquals(listOf("c1"), reply.items!!.map { it.id })
        }
        assertEquals(
            "the same one, asked again",
            changed,
            link.press("c1", "deny", "d2", began).error
        )
        assertTrue(t.transport.sockets.isEmpty())
        taken(t, link, "c1", "deny", "d2", began + 5_000)
    }

    @Test
    fun aPressOnTheQuestionAnAgentAskedBeforeSendsNothing() = runTest {
        val (t, link) = link()
        waiting("d1")
        val item = link.handle(WatchWire.encode(WatchRequest.Items)).items!!.single()
        waiting("d2", began + 5_000)
        for (action in listOf("allow", "deny")) {
            assertEquals(changed, link.press(item.id, action, "d1", began).error)
        }
        assertTrue(t.transport.sockets.isEmpty())
        taken(t, link, item.id, "deny", "d2", began + 5_000)
    }

    @Test
    fun theListSaysWhichQuestionEachItemAsks() = runTest {
        val (_, link) = link()
        suspend fun sent() = WatchWire.encode(link.handle(WatchWire.encode(WatchRequest.Items)))
            .decodeToString()
        notify("d1")
        assertTrue(sent(), """"asked":{"dialog":"d1","ts":$began}""" in sent())
        manager.cancelAll()
        waiting("d2", began + 5_000)
        assertTrue(sent(), """"asked":{"dialog":"d2","ts":${began + 5_000}}""" in sent())
    }

    @Test
    fun wordsTooLongForAQuestionAreSaidAndNotSent() = runTest {
        val (t, link) = link()
        notify("d1")
        val reply = link.press("c1", "input:2", "d1", began, "a".repeat(1_001))
        assertEquals("That answer is too long. Keep it under 1,000 characters.", reply.error)
        assertTrue(t.transport.sockets.isEmpty())
        assertEquals(1, manager.activeNotifications.size)
    }
}
