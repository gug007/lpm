package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationLimitMove
import cx.lpm.mobile.core.model.ConversationNoticeKind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ConversationLimitUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val term = TerminalInfo(
        id = "t",
        label = "Claude",
        project = "p",
        cols = 80,
        rows = 24,
        remote = false,
        pinned = false,
        emoji = "",
        cli = "claude",
        canSwitchAccount = true,
        claudeAccount = "default"
    )

    private fun error(text: String) =
        ConversationItem("e", Kind.Notice(text, ConversationNoticeKind.Error))

    private fun stop(continues: LimitStop.Continues? = null) = LimitStop(
        kind = "limit",
        account = "default",
        accountLabel = "Main login",
        window = "weekly",
        model = null,
        resetsAt = 0,
        offer = null,
        firstFree = null,
        continueAt = System.currentTimeMillis() + 3 * 3_600_000,
        continues = continues
    )

    private fun show(
        item: ConversationItem,
        move: ConversationLimitMove?,
        stop: LimitStop? = null
    ) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationScreen(
                state = ConversationUiState(
                    items = listOf(item),
                    rows = ConversationRow.rows(listOf(item)),
                    loaded = true
                ),
                background = Color.Black,
                actions = ConversationActions(
                    onSend = {
                        events += "send $it"
                        true
                    },
                    onShowTerminal = { events += "terminal" },
                    limitMove = { move },
                    onMoveAccount = {
                        events += "move ${it.account}"
                        true
                    },
                    limitStop = { stop },
                    onContinueAtReset = { events += "continue" },
                    onCancelContinue = { events += "cancel ${it.id}" },
                    onLimitCard = { events += "read" },
                    accountChoices = {
                        ContextMenuItem(title = "Spare", onClick = { events += "pick" })
                    }
                )
            )
        }
    }

    @Test
    fun `a usage limit offers the account with room in place of trying again`() {
        val offer = ConversationLimitMove.Offer("work", "Work")
        show(
            error("You've hit your weekly limit · resets 5am (Asia/Yerevan)"),
            ConversationLimitMove(term, offer)
        )
        compose.onNodeWithText("Try Again").assertDoesNotExist()
        compose.onNodeWithText("Continue on Work").performClick()
        compose.onNodeWithText("Other Account").performClick()
        compose.onNodeWithText("Spare").performClick()
        compose.onNodeWithText("Show Terminal").performClick()
        assertEquals(listOf("read", "move work", "pick", "terminal"), events)
    }

    @Test
    fun `the card is as tall as the actions that wrap`() {
        val offer = ConversationLimitMove.Offer("work", "Work")
        show(
            error("You've hit your weekly limit · resets 5am (Asia/Yerevan)"),
            ConversationLimitMove(term, offer),
            stop()
        )
        compose.onNodeWithText("Show Terminal").assertIsDisplayed()
    }

    @Test
    fun `with no account to offer it tries again, another still a pick away`() {
        show(error("Claude usage limit reached"), ConversationLimitMove(term, null))
        compose.onNodeWithText("Other Account").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        assertEquals(listOf("read", "send continue"), events)
    }

    @Test
    fun `a limit says which one it is and when it resets, not what the API said`() {
        show(error("You've hit your weekly Opus limit · resets Jan 2, 2020 5am (UTC)"), null)
        compose.onNodeWithText("Opus limit reached").assertExists()
        compose.onNodeWithText("The limit reset", substring = true).assertExists()
        compose.onNodeWithText("stopped before it was done.", substring = true).assertExists()
        compose.onNodeWithText("You've hit", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Request failed").assertDoesNotExist()
    }

    @Test
    fun `one with no reset to read keeps its own words`() {
        show(error("Claude usage limit reached"), null)
        compose.onNodeWithText("Usage limit reached").assertExists()
        compose.onNodeWithText("Claude usage limit reached").assertExists()
    }

    @Test
    fun `beside the account with room it can go on by itself at the reset`() {
        val offer = ConversationLimitMove.Offer("work", "Work")
        show(error("You've hit your weekly limit"), ConversationLimitMove(term, offer), stop())
        compose.onNode(hasText("Continue ", substring = true) and !hasText("Continue on Work"))
            .performClick()
        assertEquals(listOf("read", "continue"), events)
    }

    @Test
    fun `once set it says when, and can be taken back`() {
        val offer = ConversationLimitMove.Offer("work", "Work")
        val set = LimitStop.Continues("q1", System.currentTimeMillis() + 3_600_000)
        show(error("You've hit your weekly limit"), ConversationLimitMove(term, offer), stop(set))
        compose.onNodeWithText("Continues ", substring = true).assertExists()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("read", "cancel q1"), events)
    }

    @Test
    fun `with no account to go on with, the limit bar keeps that offer`() {
        show(error("You've hit your weekly limit"), ConversationLimitMove(term, null), stop())
        compose.onNodeWithText("Continue ", substring = true).assertDoesNotExist()
    }

    @Test
    fun `any other failure only tries again`() {
        show(
            error("API Error: 529 Overloaded"),
            ConversationLimitMove(term, ConversationLimitMove.Offer("work", "Work"))
        )
        compose.onNodeWithText("Continue on Work").assertDoesNotExist()
        compose.onNodeWithText("Other Account").assertDoesNotExist()
        compose.onNodeWithText("Try Again").assertExists()
        assertEquals(emptyList<String>(), events)
    }
}
