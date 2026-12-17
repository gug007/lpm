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
import cx.lpm.mobile.core.data.push.LiveSnapshot
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.talk.TalkRequests
import cx.lpm.mobile.core.data.talk.TalkStore
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.push.AlertExtras
import cx.lpm.mobile.core.push.AnswerHandler
import cx.lpm.mobile.core.push.AnswerNotices
import cx.lpm.mobile.core.push.LiveCard
import cx.lpm.mobile.core.push.LiveNotification
import cx.lpm.mobile.core.push.alertNotification
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.watch.WatchAnswer
import cx.lpm.mobile.core.watch.WatchReply
import cx.lpm.mobile.core.watch.WatchRequest
import cx.lpm.mobile.core.watch.WatchWire
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/** A press on the watch, sent to the Mac as the notification's own button sends it. */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class WatchLinkTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private val alert = PushAlert(
        serverId = "srv-1",
        project = "api",
        title = "API",
        body = "Claude — Agent is waiting for you",
        kind = PushKind.Waiting,
        target = "terminal",
        terminalId = "t-1",
        automationId = null,
        statusKey = "claude_code_t-1",
        status = "Waiting",
        ts = 42,
        actions = listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny),
        terminal = "Claude"
    )

    @Before
    fun showTheAlert() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        manager.notify(
            "c1",
            AlertExtras.NOTIFICATION_ID,
            app.alertNotification(alert, "c1").build()
        )
    }

    private val widget = AgentWidgetStore(app) {}

    private val ask = AgentWidgetAsk(
        id = "d1",
        ts = System.currentTimeMillis() - 60_000,
        question = "Do you want to proceed?",
        details = "Bash command\nrm -rf build",
        options = listOf(
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Allow, "1", "Allow"),
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Deny, "", "Deny")
        ),
        input = AgentWidgetAsk.Input("2", "Tell Claude…")
    )

    private fun waiting() = widget.publish(
        AgentWidgetMac(
            "srv-1",
            listOf(
                AgentWidgetRow(
                    "web",
                    "claude_code_t-2",
                    "t-2",
                    "Fix tax",
                    AgentState.NeedsYou,
                    since = ask.ts,
                    ask = ask,
                    projectLabel = "Web"
                ),
                AgentWidgetRow(
                    "api",
                    "codex_t-3",
                    "t-3",
                    "Codex",
                    AgentState.Working,
                    since = ask.ts - 11 * 60_000
                )
            )
        )
    )

    private suspend fun TestScope.link(paired: Boolean = true): Pair<TestSession, WatchLink> {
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
        if (paired) t.savedMac(name = "MacBook Pro")
        t.prober.reachable += "192.168.1.20"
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
        val talk = WatchTalk(
            app,
            TalkRequests(
                t.session,
                t.prefs,
                t.credentials,
                t.macStore,
                t.clients,
                t.prober,
                t.device
            )
        )
        return t to
            WatchLink(
                app,
                WatchFeed(
                    app,
                    backgroundScope,
                    DemoAlerts(t.session),
                    t.session,
                    widget,
                    t.macStore,
                    t.prefs
                ),
                handler,
                talk,
                backgroundScope
            )
    }

    private suspend fun WatchLink.ask(request: WatchRequest): WatchReply =
        handle(WatchWire.encode(request))

    @Test
    fun theListIsTheNotificationsShowing() = runTest {
        val (_, link) = link()
        val item = link.ask(WatchRequest.Items).items!!.single()

        assertEquals("c1", item.id)
        assertEquals(listOf("allow", "deny"), item.buttons.map { it.id })
    }

    @Test
    fun aPressGoesToTheMacAndTakesTheNotificationAway() = runTest {
        val (t, link) = link()
        val reply = async { link.ask(WatchRequest.Answer("c1", "deny")) }
        testScheduler.runCurrent()
        val socket = t.transport.last
        socket.open()
        testScheduler.runCurrent()
        socket.receive("""{"t":"ready","serverId":"srv-1","features":["answerAgent"]}""")
        testScheduler.runCurrent()
        val frame = socket.sentOf("answerAgent").single()
        assertEquals("deny", frame.string("action"))
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${frame.string("reqId")}"}""")
        testScheduler.runCurrent()

        val answered = reply.await()
        assertNull(answered.error)
        assertEquals(emptyList<Any>(), answered.items)
        assertTrue(manager.activeNotifications.isEmpty())
    }

    @Test
    fun anAgentWaitsOnTheWatchWithoutANotificationAndTheWatchAnswersIt() = runTest {
        val (t, link) = link()
        waiting()
        manager.cancelAll()
        val listed = link.ask(WatchRequest.Items)
        val item = listed.items!!.single()
        assertEquals("Web", item.title)
        assertEquals("rm -rf build", item.details[item.code!!])
        assertEquals(listOf("Tell Claude…", "Allow", "Deny"), item.buttons.map { it.title })
        assertEquals(listOf("Codex"), listed.working!!.agents.map { it.agent })
        assertFalse(item.demo)
        assertEquals(
            "Write an answer first.",
            link.ask(WatchRequest.Answer(item.id, item.buttons[0].id, " ")).error
        )

        val reply = async { link.ask(WatchRequest.Answer(item.id, "allow")) }
        testScheduler.runCurrent()
        val socket = t.transport.last
        socket.open()
        testScheduler.runCurrent()
        socket.receive("""{"t":"ready","serverId":"srv-1","features":["answerAgent"]}""")
        testScheduler.runCurrent()
        val frame = socket.sentOf("answerAgent").single()
        assertEquals("allow", frame.string("action"))
        assertEquals("t-2", frame.string("terminalId"))
        assertEquals("d1", frame.string("dialog"))
        assertEquals("1", frame.string("option"))
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${frame.string("reqId")}"}""")
        testScheduler.runCurrent()

        val answered = reply.await()
        assertNull(answered.error)
        assertEquals(emptyList<Any>(), answered.items)
        assertEquals(2, answered.working!!.count)
        assertEquals(
            "It was answered or cleared already.",
            link.ask(WatchRequest.Answer(item.id, "allow")).error
        )
    }

    @Test
    fun anAgentTheMacsLiveCardShowsAtWorkAgainLeavesTheList() = runTest {
        val (_, link) = link()
        fun push(state: String, ts: Long) = LiveNotification.build(
            app,
            LiveCard.of(
                "srv-1",
                "MacBook Pro",
                LiveSnapshot.parse(snapshot(state, ts)),
                System.currentTimeMillis()
            ),
            pushed = snapshot(state, ts).toString()
        )
        assertEquals(listOf("c1"), link.ask(WatchRequest.Items).items!!.map { it.id })

        manager.notify("srv-1", LiveNotification.ID, push("Running", System.currentTimeMillis()))
        val after = link.ask(WatchRequest.Items)
        assertEquals(emptyList<Any>(), after.items)
        assertEquals(listOf("Claude"), after.working!!.agents.map { it.agent })
    }

    private fun snapshot(state: String, ts: Long) = Json.parseToJsonElement(
        """{"live":true,"waiting":0,"working":1,"ts":$ts,"agents":[{"project":"api",""" +
            """"projectLabel":"API","terminal":"Claude","terminalId":"t-1",""" +
            """"key":"claude_code_t-1","state":"$state","since":$ts,"turnStart":$ts}]}"""
    ).jsonObject

    @Test
    fun inDemoModeTheDemoMacsQuestionsListAndAPressAnswersTheDemoMac() = runTest {
        val (t, link) = link()
        t.enterDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        val listed = link.ask(WatchRequest.Items)
        assertEquals(listOf("api-gateway"), listed.working!!.agents.map { it.project })
        val items = listed.items!!
        assertEquals(listOf("c1", "demo:automation:release-notes"), items.map { it.id }.sorted())
        val job = items.single { it.id == "demo:automation:release-notes" }
        assertEquals("Publish the v2.4 release notes to the blog?", job.headline)
        assertEquals(listOf("Publish", "Not yet"), job.buttons.map { it.title })
        assertEquals(listOf(job.id), items.filter { it.demo }.map { it.id })

        val reply = async {
            link.ask(WatchRequest.Answer(job.id, job.buttons.first { it.title == "Publish" }.id))
        }
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()

        val answered = reply.await()
        assertNull(answered.error)
        assertEquals(listOf("c1"), answered.items!!.map { it.id })
        assertEquals(listOf("c1"), manager.activeNotifications.map { it.tag })
    }

    @Test
    fun aPhoneWithoutAMacSaysSoUntilTheDemoStarts() = runTest {
        val (t, link) = link(paired = false)
        manager.cancelAll()
        val listed = link.ask(WatchRequest.Items)
        assertEquals(emptyList<Any>(), listed.items)
        assertTrue(listed.noMac)

        t.enterDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        val demo = link.ask(WatchRequest.Items)
        assertFalse(demo.noMac)
        assertTrue(demo.items!!.isNotEmpty())
        assertTrue(demo.items!!.all { it.demo })
    }

    @Test
    fun aPhoneWithASavedMacItCantReachStillHasOne() = runTest {
        val (_, link) = link()
        manager.cancelAll()
        assertFalse(link.ask(WatchRequest.Items).noMac)
    }

    @Test
    fun onlyTheDemoMacsPlanIsADemo() = runTest {
        val (t, link) = link()
        t.enterDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        val reply = async { link.ask(WatchRequest.TalkPlan("start claude in storefront")) }
        testScheduler.advanceTimeBy(5_000)
        testScheduler.runCurrent()

        assertTrue(reply.await().plan!!.demo)
    }

    @Test
    fun aQuestionSaidOnTheWatchComesBackAnswered() = runTest {
        val (t, link) = link()
        t.enterDemo()
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        val reply = async { link.ask(WatchRequest.TalkPlan("what's running?")) }
        testScheduler.advanceTimeBy(5_000)
        testScheduler.runCurrent()

        val answered = reply.await()
        assertNull(answered.error)
        assertNull(answered.plan)
        assertEquals(
            WatchAnswer("1 running.", listOf("storefront: web, api.")),
            answered.answer
        )
    }

    @Test
    fun aPressOnAnAnsweredItemSaysSo() = runTest {
        val (_, link) = link()
        val reply = link.ask(WatchRequest.Answer("gone", "allow"))

        assertEquals("It was answered or cleared already.", reply.error)
        assertEquals(listOf("c1"), reply.items!!.map { it.id })
    }

    @Test
    fun aButtonTheNotificationNoLongerHasIsntPressed() = runTest {
        val (_, link) = link()
        assertEquals(
            "That button isn't on it any more.",
            link.ask(WatchRequest.Answer("c1", "reply")).error
        )
    }

    @Test
    fun aRequestThePhoneCantReadAsksForAnUpdate() = runTest {
        val (_, link) = link()
        assertEquals(
            "Update lpm Link on your phone.",
            link.handle("""{"t":"later"}""".encodeToByteArray()).error
        )
    }
}
