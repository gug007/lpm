package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** iOS `PromptPiecesTests`. */
class PromptPiecesTest {
    private fun shape(text: String): List<String> = PromptPieces.of(text).map { piece ->
        when (piece) {
            is PromptPiece.Text -> "text:${piece.text}"

            is PromptPiece.Command -> "command:${piece.name}"

            is PromptPiece.Mention -> "mention(${kind(piece.chip)}):${piece.chip.label}"

            is PromptPiece.Code -> "code(${piece.language}):${piece.code}"

            is PromptPiece.Quote -> "quote:${piece.text}"

            is PromptPiece.Block ->
                "block(${kind(piece.chip)}):${piece.chip.label} ${piece.chip.detail.orEmpty()}"
        }
    }

    private fun kind(chip: PromptChip) = chip.kind.name.lowercase()

    private fun obj(json: String) = Json.parseToJsonElement(json).jsonObject

    @Test
    fun `a prompt cut inside a block closes it`() {
        val logs = "Fix it\napi service logs:\n````\n> next build\n```\nType err"
        assertEquals("$logs\n````", PromptPieces.closeCut("$logs…"))
        assertEquals(
            listOf("text:Fix it", "block(service):api logs · 3 lines"),
            shape(PromptPieces.closeCut("$logs…").orEmpty())
        )
        assertNull(PromptPieces.closeCut("```\na\n```\nand then the wor…"))
        assertNull(PromptPieces.closeCut("Only words…"))
    }

    @Test
    fun `plain words stay as they are`() {
        assertEquals(
            listOf("text:Rename useKept\nand update the tests"),
            shape("Rename useKept\nand update the tests")
        )
    }

    @Test
    fun `fenced code comes out with its language`() {
        assertEquals(
            listOf("text:Why does this throw?", "code(ts):const a = b!.c;", "text:Thanks"),
            shape("Why does this throw?\n```ts\nconst a = b!.c;\n```\nThanks")
        )
        assertEquals(listOf("text:see\n```ts\nconst a"), shape("see\n```ts\nconst a"))
    }

    @Test
    fun `captured blocks fold back into chips`() {
        val logs = "api service logs:\n````\n> next build\n```\nType error\n````\n"
        assertEquals(
            listOf("text:Fix the failing build", "block(service):api logs · 3 lines"),
            shape("Fix the failing build\n$logs")
        )
        val command = "Fix this\nLast terminal command (exit code 1):\n" +
            "```\n$ npm run build\nType error\n```\n"
        assertEquals(
            listOf("text:Fix this", "block(terminal):npm run build failed · 2 lines"),
            shape(command)
        )
        assertEquals(
            listOf("block(terminal):sleep 9 stopped · 1 line"),
            shape("Last terminal command (exit code 130):\n```\n$ sleep 9\n```")
        )
        assertEquals(
            listOf("text:Review", "block(diff):Changes on this branch 3 files"),
            shape("Review\nChanges on this branch since origin/main (3 files):\n```diff\n+a\n```")
        )
        val issue = "Look at Issue #182:\n```\n#182 Mention picker cuts paths\n" +
            "https://github.com/acme/atlas/issues/182\n```"
        assertEquals(
            listOf("text:Look at ", "block(issue):#182 Mention picker cuts paths"),
            shape(issue)
        )
        val chip = (PromptPieces.of(issue).last() as PromptPiece.Block).chip
        assertTrue(chip.sent.startsWith("Issue #182:\n```"))
    }

    @Test
    fun `quoted lines read as a quote`() {
        assertEquals(
            listOf(
                "quote:The migration drops the table\nbefore it copies the rows",
                "text:Is that safe?"
            ),
            shape("> The migration drops the table\n> before it copies the rows\n\nIs that safe?")
        )
    }

    @Test
    fun `a leading slash command is a pill, not a path`() {
        assertEquals(
            listOf("command:/lpm-memory", "text: auth-refactor"),
            shape("/lpm-memory auth-refactor")
        )
        assertEquals(listOf("command:/figma:figma-use"), shape("/figma:figma-use"))
        assertEquals(listOf("text:/Users/me/app is slow"), shape("/Users/me/app is slow"))
    }

    @Test
    fun `mentions outside code are chips`() {
        assertEquals(
            listOf(
                "text:Make ",
                "mention(folder):api",
                "text: match ",
                "mention(file):a.ts",
                "text:."
            ),
            shape("Make @/Users/me/api match @/Users/me/web/src/a.ts.")
        )
        assertEquals(listOf("code():cd @/Users/me/api"), shape("```\ncd @/Users/me/api\n```"))
        assertEquals(listOf("text:mail me@/x"), shape("mail me@/x"))
    }

    @Test
    fun `a prompt reads where it came from`() {
        val item = ConversationItem.parse(
            obj(
                """{"id":"p","kind":"prompt","text":"go",""" +
                    """"origin":{"via":"automation","name":"nightly"}}"""
            )
        )
        assertEquals("Automation · nightly", item?.origin?.label)
        val later = PromptOrigin.parse(obj("""{"via":"later","name":"done"}"""))
        assertEquals("Sent when done", later?.label)
        assertNull(PromptOrigin.parse(obj("""{"via":"fax"}""")))
    }
}
