package cx.lpm.mobile.core.push

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.ProcessLifecycleOwner
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.push.DemoAlerts
import cx.lpm.mobile.core.data.push.DiskNotice
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.push.watch.WatchFeed
import cx.lpm.mobile.core.testing.TestSession
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class PushNotifierTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private val waiting =
        """{"serverId":"srv-1","project":"api","projectLabel":"API","target":"terminal",""" +
            """"terminal":"Claude","terminalId":"t-1","status":"Waiting","ts":1,"key":"k1"}"""

    @Before
    fun allowNotifications() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun seal(plain: String, key: ByteArray): String {
        val nonce = ByteArray(12) { it.toByte() }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
        return Base64.getEncoder().encodeToString(nonce + cipher.doFinal(plain.encodeToByteArray()))
    }

    private suspend fun TestScope.notifier(): Pair<PushNotifier, TestSession> {
        val t = TestSession(this, setOf(SessionStore.Factory(::AgentDialogStore)))
        val widget = AgentWidgetStore(app) {}
        t.credentials.load()
        t.credentials.loadOrCreatePushKey()
        t.prefs.load()
        val notifier = PushNotifier(
            app,
            t.credentials,
            t.session,
            widget,
            t.env.agentTabs.answers,
            LiveNotifier(app, t.prefs, t.macStore),
            t.prefs,
            DefaultAgentReminders(app, t.session, t.prefs),
            WatchFeed(
                app,
                backgroundScope,
                DemoAlerts(t.session),
                t.session,
                widget,
                t.macStore,
                t.prefs
            )
        )
        notifier.createChannels()
        return notifier to t
    }

    private fun shown(): List<Notification> = manager.activeNotifications.map { it.notification }

    @Test
    fun anAlertIsPostedOnItsKindsChannelAndOpensItsTerminal() = runTest {
        val (notifier, t) = notifier()
        notifier.handle(
            mapOf("blob" to seal(waiting, t.credentials.loadPushKey()!!), "collapseId" to "c1")
        )

        val sbn = manager.activeNotifications.single()
        val n = sbn.notification
        assertEquals("c1", sbn.tag)
        assertEquals("agent-waiting", n.channelId)
        assertEquals("API", n.extras.getString(Notification.EXTRA_TITLE))
        assertEquals(
            "Claude — Agent is waiting for you",
            n.extras.getString(Notification.EXTRA_TEXT)
        )
        val open = shadowOf(n.contentIntent).savedIntent
        assertEquals(PushNotifier.ACTION_OPEN, open.action)
        assertEquals("api", open.getStringExtra("project"))
        assertEquals("terminal", open.getStringExtra("target"))
        assertEquals("t-1", open.getStringExtra("terminalId"))
        assertEquals("srv-1", open.getStringExtra("serverId"))
        val channel = manager.getNotificationChannel("agent-waiting")
        assertEquals("agents", channel.group)
        assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.importance)
        assertEquals("automations", manager.getNotificationChannel("automation-done").group)
    }

    @Test
    fun aWithdrawalTakesTheNotificationBack() = runTest {
        val (notifier, t) = notifier()
        val key = t.credentials.loadPushKey()!!
        notifier.handle(mapOf("blob" to seal(waiting, key), "collapseId" to "c1"))
        notifier.handle(
            mapOf(
                "blob" to
                    seal("""{"serverId":"srv-2","clear":[{"project":"api","key":"k1"}]}""", key),
                "type" to "background"
            )
        )
        assertEquals(1, shown().size)
        notifier.handle(
            mapOf(
                "blob" to
                    seal("""{"serverId":"srv-1","clear":[{"project":"api","key":"k1"}]}""", key),
                "type" to "background"
            )
        )
        assertTrue(shown().isEmpty())
    }

    @Test
    fun aStatusThatMovedOnIsWithdrawnWhenTheListArrives() = runTest {
        val (notifier, t) = notifier()
        notifier.handle(mapOf("blob" to seal(waiting, t.credentials.loadPushKey()!!)))
        val running = Project.parse(
            Json.parseToJsonElement(
                """{"name":"api","statusEntries":[{"key":"k1","value":"Running"}]}"""
            ) as JsonObject
        )
        // A project the list doesn't carry is left alone.
        notifier.reconcile(emptyList(), "srv-1")
        assertEquals(1, shown().size)
        notifier.reconcile(listOf(running), "srv-1")
        assertTrue(shown().isEmpty())
    }

    @Test
    fun theOpenAppLeavesItsLiveMacsNewsToTheScreen() = runTest {
        val (notifier, t) = notifier()
        t.connectReady()
        (ProcessLifecycleOwner.get().lifecycle as LifecycleRegistry).currentState =
            Lifecycle.State.RESUMED
        try {
            val key = t.credentials.loadPushKey()!!
            notifier.handle(mapOf("blob" to seal(waiting, key)))
            assertTrue(shown().isEmpty())
            // Another Mac's news is shown even with the app open.
            notifier.handle(mapOf("blob" to seal(waiting.replace("srv-1", "srv-2"), key)))
            assertEquals(1, shown().size)
        } finally {
            (ProcessLifecycleOwner.get().lifecycle as LifecycleRegistry).currentState =
                Lifecycle.State.CREATED
        }
    }

    private fun alert(actions: String) = waiting.replace(
        "\"key\":\"k1\"}",
        "\"key\":\"k1\",\"actions\":$actions}"
    )

    @Test
    fun aPermissionPromptOffersAllowAndDenyBehindTheLock() = runTest {
        val (notifier, t) = notifier()
        notifier.handle(
            mapOf(
                "blob" to seal(alert("""["allow","deny"]"""), t.credentials.loadPushKey()!!),
                "collapseId" to "c1"
            )
        )

        val actions = manager.activeNotifications.single().notification.actions
        // Three buttons at most: an hour's reminder fits after the answers.
        assertEquals(
            listOf("Allow", "Deny", "Remind me in 1 hour"),
            actions.map { it.title.toString() }
        )
        assertTrue(actions.take(2).all { it.isAuthenticationRequired })
        assertTrue(actions.all { it.remoteInputs == null })
        val deny = shadowOf(actions[1].actionIntent)
        assertEquals(AnswerReceiver::class.java.name, deny.savedIntent.component?.className)
        val request = AnswerRequest.from(deny.savedIntent)!!
        assertEquals("c1", request.tag)
        assertEquals("deny", request.answer?.action?.wire)
        assertEquals("t-1", request.answer?.terminalId)
        assertEquals(1L, request.answer?.ts)
        assertEquals("API", request.alert.title)
    }

    private fun prompt(actions: String, input: String = "") = alert(actions).replace(
        "\"key\":\"k1\",",
        "\"key\":\"k1\",\"dialog\":{\"id\":\"d1\",\"allow\":\"Yes\",\"allowKey\":\"1\",$input" +
            "\"always\":{\"key\":\"2\",\"label\":\"Allow all edits during this session\"}},"
    )

    @Test
    fun dontAskAgainTakesTheRemindersPlaceWhenThereIsRoom() = runTest {
        val (notifier, t) = notifier()
        val key = t.credentials.loadPushKey()!!
        notifier.handle(
            mapOf("blob" to seal(prompt("""["allow","deny"]"""), key), "collapseId" to "c1")
        )
        val actions = manager.activeNotifications.single().notification.actions
        assertEquals(
            listOf("Allow", "Deny", "Allow all edits during this session"),
            actions.map { it.title.toString() }
        )
        assertTrue(actions.all { it.isAuthenticationRequired })
        val request = AnswerRequest.from(shadowOf(actions[2].actionIntent).savedIntent)!!
        assertEquals("always", request.answer?.action?.wire)
        assertEquals("d1", request.answer?.dialog)
        assertEquals("2", request.answer?.option)

        // "Tell Claude…", Allow and Deny fill the three.
        val tells = prompt(
            """["allow","deny","input"]""",
            input = "\"inputKey\":\"3\",\"input\":\"Tell Claude\","
        )
        notifier.handle(mapOf("blob" to seal(tells, key), "collapseId" to "c1"))
        assertEquals(
            listOf("Tell Claude…", "Allow", "Deny"),
            manager.activeNotifications.single().notification.actions.map { it.title.toString() }
        )
    }

    @Test
    fun aFinishedAgentOffersAReplyField() = runTest {
        val (notifier, t) = notifier()
        val done = alert("""["reply"]""").replace("Waiting", "Done")
        notifier.handle(mapOf("blob" to seal(done, t.credentials.loadPushKey()!!)))

        val actions = manager.activeNotifications.single().notification.actions
        assertEquals(
            listOf("Reply", "Review Changes", "Open Tab"),
            actions.map {
                it.title.toString()
            }
        )
        val review = shadowOf(actions[1].actionIntent).savedIntent
        assertEquals(PushNotifier.ACTION_OPEN, review.action)
        assertEquals("changes", review.getStringExtra("target"))
        val reply = actions.first()
        assertEquals("Reply", reply.title.toString())
        assertTrue(reply.isAuthenticationRequired)
        assertEquals("Reply…", reply.remoteInputs.single().label.toString())
        assertEquals(Notification.Action.SEMANTIC_ACTION_REPLY, reply.semanticAction)
    }

    @Test
    fun aWaitWithoutAnswersCanComeBackLater() = runTest {
        val (notifier, t) = notifier()
        notifier.handle(mapOf("blob" to seal(waiting, t.credentials.loadPushKey()!!)))
        val actions = manager.activeNotifications.single().notification.actions
        assertEquals(
            listOf("Remind me in 1 hour", "Remind me tonight"),
            actions.map { it.title.toString() }
        )
        assertTrue(actions.none { it.isAuthenticationRequired })
        val tonight = shadowOf(actions[1].actionIntent).savedIntent
        assertEquals(ReminderReceiver::class.java.name, tonight.component?.className)
        assertEquals(ReminderReceiver.SNOOZE, tonight.action)
        assertEquals("tonight", tonight.getStringExtra(ReminderReceiver.CHOICE))
    }

    @Test
    fun aFinishWithoutAnswersHasNoButtons() = runTest {
        val (notifier, t) = notifier()
        val done = waiting.replace("Waiting", "Done")
        notifier.handle(mapOf("blob" to seal(done, t.credentials.loadPushKey()!!)))
        assertNull(manager.activeNotifications.single().notification.actions)
    }

    private val working =
        """{"serverId":"srv-1","ts":1,"live":true,"waiting":0,"working":1,"agents":[""" +
            """{"project":"api","projectLabel":"API","terminal":"Claude","terminalId":"t-1",""" +
            """"key":"claude_code_t-1","state":"Running","since":2000,"turnStart":1000}]}"""

    @Test
    fun theMacsLiveUpdateIsTheAgentsAtWorkCard() = runTest {
        val (notifier, t) = notifier()
        t.savedMac(name = "MacBook Pro")
        val key = t.credentials.loadPushKey()!!
        notifier.handle(mapOf("blob" to seal(working, key), "type" to "liveactivity"))

        val card = manager.activeNotifications.single()
        assertEquals("srv-1", card.tag)
        assertEquals("agents-live", card.notification.channelId)
        assertEquals("MacBook Pro", card.notification.extras.getString(Notification.EXTRA_TITLE))
        assertTrue(
            card.notification.extras.getCharSequence(Notification.EXTRA_TEXT).toString()
                .startsWith("Claude · ")
        )
        assertTrue(card.isOngoing)
        val channel = manager.getNotificationChannel("agents-live")
        assertEquals(NotificationManager.IMPORTANCE_LOW, channel.importance)
        assertEquals("agents", channel.group)

        notifier.handle(
            mapOf("blob" to seal(working, key), "type" to "liveactivity", "event" to "end")
        )
        val done = manager.activeNotifications.single()
        assertEquals("MacBook Pro", done.notification.extras.getString(Notification.EXTRA_TITLE))
        assertFalse(done.isOngoing)
        assertEquals(15 * 60 * 1000L, done.notification.timeoutAfter)
        // A withdrawal never touches the card.
        notifier.handle(
            mapOf(
                "blob" to
                    seal(
                        """{"serverId":"srv-1","clear":[{"project":"api","key":"claude_code_t-1"}]}""",
                        key
                    ),
                "type" to "background"
            )
        )
        assertEquals(1, shown().size)
    }

    @Test
    fun mailThatStoppedListeningShowsAsGivenOncePerAccountAndOpensItsMac() = runTest {
        val (notifier, t) = notifier()
        val key = t.credentials.loadPushKey()!!
        fun mail(id: String, body: String) = """{"serverId":"srv-2","target":"keepAwake",""" +
            """"title":"Support on Studio stopped listening for mail",""" +
            """"body":"$body","ts":7,"key":"mail:$id"}"""
        listOf(mail("a", "First."), mail("a", "Second."), mail("b", "Other.")).forEach {
            notifier.handle(mapOf("blob" to seal(it, key)))
        }
        val bodies = shown().map { it.extras.getCharSequence(Notification.EXTRA_TEXT).toString() }
        assertEquals(setOf("Second.", "Other."), bodies.toSet())
        assertEquals(2, bodies.size)
        val note = shown().first()
        assertEquals(PushKind.AutomationError.channelId, note.channelId)
        assertEquals(
            "Support on Studio stopped listening for mail",
            note.extras.getString(Notification.EXTRA_TITLE)
        )
        val opens = shadowOf(note.contentIntent).savedIntent
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-2",
                project = "",
                kind = NotificationOpenTarget.Kind.KeepAwake,
                itemId = null
            ),
            NotificationOpenTarget.from(opens::getStringExtra)
        )
    }

    @Test
    fun aFullDiskShowsAsGivenUntilItIsCleanedAndOpensItsMac() = runTest {
        val (notifier, t) = notifier()
        val key = t.credentials.loadPushKey()!!
        fun disk(title: String, body: String) = """{"serverId":"srv-2","target":"keepAwake",""" +
            """"title":"$title","body":"$body","ts":7,"key":"disk"}"""
        listOf(
            disk("Studio is low on disk space", "21 GB is free."),
            disk("Freed 45 GB on Studio", "66 GB is free now.")
        ).forEach { notifier.handle(mapOf("blob" to seal(it, key))) }
        val note = shown().single()
        assertEquals(DISK_CHANNEL, note.channelId)
        assertEquals("Freed 45 GB on Studio", note.extras.getString(Notification.EXTRA_TITLE))
        val opens = shadowOf(note.contentIntent).savedIntent
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-2",
                project = "",
                kind = NotificationOpenTarget.Kind.KeepAwake,
                itemId = null
            ),
            NotificationOpenTarget.from(opens::getStringExtra)
        )
    }

    @Test
    fun aFullDiskOpensTheCardThatFreesSpace() = runTest {
        val (notifier, t) = notifier()
        val key = t.credentials.loadPushKey()!!
        val low =
            """{"serverId":"srv-2","target":"keepAwake","title":"Studio is low on disk space",""" +
                """"body":"21 GB is free.","ts":7,"key":"disk","low":true}"""
        notifier.handle(mapOf("blob" to seal(low, key)))
        val opens = shadowOf(shown().single().contentIntent).savedIntent
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-2",
                project = "",
                kind = NotificationOpenTarget.Kind.Disk,
                itemId = null,
                diskNotice = DiskNotice("Studio is low on disk space", "21 GB is free.")
            ),
            NotificationOpenTarget.from(opens::getStringExtra)
        )
    }

    @Test
    fun garbageAndForeignBlobsShowNothing() = runTest {
        val (notifier, _) = notifier()
        notifier.handle(mapOf("blob" to "not a blob"))
        notifier.handle(mapOf("blob" to seal(waiting, ByteArray(32))))
        notifier.handle(emptyMap())
        assertTrue(shown().isEmpty())
    }
}
