package cx.lpm.mobile.core.designsystem.component

import cx.lpm.mobile.core.designsystem.component.MarkdownBlock.Kind
import org.junit.Assert.assertEquals
import org.junit.Test

class MarkdownBlockTest {
    private fun kinds(source: String) = MarkdownBlock.parse(source).map { it.kind to it.text }

    @Test
    fun headingsParagraphsAndRules() {
        assertEquals(
            listOf(
                Kind.Heading(1) to "Summary",
                Kind.Paragraph to "First line\nsecond line",
                Kind.Rule to "",
                Kind.Heading(3) to "Next",
                Kind.Paragraph to "#hashtag stays text"
            ),
            kinds("# Summary\nFirst line\n  second line\n\n---\n### Next\n#hashtag stays text")
        )
    }

    @Test
    fun listsKeepTheirMarkersAndDepth() {
        assertEquals(
            listOf(
                Kind.ListItem("•", 0) to "one",
                Kind.ListItem("•", 1) to "nested",
                Kind.ListItem("12.", 0) to "twelfth",
                Kind.Paragraph to "-not a bullet"
            ),
            kinds("- one\n  * nested\n12. twelfth\n-not a bullet")
        )
    }

    @Test
    fun anIndentedLineGoesOnWithItsItem() {
        assertEquals(
            listOf(
                Kind.ListItem("1.", 0) to "**Add tests**\nCover the parser\nand the empty case.",
                Kind.ListItem("2.", 0) to "Docs",
                Kind.ListItem("•", 1) to "One\nmore"
            ),
            kinds(
                "1. **Add tests**\n   Cover the parser\n   and the empty case.\n" +
                    "2. Docs\n   - One\n     more"
            )
        )
        assertEquals(
            listOf(Kind.ListItem("•", 0) to "One", Kind.Paragraph to "Two"),
            kinds("- One\nTwo")
        )
    }

    @Test
    fun anIndentedParagraphBelowABlankLineGoesOnWithItsItem() {
        assertEquals(
            listOf(
                Kind.ListItem("1.", 0) to "One\n\nMore.\n\nStill.",
                Kind.ListItem("2.", 0) to "Two",
                Kind.Paragraph to "Short of it.",
                Kind.Paragraph to "After."
            ),
            kinds("1. One\n\n   More.\n\n   Still.\n2. Two\n\n  Short of it.\n\nAfter.")
        )
        assertEquals(
            listOf(
                Kind.ListItem("•", 0) to "One",
                Kind.ListItem("•", 1) to "In it",
                Kind.Paragraph to "Of the first."
            ),
            kinds("- One\n  - In it\n\n  Of the first.")
        )
    }

    @Test
    fun aTableUnderAnItemIsStillATable() {
        val blocks = MarkdownBlock.parse("- Pages\n  | A | B |\n  |---|---|\n  | 1 | 2 |")
        assertEquals(listOf("Pages", "| A | B |\n|---|---|\n| 1 | 2 |"), blocks.map { it.text })
        assertEquals(true, blocks[1].kind is Kind.Table)
    }

    @Test
    fun aFenceInAListLosesTheListsSpaces() {
        assertEquals(
            listOf("Create it:", "def a():\n    return 1\n\nprint(a())", "Run it."),
            kinds(
                "1. Create it:\n\n   ```python\n   def a():\n       return 1\n\n" +
                    "   print(a())\n   ```\n2. Run it."
            ).map { it.second }
        )
        assertEquals(
            "one\n  two\nthree",
            kinds("  ```\n one\n    two\nthree\n  ```").single().second
        )
    }

    @Test
    fun fencesSwallowEverythingUpToTheirClose() {
        val blocks = MarkdownBlock.parse(
            "Before\n```kotlin\n# not a heading\n\n- nor a list\n```\nAfter"
        )
        assertEquals(
            listOf(
                Kind.Paragraph to "Before",
                Kind.Code(wraps = false, language = "kotlin") to "# not a heading\n\n- nor a list",
                Kind.Paragraph to "After"
            ),
            blocks.map { it.kind to it.text }
        )
        assertEquals(listOf(0, 1, 2), blocks.map { it.id })
        assertEquals(Kind.Code(wraps = true) to "left open", kinds("~~~\nleft open").single())
    }

    @Test
    fun aLongerFenceHoldsFencesOfItsOwn() {
        val readme = "# Shop\n\n```sh\nnpm ci\n```\n\nOpen port 5199."
        assertEquals(
            listOf(
                Kind.Paragraph to "Here it is:",
                Kind.Code(wraps = true, language = "md") to readme,
                Kind.Paragraph to "Save it."
            ),
            kinds("Here it is:\n````md\n$readme\n````\nSave it.")
        )
        assertEquals(
            listOf(Kind.Code(wraps = false, language = "py") to "\"\"\"\n```\n\"\"\""),
            kinds("~~~py\n\"\"\"\n```\n\"\"\"\n~~~")
        )
    }

    @Test
    fun codeInBackticksThatOpensALineIsNoFence() {
        assertEquals(
            listOf(Kind.Paragraph to "```npm ci``` installs it.", Kind.Paragraph to "Then run."),
            kinds("```npm ci``` installs it.\n\nThen run.")
        )
    }

    @Test
    fun aFenceOfWordsWrapsAndCodeKeepsItsLines() {
        assertEquals(
            Kind.Code(wraps = true),
            kinds("```\nSorry for the slow reply.\n```").single().first
        )
        assertEquals(
            Kind.Code(wraps = true, language = "text"),
            kinds("``` text\nSorry.\n```").single().first
        )
        assertEquals(
            Kind.Code(wraps = false, language = "ts"),
            kinds("```ts\nconst a = 1\n```").single().first
        )
    }

    @Test
    fun aShellBlockGivesItsCommandsWithoutPromptsOrOutput() {
        assertEquals(true, ShellCommand.isShell("Bash"))
        assertEquals(false, ShellCommand.isShell("ts"))
        assertEquals("cd web\nnpm install", ShellCommand.commands("cd web\nnpm install\n"))
        val session =
            "$ git status\nOn branch main\n$ docker run \\\n    -p 80:80 nginx\nUnable to find image"
        assertEquals(
            "git status\ndocker run \\\n    -p 80:80 nginx",
            ShellCommand.commands(session)
        )
    }
}
