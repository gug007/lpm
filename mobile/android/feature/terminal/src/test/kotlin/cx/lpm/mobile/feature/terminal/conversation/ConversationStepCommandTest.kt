package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationTool
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What Copy Command takes from a step whose line says what its command is for. */
class ConversationStepCommandTest {
    private val item = ConversationItem(
        "e1",
        ConversationItem.Kind.Tool(
            ConversationTool(
                what = "run",
                verb = "Ran",
                subject = "Run the tests",
                code = false,
                path = "",
                added = null,
                removed = null,
                note = "",
                state = ConversationTool.State.Done
            )
        )
    )

    private fun parts(command: String, later: Int = 0) = listOf(
        ConversationPart("Command", ConversationPart.Style.Code, command, later = later),
        ConversationPart("Output", ConversationPart.Style.Code, "ok")
    )

    @Test
    fun `takes the command already here when it's whole`() = runTest {
        val actions = ConversationActions(
            detail = { ConversationDetail.Parts(parts("npm test")) },
            onLoadWhole = { _, _ -> error("asked again") }
        )
        assertEquals("npm test", actions.command(item))
    }

    @Test
    fun `reads all of it when it's cut or not here`() = runTest {
        val whole = "cd app && npm test\necho done"
        for (held in listOf(null, ConversationDetail.Parts(parts("cd app", later = 9)))) {
            val actions = ConversationActions(
                detail = { held },
                onLoadWhole = { _, _ -> parts(whole) }
            )
            assertEquals(whole, actions.command(item))
        }
    }

    @Test
    fun `takes the line's words only when the step shows no command`() = runTest {
        assertEquals(
            "Run the tests",
            ConversationActions(onLoadWhole = { _, _ -> emptyList() }).command(item)
        )
        assertNull(ConversationActions().command(item))
    }
}
