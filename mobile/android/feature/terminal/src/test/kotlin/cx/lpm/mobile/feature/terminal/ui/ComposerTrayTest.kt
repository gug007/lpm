package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.ClosedPrompt
import cx.lpm.mobile.feature.terminal.composer.ComposerNoticeActions
import cx.lpm.mobile.feature.terminal.composer.ComposerNotices
import cx.lpm.mobile.feature.terminal.composer.ComposerPlusMenu
import cx.lpm.mobile.feature.terminal.composer.ComposerRestore
import cx.lpm.mobile.feature.terminal.composer.ComposerState
import cx.lpm.mobile.feature.terminal.composer.ComposerTab
import cx.lpm.mobile.feature.terminal.composer.ComposerUiState
import cx.lpm.mobile.feature.terminal.composer.PlusMenuActions
import cx.lpm.mobile.feature.terminal.composer.TodoNotice
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ComposerTrayTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun tray(clipboardImage: Boolean = false, camera: Boolean = true) {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ComposerPlusMenu(
                    actions = PlusMenuActions(
                        onRewrite = { events += "rewrite" },
                        onPhotoLibrary = { events += "photos" },
                        onTakePhoto = if (camera) {
                            { events += "camera" }
                        } else {
                            null
                        },
                        onChooseFiles = { events += "files" },
                        onPasteImage = { events += "paste" },
                        onMemory = { events += "memory" },
                        onNewPrompt = { events += "new" },
                        onHistory = { events += "history" }
                    ),
                    canRewrite = true,
                    enabled = true,
                    hasText = true,
                    hasClipboardImage = { clipboardImage }
                )
            }
        }
        compose.onNodeWithContentDescription("Add", useUnmergedTree = true).performClick()
    }

    private fun notices(state: ComposerUiState) {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ComposerNotices(
                    state = state,
                    actions = ComposerNoticeActions(
                        onDismissWarning = { events += "dismiss-warning" },
                        onDismissCommandNotice = { events += "dismiss-command" },
                        onDismissIssueError = { events += "dismiss-issue" },
                        onDismissQueueError = { events += "dismiss-queue" },
                        onDismissRewriteError = { events += "dismiss-rewrite" },
                        onDismissUploadError = { events += "dismiss-upload" },
                        onDismissRestore = { events += "dismiss-restore" },
                        onDismissSlowLink = { events += "dismiss-slow" },
                        onDismissAskProblem = { events += "dismiss-ask" },
                        onDismissStayed = { events += "dismiss-stayed" },
                        onForgetClosed = { events += "forget-closed" },
                        onReopenClosed = { events += "reopen-closed" },
                        onDismissTodo = { events += "dismiss-todo" },
                        onOpenTodos = { events += "todos" },
                        onOpenDrafts = { events += "drafts" },
                        onRestore = { events += "restore:${it.text}" }
                    )
                )
            }
        }
    }

    @Test
    fun `attaching leads the tray as tiles, with the rest below`() {
        tray()
        listOf("Photos", "Camera", "Files", "Rewrite with AI", "Memory", "New prompt", "History")
            .forEach { compose.onNodeWithText(it).assertExists() }
        compose.onNodeWithText("Find in Terminal").assertDoesNotExist()
        compose.onNodeWithText("Paste Image").assertDoesNotExist()
        compose.onNodeWithText("Files").performClick()
        assertEquals(listOf("files"), events)
    }

    @Test
    fun `a phone without a camera loses that tile only`() {
        tray(camera = false)
        compose.onNodeWithText("Camera").assertDoesNotExist()
        compose.onNodeWithText("Photos").assertExists()
    }

    @Test
    fun `a copied image adds Paste Image`() {
        tray(clipboardImage = true)
        compose.onNodeWithText("Paste Image").performClick()
        assertEquals(listOf("paste"), events)
    }

    @Test
    fun `words kept as a to-do say where and open the list`() {
        val saved = ComposerState(todoNotice = TodoNotice.Saved("Storefront"))
        notices(ComposerUiState(composer = saved))
        compose.onNodeWithText("Saved to Storefront's to-dos").assertExists()
        compose.onNodeWithText("Open").performClick()
        assertEquals(listOf("dismiss-todo", "todos"), events)
    }

    @Test
    fun `words that couldn't be kept only say why`() {
        notices(ComposerUiState(composer = ComposerState(todoNotice = TodoNotice.Offline)))
        compose.onNodeWithText("Couldn't save the to-do. Lost the connection to the Mac.")
            .assertExists()
        compose.onNodeWithText("Open").assertDoesNotExist()
    }

    @Test
    fun `a saved draft offers Open Drafts`() {
        notices(ComposerUiState(sendWarning = R.string.composer_saved_to_drafts))
        compose.onNodeWithText("Saved to your drafts").assertExists()
        compose.onNodeWithText("Open Drafts").performClick()
        assertEquals(listOf("dismiss-warning", "drafts"), events)
    }

    @Test
    fun `a closed prompt says which and comes back with Undo alone`() {
        val closed = ClosedPrompt(ComposerTab(text = "Fix the cart"), 0)
        notices(ComposerUiState(composer = ComposerState(closed = closed)))
        compose.onNodeWithText("Prompt closed").assertExists()
        compose.onNodeWithText("“Fix the cart”").assertExists()
        compose.onNodeWithText("Undo").performClick()
        assertEquals(listOf("reopen-closed"), events)
    }

    @Test
    fun `a History pick after the draft offers Undo, which restores the draft`() {
        notices(ComposerUiState(restore = ComposerRestore(tab = "t1", text = "echo hello")))
        compose.onNodeWithText("Added after your draft").assertExists()
        compose.onNodeWithText("Undo").performClick()
        assertEquals(listOf("dismiss-restore", "restore:echo hello"), events)
    }

    @Test
    fun `a send problem says so with no button, and a tap clears it`() {
        notices(ComposerUiState(sendWarning = R.string.composer_still_uploading))
        compose.onNodeWithText("Open Drafts").assertDoesNotExist()
        compose.onNodeWithText("Still uploading", substring = true).performClick()
        assertEquals(listOf("dismiss-warning"), events)
    }

    @Test
    fun `an issue that couldn't be read says so`() {
        notices(ComposerUiState(issueError = "There's no issue #9 in this repository."))
        compose.onNodeWithText("There's no issue #9 in this repository.").performClick()
        assertEquals(listOf("dismiss-issue"), events)
    }

    @Test
    fun `a prompt the Mac wouldn't queue says why`() {
        notices(ComposerUiState(queueError = "That tab isn't open on the Mac any more."))
        compose.onNodeWithText("That tab isn't open on the Mac any more.").performClick()
        assertEquals(listOf("dismiss-queue"), events)
    }

    @Test
    fun `a failed rewrite shows in the toast`() {
        val failed = ComposerState(transformError = "The rewrite timed out. Try again.")
        notices(ComposerUiState(composer = failed))
        compose.onNodeWithText("The rewrite timed out. Try again.").assertExists()
    }

    @Test
    fun `a slow link says so once, and either way out marks it said`() {
        notices(ComposerUiState(slowLinkMs = 640))
        compose.onNodeWithText(
            "Slow link, 640 ms. Typing in the terminal may lag. The message field sends whole lines."
        ).performClick()
        assertEquals(listOf("dismiss-slow"), events)
    }

    @Test
    fun `a slow link waits behind another notice`() {
        notices(
            ComposerUiState(
                issueError = "There's no issue #9 in this repository.",
                slowLinkMs = 640
            )
        )
        compose.onNodeWithText("Slow link", substring = true).assertDoesNotExist()
        compose.onNodeWithText("There's no issue #9 in this repository.").assertExists()
    }

    @Test
    fun `a toast leaves by itself`() {
        notices(ComposerUiState(sendWarning = R.string.composer_still_uploading))
        compose.mainClock.advanceTimeBy(5_000)
        assertEquals(emptyList<String>(), events)
        compose.mainClock.advanceTimeBy(1_100)
        assertEquals(listOf("dismiss-warning"), events)
    }
}
