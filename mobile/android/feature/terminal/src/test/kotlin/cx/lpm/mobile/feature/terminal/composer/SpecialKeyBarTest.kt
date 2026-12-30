package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.core.model.KeyBarKind
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.feature.terminal.keys.KeyBarSetup
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

// Wide enough that the arrows are on screen without scrolling the bar.
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w900dp-h400dp")
class SpecialKeyBarTest {
    @get:Rule
    val compose = createComposeRule()

    private val sent = mutableListOf<String>()
    private val replies = mutableListOf<String>()
    private val picked = mutableListOf<TerminalViewMode>()

    private val events = mutableListOf<String>()

    private fun show(
        mode: TerminalViewMode? = null,
        replying: Boolean = true,
        setup: KeyBarSetup = KeyBarSetup(),
        sendsNow: Boolean = false,
        ctrlHeld: Boolean = false
    ) {
        val onReply: ((String) -> Unit)? = if (replying) ({ replies += it }) else null
        compose.setContent {
            LpmTheme(darkTheme = true) {
                SpecialKeyBar(
                    onKey = { sent += it },
                    onHideKeyboard = {},
                    view = mode?.let {
                        TerminalViewChoice(it, onPick = { pick -> picked += pick })
                    },
                    onReply = onReply,
                    controls = KeyBarControls(
                        setup = setup,
                        sendsNow = sendsNow,
                        ctrlHeld = ctrlHeld,
                        onCtrl = { events += "ctrl" },
                        onCommand = { events += "run $it" },
                        onEditKeys = { events += "edit" }
                    )
                )
            }
        }
    }

    @Test
    fun `while the agent asks the chat's bar offers no replies`() {
        show(TerminalViewMode.Conversation, replying = false)
        compose.onNodeWithContentDescription("Control C").assertExists()
        compose.onNodeWithText("No").assertDoesNotExist()
    }

    @Test
    fun `an agent tab's bar starts with the view it switches to`() {
        show(TerminalViewMode.Terminal)
        compose.onNodeWithText("Chat").performClick()
        assertEquals(listOf(TerminalViewMode.Conversation), picked)
    }

    @Test
    fun `in the chat the bar keeps esc and Control C, then offers replies`() {
        show(TerminalViewMode.Conversation)
        compose.onNodeWithText("Terminal").performClick()
        compose.onNodeWithContentDescription("Escape").performClick()
        compose.onNodeWithContentDescription("Control C").performClick()
        compose.onNodeWithContentDescription("Tab").assertDoesNotExist()
        compose.onNodeWithContentDescription("Up").assertDoesNotExist()
        listOf("Yes", "No", "Continue").forEach { compose.onNodeWithText(it).performClick() }
        assertEquals(listOf(TerminalViewMode.Terminal), picked)
        assertEquals(listOf(KeyBarKind.Esc.sequence, KeyBarKind.CtrlC.sequence), sent)
        assertEquals(listOf("Yes", "No", "Continue"), replies)
    }

    @Test
    fun `every key has a spoken name and Shift Tab sends a back-tab`() {
        show()
        listOf("Escape", "Tab", "Shift Tab", "Control C", "Return").forEach {
            compose.onNodeWithContentDescription(it).performClick()
        }
        assertEquals(
            listOf(
                KeyBarKind.Esc.sequence,
                KeyBarKind.Tab.sequence,
                "\u001b[Z",
                KeyBarKind.CtrlC.sequence,
                KeyBarKind.Return.sequence
            ),
            sent
        )
    }

    @Test
    fun `Control Return shows only where it sends now`() {
        show(sendsNow = true)
        compose.onNodeWithContentDescription("Control Return").performClick()
        assertEquals(listOf(KeyBarKind.CtrlReturn.sequence), sent)
    }

    @Test
    fun `elsewhere the bar leaves Control Return out`() {
        show()
        compose.onNodeWithContentDescription("Return").assertExists()
        compose.onNodeWithContentDescription("Control Return").assertDoesNotExist()
    }

    @Test
    fun `a tap on an arrow sends it once`() {
        show()
        compose.onNodeWithContentDescription("Up").performTouchInput {
            down(center)
            up()
        }
        compose.waitForIdle()
        assertEquals(listOf(KeyBarKind.Up.sequence), sent)
    }

    @Test
    fun `a held arrow keeps sending until it is let go`() {
        show()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithContentDescription("Down").performTouchInput { down(center) }
        compose.mainClock.advanceTimeBy(300)
        assertTrue(sent.isEmpty())
        compose.mainClock.advanceTimeBy(500)
        val held = sent.size
        assertTrue("sent $held", held >= 3)
        assertTrue(sent.all { it == KeyBarKind.Down.sequence })
        compose.onNodeWithContentDescription("Down").performTouchInput { up() }
        compose.mainClock.advanceTimeBy(500)
        assertEquals("letting go sends nothing more", held, sent.size)
    }

    @Test
    fun `a tap after a hold the bar scrolled away still sends`() {
        show()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithContentDescription("Left").performTouchInput { down(center) }
        compose.mainClock.advanceTimeBy(600)
        compose.onNodeWithContentDescription("Left").performTouchInput { cancel() }
        compose.mainClock.advanceTimeBy(300)
        val afterHold = sent.size
        assertTrue("sent $afterHold", afterHold >= 1)
        compose.mainClock.autoAdvance = true
        compose.onNodeWithContentDescription("Left").performClick()
        compose.waitForIdle()
        assertEquals(afterHold + 1, sent.size)
    }

    @Test
    fun `the bar shows the reader's keys in their order, ctrl and commands with them`() {
        show(
            setup = KeyBarSetup(
                keys = listOf(
                    KeyBarKey.builtIn(KeyBarKind.Ctrl),
                    KeyBarKey.command("npm test"),
                    KeyBarKey.builtIn(KeyBarKind.Esc)
                )
            )
        )
        compose.onNodeWithContentDescription("Control").performClick()
        compose.onNodeWithContentDescription("npm test").performClick()
        compose.onNodeWithContentDescription("Escape").performClick()
        compose.onNodeWithContentDescription("Tab").assertDoesNotExist()
        assertEquals(listOf("ctrl", "run npm test"), events)
        assertEquals(listOf(KeyBarKind.Esc.sequence), sent)
    }

    @Test
    fun `held ctrl reads as selected, and holding a key offers Edit Keys`() {
        show(
            setup = KeyBarSetup(keys = listOf(KeyBarKey.builtIn(KeyBarKind.Ctrl))),
            ctrlHeld = true
        )
        compose.onNodeWithContentDescription("Control").assertIsSelected()
        compose.onNodeWithContentDescription("Control").performTouchInput { longClick() }
        compose.onNodeWithText("Edit Keys…").performClick()
        assertEquals(listOf("edit"), events)
    }

    @Test
    fun `the chat offers the reader's replies`() {
        show(TerminalViewMode.Conversation, setup = KeyBarSetup(replies = listOf("Run the tests")))
        compose.onNodeWithText("Yes").assertDoesNotExist()
        compose.onNodeWithText("Run the tests").performClick()
        assertEquals(listOf("Run the tests"), replies)
    }
}
