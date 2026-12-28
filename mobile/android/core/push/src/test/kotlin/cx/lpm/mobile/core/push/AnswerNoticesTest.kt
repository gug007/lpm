package cx.lpm.mobile.core.push

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.AnswerOutcome
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk
import cx.lpm.mobile.core.data.push.PushChoices
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.data.push.PushKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class AnswerNoticesTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private val notices = AnswerNotices(app)

    private fun alert(actions: List<AgentAnswerAction>) = PushAlert(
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
        actions = actions
    )

    private val permission = alert(listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny))

    @Before
    fun allowNotifications() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        manager.notify(
            "c1",
            AlertExtras.NOTIFICATION_ID,
            app.alertNotification(permission, "c1").build()
        )
    }

    private fun only(): Notification = manager.activeNotifications.single().notification

    private fun body(n: Notification) = n.extras.getCharSequence(Notification.EXTRA_TEXT).toString()

    @Test
    fun anAllowThatWentThroughTakesThePromptAway() {
        notices.show(
            AnswerRequest(permission, "c1", AgentAnswerAction.Allow, null),
            AnswerOutcome.Sent
        )
        assertTrue(manager.activeNotifications.isEmpty())
    }

    @Test
    fun aRefusalSaysWhyAndStillOpensTheTab() {
        notices.show(
            AnswerRequest(permission, "c1", AgentAnswerAction.Deny, null),
            AnswerOutcome.Refused("This prompt was already answered.")
        )
        val n = only()
        assertEquals("API", n.extras.getString(Notification.EXTRA_TITLE))
        assertEquals("Not sent: This prompt was already answered.", body(n))
        assertNull(n.actions)
        val open = shadowOf(n.contentIntent).savedIntent
        assertEquals(PushNotifier.ACTION_OPEN, open.action)
        assertEquals("t-1", open.getStringExtra("terminalId"))
        assertEquals("srv-1", open.getStringExtra("serverId"))
        // Still the alert's own: a withdrawal of its status takes it back too.
        assertEquals("claude_code_t-1", n.extras.getString(AlertExtras.STATUS_KEY))
    }

    @Test
    fun anUnreachableMacIsNamed() {
        val request = AnswerRequest(permission, "c1", AgentAnswerAction.Allow, null)
        notices.show(request, AnswerOutcome.Unreachable("Studio Mac"))
        assertEquals("Not sent: couldn't reach Studio Mac.", body(only()))
        notices.show(request, AnswerOutcome.Unreachable(null))
        assertEquals("Not sent: couldn't reach your Mac.", body(only()))
    }

    @Test
    fun aSentReplyTakesTheAlertAwayToo() {
        val done = alert(listOf(AgentAnswerAction.Reply))
        notices.show(
            AnswerRequest(done, "c1", AgentAnswerAction.Reply, "Ship it"),
            AnswerOutcome.Sent
        )
        assertTrue(manager.activeNotifications.isEmpty())
    }

    @Test
    fun aMacThePhoneNoLongerHasIsSaidSo() {
        notices.show(
            AnswerRequest(permission, "c1", AgentAnswerAction.Allow, null),
            AnswerOutcome.UnknownMac
        )
        assertEquals("Not sent: This Mac isn't on this phone any more.", body(only()))
        assertNull(only().actions)
    }

    @Test
    fun anEmptyReplyPutsTheAlertBackAsItWas() {
        val done = alert(listOf(AgentAnswerAction.Reply))
        notices.restore(AnswerRequest(done, "c1", AgentAnswerAction.Reply, ""))
        val n = only()
        assertEquals("Claude — Agent is waiting for you", body(n))
        assertEquals(
            listOf("Reply", "Review Changes", "Open Tab"),
            n.actions.map {
                it.title.toString()
            }
        )
    }

    @Test
    fun aTappedButtonCarriesItsAlertAndReply() {
        val done = alert(listOf(AgentAnswerAction.Reply))
        val action = app.answerActions(done, "c1").single()
        val intent = Intent(shadowOf(action.actionIntent).savedIntent)
        RemoteInput.addResultsToIntent(
            action.remoteInputs!!,
            intent,
            android.os.Bundle().apply { putCharSequence(AnswerRequest.REPLY_TEXT, "  Ship it \n") }
        )
        val request = AnswerRequest.from(intent)!!
        assertEquals(done, request.alert)
        assertEquals("Ship it", request.answer?.text)
        assertEquals(42L, request.answer?.ts)

        val blank = Intent(shadowOf(action.actionIntent).savedIntent)
        RemoteInput.addResultsToIntent(
            action.remoteInputs!!,
            blank,
            android.os.Bundle().apply { putCharSequence(AnswerRequest.REPLY_TEXT, "   ") }
        )
        assertNull(AnswerRequest.from(blank)!!.answer)
        assertNull(AnswerRequest.from(Intent("other")))
    }

    private val choices = PushChoices(
        id = "abc",
        question = "Which database?",
        details = emptyList(),
        choices = listOf(
            PushChoices.Choice("1", "Postgres", "The main app database"),
            PushChoices.Choice("2", "SQLite", "")
        ),
        inputKey = "3",
        input = "Type something."
    )

    @Test
    fun aQuestionsButtonsPickItsChoicesOrTakeWords() {
        val asked = alert(listOf(AgentAnswerAction.Pick, AgentAnswerAction.Input))
            .copy(choices = choices)
        val actions = app.answerActions(asked, "c1")
        assertEquals(listOf("Postgres", "SQLite", "Type something…"), actions.map { it.title })
        assertNull(actions[0].remoteInputs)

        val pick = AnswerRequest.from(Intent(shadowOf(actions[1].actionIntent).savedIntent))!!
        assertEquals(asked, pick.alert)
        assertEquals("abc", pick.answer?.dialog)
        assertEquals("2", pick.answer?.option)

        val written = Intent(shadowOf(actions[2].actionIntent).savedIntent)
        RemoteInput.addResultsToIntent(
            actions[2].remoteInputs!!,
            written,
            android.os.Bundle().apply { putCharSequence(AnswerRequest.REPLY_TEXT, " Use MySQL ") }
        )
        val answer = AnswerRequest.from(written)!!.answer
        assertEquals("Use MySQL", answer?.text)
        assertEquals("3", answer?.option)
        assertEquals(AgentAnswerAction.Input, answer?.action)
    }

    @Test
    fun tellClaudeComesBeforeAllowAndDeny() {
        val prompt = alert(
            listOf(AgentAnswerAction.Input, AgentAnswerAction.Allow, AgentAnswerAction.Deny)
        ).copy(
            dialog = PushDialog(
                "abc",
                "Do you want to proceed?",
                listOf("rm -rf build"),
                "Yes",
                "1",
                inputKey = "2",
                input = "Tell Claude"
            )
        )
        val actions = app.answerActions(prompt, "c1")
        assertEquals(listOf("Tell Claude…", "Allow", "Deny"), actions.map { it.title })
        assertNull(actions[1].remoteInputs)

        val written = Intent(shadowOf(actions[0].actionIntent).savedIntent)
        RemoteInput.addResultsToIntent(
            actions[0].remoteInputs!!,
            written,
            android.os.Bundle().apply {
                putCharSequence(AnswerRequest.REPLY_TEXT, "Use the clean script")
            }
        )
        val request = AnswerRequest.from(written)!!
        assertEquals(prompt, request.alert)
        assertEquals("abc", request.answer?.dialog)
        assertEquals("2", request.answer?.option)
        assertEquals("Use the clean script", request.answer?.text)
    }

    @Test
    fun aButtonKeepsAnsweringTheQuestionItWasDrawnFor() {
        val first = permission.copy(
            dialog = PushDialog("d1", "Proceed?", listOf("npm run build"), "Yes", "1")
        )
        val second = first.copy(dialog = first.dialog?.copy(id = "d2"))
        val again = first.copy(ts = first.ts!! + 5_000)
        val shown = app.answerActions(first, "c1")
        app.answerActions(second, "c1")
        app.answerActions(again, "c1")
        for (button in shown) {
            val pressed = AnswerRequest.from(shadowOf(button.actionIntent).savedIntent)!!.answer!!
            assertEquals("d1", pressed.dialog)
            assertEquals(first.ts, pressed.ts)
        }
    }

    @Test
    fun anAutomationsQuestionTakesAPressOrWords() {
        val asking = alert(emptyList()).copy(
            target = "automation",
            automationId = "nightly",
            ask = PushAsk(
                id = "a1",
                question = "q1",
                kind = PushAsk.Kind.Choice,
                text = "Which branch?",
                options = listOf("main", "release/2.4", "next", "legacy"),
                other = true
            )
        )
        val actions = app.askActions(asking, "c1")
        assertEquals(listOf("main", "release/2.4", "Something else…"), actions.map { it.title })

        val pick = AnswerRequest.from(Intent(shadowOf(actions[1].actionIntent).savedIntent))!!
        assertNull(pick.answer)
        assertEquals("a1", pick.jobAnswer?.askId)
        assertEquals("nightly", pick.jobAnswer?.jobId)
        assertEquals(
            kotlinx.serialization.json.Json.parseToJsonElement("""{"q1":["release/2.4"]}"""),
            pick.jobAnswer?.answers
        )

        val written = Intent(shadowOf(actions[2].actionIntent).savedIntent)
        RemoteInput.addResultsToIntent(
            actions[2].remoteInputs!!,
            written,
            android.os.Bundle().apply { putCharSequence(AnswerRequest.REPLY_TEXT, "hotfix") }
        )
        assertEquals(
            kotlinx.serialization.json.Json.parseToJsonElement("""{"q1":["hotfix"]}"""),
            AnswerRequest.from(written)!!.jobAnswer?.answers
        )
    }

    @Test
    fun aQuestionWithManyChoicesKeepsItsTextBox() {
        val many = choices.copy(
            choices = (1..4).map { PushChoices.Choice("$it", "Build $it", "") },
            inputKey = "5"
        )
        val asked = alert(listOf(AgentAnswerAction.Pick, AgentAnswerAction.Input))
            .copy(choices = many)
        assertEquals(
            listOf("Build 1", "Build 2", "Type something…"),
            app.answerActions(asked, "c1").map { it.title }
        )
        assertEquals(
            listOf("Build 1", "Build 2", "Build 3"),
            app.answerActions(asked.copy(actions = listOf(AgentAnswerAction.Pick)), "c1")
                .map { it.title }
        )
    }
}
