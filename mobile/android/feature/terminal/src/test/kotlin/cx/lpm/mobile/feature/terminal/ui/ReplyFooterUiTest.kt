package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationReplyMeta
import cx.lpm.mobile.core.model.ConversationTurnStats
import cx.lpm.mobile.core.model.ReplyFooter
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAnswer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Customize Footer: the buttons and details under a turn's reply. */
@RunWith(RobolectricTestRunner::class)
class ReplyFooterUiTest {
    @get:Rule
    val compose = createComposeRule()

    private var footer by mutableStateOf(ReplyFooter())
    private var readMark by mutableStateOf<SessionReadMark?>(null)
    private val marked = mutableListOf<Boolean>()

    private val undone = mutableListOf<Boolean>()

    private var meta = ConversationReplyMeta(
        ConversationTurnStats.parse(
            Json.parseToJsonElement("""{"model":"claude-opus-5-5","effort":"xhigh"}""").jsonObject
        ),
        null
    )

    private fun show() = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationAnswer(
                text = "Done.",
                links = ConversationFileLinks(emptyList()),
                onOpenPath = {},
                onCompose = {},
                actions = ConversationActions(
                    replyFooter = { footer },
                    onReplyFooter = { footer = it },
                    onMarkRead = { marked += it },
                    onUndoTurn = { _, held -> undone += held }
                ),
                reply = true,
                meta = meta,
                readMark = readMark
            )
        }
    }

    private fun switch(label: String) =
        compose.onNode(hasContentDescription(label) and isToggleable())

    @Test
    fun `a button left out of the row moves into More`() {
        footer = ReplyFooter().with(ReplyFooterItem.COPY, shown = false)
            .with(ReplyFooterItem.EFFORT, shown = false)
        show()
        compose.onNodeWithContentDescription("Copy").assertDoesNotExist()
        compose.onNodeWithText("Opus 5.5").assertExists()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Copy").assertExists()
        compose.onNodeWithText("Quote in Reply").assertDoesNotExist()
        compose.onNodeWithText("Customize Footer…").assertExists()
    }

    @Test
    fun `the sheet switches items for every reply and resets`() {
        show()
        compose.onNodeWithText("Opus 5.5 · Extra High").assertExists()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Customize Footer…").performClick()
        compose.onNodeWithText("Reply Footer").assertExists()
        compose.onNodeWithText("Always Shown").assertExists()
        compose.onNodeWithText("Read Aloud").assertDoesNotExist()
        compose.onNodeWithText("Extra High").assertExists()
        compose.onNodeWithText("Reset to Default").assertIsNotEnabled()
        switch("Tokens").assertIsOff()
        switch("Reasoning Level").assertIsOn().performScrollTo().performClick()
        assertEquals("""{"effort":false}""", footer.raw)
        compose.onNodeWithText("Opus 5.5 · Extra High").assertDoesNotExist()
        compose.onNodeWithText(
            "Reset to Default"
        ).assertIsEnabled().performScrollTo().performClick()
        assertEquals("", footer.raw)
    }

    @Test
    fun `Undo comes right after the files it takes back, and in full without them`() {
        meta = meta.copy(
            changes = ConversationChanges(
                listOf(ConversationChanges.File("/app/src/a.ts", "a.ts", 30, 4))
            ),
            undo = TurnUndo("c1", "Fix the header")
        )
        show()
        val files = compose.onNodeWithContentDescription("1 file", substring = true)
        val undo = compose.onNodeWithContentDescription("Undo this turn")
        val model = compose.onNodeWithText("Opus 5.5 · Extra High", useUnmergedTree = true)
        assertTrue(files.left() < undo.left() && undo.left() < model.left())
        undo.performClick()
        assertEquals(listOf(false), undone)
        ReplyFooterItem.entries.forEach { footer = footer.with(it, shown = false) }
        compose.waitForIdle()
        files.assertDoesNotExist()
        undo.assertExists()
    }

    private fun SemanticsNodeInteraction.left() = fetchSemanticsNode().boundsInRoot.left

    @Test
    fun `an unread session is marked read on its reply's line, with undo in its place`() {
        readMark = SessionReadMark.Unread
        show()
        compose.onNodeWithContentDescription("Copy").assertExists()
        compose.onNodeWithText("Opus 5.5 · Extra High").assertExists()
        compose.onNodeWithText("Mark as Read").performClick()
        readMark = SessionReadMark.Read(undo = true)
        compose.onNodeWithText("Mark as Read").assertDoesNotExist()
        compose.onNodeWithText("Read").assertExists()
        compose.onNodeWithText("Undo").performClick()
        assertEquals(listOf(true, false), marked)
        readMark = SessionReadMark.Read(undo = false)
        compose.onNodeWithText("Undo").assertDoesNotExist()
    }
}
