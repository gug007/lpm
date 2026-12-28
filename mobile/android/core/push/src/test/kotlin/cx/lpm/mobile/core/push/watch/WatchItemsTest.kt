package cx.lpm.mobile.core.push.watch

import android.app.Application
import android.os.Bundle
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk
import cx.lpm.mobile.core.data.push.PushChoices
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.push.extras
import cx.lpm.mobile.core.push.toAlert
import cx.lpm.mobile.core.watch.WatchKind
import cx.lpm.mobile.core.watch.WatchSuggestions
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The phone's notifications as lpm Link on the watch lists them, with their buttons. */
@RunWith(RobolectricTestRunner::class)
class WatchItemsTest {
    private val app: Application = ApplicationProvider.getApplicationContext()

    private val waiting = PushAlert(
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
        terminal = "Claude"
    )

    private val prompt = waiting.copy(
        actions = listOf(AgentAnswerAction.Input, AgentAnswerAction.Allow, AgentAnswerAction.Deny),
        dialog = PushDialog(
            id = "d1",
            question = "Do you want to proceed?",
            details = listOf("Bash command", "Run the tests", "npm test"),
            allow = "Yes",
            allowKey = "1",
            inputKey = "3",
            input = "Tell Claude"
        )
    )

    private fun shown(alert: PushAlert, id: String = "c1", date: Long = 1_000) =
        WatchItems.Shown(id, alert, date, app.watchButtons(alert))

    @Test
    fun aPermissionPromptShowsItsCommandWithDenyBesideAllow() {
        val item = WatchItems.items(listOf(shown(prompt))).single()

        assertEquals(WatchKind.Permission, item.kind)
        assertEquals("API", item.title)
        assertEquals("Claude", item.from)
        assertEquals("Do you want to proceed?", item.headline)
        assertEquals(listOf("Bash command", "Run the tests", "npm test"), item.details)
        assertEquals(2, item.code)
        assertEquals(listOf("input:3", "allow", "deny"), item.buttons.map { it.id })
        val tell = item.buttons.first()
        assertEquals("Tell Claude…", tell.title)
        assertTrue(tell.written)
        assertEquals("What to do instead…", tell.placeholder)
        assertEquals(WatchSuggestions.instead, tell.suggestions)
        val (deny, allow) = item.pair!!
        assertEquals("Deny", deny.title)
        assertTrue(deny.destructive)
        assertEquals("Allow", allow.title)
    }

    @Test
    fun aPromptWithLinesMissingSaysSoUnderItsCommand() {
        val details = listOf("Bash command", "npm test && \\", "… 3 more lines")
        val part = prompt.copy(dialog = prompt.dialog?.copy(details = details))
        val item = WatchItems.items(listOf(shown(part))).single()
        assertEquals(details, item.details)
        assertEquals(1, item.code)
    }

    @Test
    fun dontAskAgainIsARowOfItsOwnThatOutlivesARepost() {
        val always = prompt.copy(
            actions = prompt.actions + AgentAnswerAction.Always,
            dialog = prompt.dialog?.copy(
                always = PushDialog.Always("2", "Don't ask again for `npm test` commands")
            )
        )
        assertEquals(always, Bundle(always.extras()).toAlert())

        val item = WatchItems.items(listOf(shown(always))).single()
        assertEquals(listOf("input:3", "allow", "deny", "always:2"), item.buttons.map { it.id })
        assertEquals("Don't ask again for `npm test` commands", item.buttons.last().title)
        assertEquals(listOf("Deny", "Allow"), item.pair!!.toList().map { it.title })
    }

    @Test
    fun aQuestionOffersEachChoiceAndItsTextBox() {
        val question = waiting.copy(
            actions = listOf(AgentAnswerAction.Pick, AgentAnswerAction.Input),
            choices = PushChoices(
                id = "q1",
                question = "Which color?",
                details = emptyList(),
                choices = listOf(
                    PushChoices.Choice("1", "Red", "Warm"),
                    PushChoices.Choice("2", "Blue", "")
                ),
                inputKey = "3",
                input = "Type something."
            )
        )
        val item = WatchItems.items(listOf(shown(question))).single()

        assertEquals(WatchKind.Question, item.kind)
        assertEquals("Which color?", item.headline)
        assertEquals(listOf("Red: Warm"), item.details)
        assertNull(item.code)
        assertNull(item.pair)
        assertEquals(listOf("pick:1", "pick:2", "input:3"), item.buttons.map { it.id })
        assertEquals("Answer…", item.buttons.last().placeholder)
        assertTrue(item.buttons.last().suggestions.isEmpty())
    }

    @Test
    fun aFinishedTurnLeadsWithItsLastWordsAndListsItsChanges() {
        val finished = waiting.copy(
            body = "Claude — Done · 3 files changed",
            actions = listOf(AgentAnswerAction.Reply),
            summary = "Shall I commit it?"
        )
        val item = WatchItems.items(listOf(shown(finished))).single()

        assertEquals(WatchKind.Finished, item.kind)
        assertEquals("Shall I commit it?", item.headline)
        assertEquals(listOf("3 files changed"), item.details)
        val reply = item.buttons.single()
        assertEquals("reply", reply.id)
        assertEquals("Reply…", reply.placeholder)
        assertEquals(WatchSuggestions.reply, reply.suggestions)
    }

    @Test
    fun anAutomationsQuestionIsItsTextWithItsOwnButtons() {
        val asking = waiting.copy(
            body = "Nightly — Waiting for your answer",
            target = "automation",
            terminalId = null,
            automationId = "nightly",
            terminal = "Nightly",
            ask = PushAsk(
                id = "a1",
                question = "go",
                kind = PushAsk.Kind.Confirm,
                text = "Ship it?"
            )
        )
        val item = WatchItems.items(listOf(shown(asking))).single()

        assertEquals(WatchKind.Question, item.kind)
        assertEquals("Ship it?", item.headline)
        assertEquals(listOf("ask:yes", "ask:no"), item.buttons.map { it.id })
        assertEquals(listOf("Yes", "No"), item.buttons.map { it.title })
    }

    @Test
    fun promptsComeFirstNewestFirstAndAlertsWithoutButtonsAreLeftOut() {
        val finished = waiting.copy(actions = listOf(AgentAnswerAction.Reply), summary = "Done")
        val items = WatchItems.items(
            listOf(
                shown(finished, id = "new-finished", date = 5_000),
                shown(prompt, id = "old-prompt", date = 1_000),
                shown(prompt, id = "new-prompt", date = 3_000),
                shown(waiting, id = "no-buttons", date = 9_000)
            )
        )

        assertEquals(listOf("new-prompt", "old-prompt", "new-finished"), items.map { it.id })
    }

    @Test
    fun anEmptyQuestionStillSaysItWaits() {
        val bare = waiting.copy(body = "Claude — ", actions = listOf(AgentAnswerAction.Reply))
        assertEquals("Waiting for you", WatchItems.items(listOf(shown(bare))).single().headline)
    }
}
