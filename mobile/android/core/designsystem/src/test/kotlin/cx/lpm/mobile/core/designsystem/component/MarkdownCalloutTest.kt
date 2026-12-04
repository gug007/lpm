package cx.lpm.mobile.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * The desktop's remarkCallouts.test.tsx, remarkFollowUps' cases in
 * ConversationMarkdown.test.tsx and codeBlockInfo.test.ts.
 */
class MarkdownCalloutTest {
    private fun callouts(text: String, labels: Boolean = false) =
        MarkdownBlock.parse(text, labels).mapNotNull { block ->
            (block.kind as? MarkdownBlock.Kind.Callout)?.let { "${it.kind.label}: ${block.text}" }
        }

    @Test
    fun gitHubsAlertsAreCalloutsTheirMarkerGone() {
        assertEquals(
            listOf("Warning: This drops the `sessions` table.", "Tip: Run it twice."),
            callouts(
                "> [!WARNING]\n> This drops the `sessions` table.\n\n> [!TIP]\n>\n> Run it twice."
            )
        )
        assertEquals(
            listOf("Caution: **Data loss**\nEveryone is signed out."),
            callouts("> [!CAUTION] Data loss\n> Everyone is signed out.")
        )
    }

    @Test
    fun aPlainQuoteStaysAsItWas() {
        val blocks = MarkdownBlock.parse("Before\n> Quoted words.")
        assertEquals(1, blocks.size)
        assertEquals("Before\n> Quoted words.", blocks[0].text)
    }

    @Test
    fun anAgentsParagraphOpeningWithAKindsNameIsACalloutOnlyWhereAsked() {
        val text = listOf(
            "**Warning:** this drops it.",
            "Note: the helper is unused.",
            "**Danger**: production.",
            "⚠️ Careful here.",
            "Note that this stays.",
            "- Note: in a list"
        ).joinToString("\n\n")
        assertEquals(
            listOf(
                "Warning: This drops it.",
                "Note: The helper is unused.",
                "Caution: Production.",
                "Warning: Careful here."
            ),
            callouts(text, labels = true)
        )
        assertEquals(emptyList<String>(), callouts("Warning: this stays a paragraph."))
    }

    private fun followUps(text: String): List<String> {
        val blocks = MarkdownBlock.parse(text)
        val items = MarkdownFollowUps.items(blocks)
        return blocks.mapNotNull { items[it.id] }
    }

    @Test
    fun offersToAskForEachNextStepAReplyEndsOn() {
        assertEquals(
            listOf("Add a test for `refresh()`", "Run the e2e suite"),
            followUps(
                "Done.\n\nNext steps you could take:\n\n- Add a test for `refresh()`\n- Run the **e2e** suite"
            )
        )
        assertEquals(
            listOf("Split the module", "Rename it"),
            followUps("Done.\n\n- Split the module\n- Rename it\n\nWant me to do either?")
        )
    }

    @Test
    fun leavesAListOfWhatWasDoneAndAListMidReply() {
        assertEquals(emptyList<String>(), followUps("Changed:\n\n- auth.ts\n- session.ts"))
        assertEquals(emptyList<String>(), followUps("Next steps:\n\n- One\n\nThat's all for now."))
        assertEquals(emptyList<String>(), followUps("Next steps:\n\n- One\n  - nested"))
    }

    @Test
    fun aFenceNamesTheFileItShowsOnItsLanguageInItsPlaceOrAfterIt() {
        assertEquals("ts", MarkdownCodeInfo.of("```ts:src/auth.ts:40").language)
        assertEquals(
            CodeFile("src/auth.ts", 40, 0),
            MarkdownCodeInfo.of("```ts:src/auth.ts:40").file
        )
        assertEquals("ts", MarkdownCodeInfo.of("```src/auth.ts").language)
        assertEquals("src/auth.ts", MarkdownCodeInfo.of("```ts title=\"src/auth.ts\"").file?.raw)
        assertEquals(
            CodeFile("src/main.rs", 12, 0),
            MarkdownCodeInfo.of("```rust src/main.rs#L12").file
        )
        assertNull(MarkdownCodeInfo.of("```shell-session with words").file)
        assertEquals("", MarkdownCodeInfo.of("```").language)
    }

    @Test
    fun aFenceKeepsTheLanguageItNamesAndNoFile() {
        val blocks = MarkdownBlock.parse("Run:\n\n```console\n$ npm test\n```\n\n```\nThanks!\n```")
        assertEquals(MarkdownBlock.Kind.Code(wraps = false, language = "console"), blocks[1].kind)
        assertEquals(MarkdownBlock.Kind.Code(wraps = true, language = ""), blocks[2].kind)
    }
}
