package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What the commit sheet's hook panel shows and what a Fix with … agent is told. */
class CommitHookFailureTest {
    private fun jsonObject(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private fun failure(output: String, summary: String? = null) =
        CommitHookFailure("pre-commit", summary, output, emptyList())

    @Test
    fun parseNeedsTheHooksName() {
        assertNull(CommitHookFailure.parse(null))
        assertNull(CommitHookFailure.parse(jsonObject("""{ "output": "x" }""")))
        assertEquals(
            CommitHookFailure("pre-commit", null, "x", listOf("a.ts"), root = "/repo"),
            CommitHookFailure.parse(
                jsonObject(
                    """{ "hook": "pre-commit", "summary": "", "output": "x",
                         "changed": ["a.ts"], "root": "/repo" }"""
                )
            )
        )
        assertEquals(
            "a list with anything but paths reads as none, as Swift's `as? [String]`",
            emptyList<String>(),
            CommitHookFailure.parse(jsonObject("""{ "hook": "h", "changed": ["a", 1] }"""))
                ?.changed
        )
    }

    private val lintStaged = """
        |[STARTED] eslint --fix
        |[FAILED] eslint --fix [FAILED]
        |[FAILED] *.ts — 2 files
        |✖ eslint --fix:
        |
        |/repo/src/lib/billing.ts
        |  12:7   error  'price' is never reassigned. Use 'const' instead  prefer-const
        |  31:14  error  Unexpected any. Specify a different type          no-explicit-any
        |
        |/repo/src/lib/error-page.ts
        |  8:1    error  Missing return type on function                   explicit-return
        |
        |✖ 3 problems (3 errors, 0 warnings)
        |
        |husky - pre-commit script failed (code 1)
    """.trimMargin()

    private fun shown(
        output: String,
        root: String = "/repo",
        files: List<String> = emptyList()
    ): List<String> = failure(output).copy(root = root, files = files).preview.map {
        if (it.file) "# ${it.text}" else it.text.trim().split("  ").first()
    }

    @Test
    fun eachErrorIsUnderItsFileWithoutWhatTheHeadlineSays() {
        assertEquals(
            listOf("# src/lib/billing.ts", "12:7", "31:14", "# src/lib/error-page.ts", "8:1"),
            shown(lintStaged)
        )
        assertEquals(15, failure(lintStaged).lineCount)
    }

    @Test
    fun fileLinesDontCountTowardTheSixItShows() {
        val output = (0..7).joinToString("\n\n") { "/repo/f$it.ts\n  $it:1  error  x" }
        val lines = failure(output).preview
        assertEquals(6, lines.count { !it.file })
        assertEquals(6, lines.count { it.file })
    }

    @Test
    fun aFileIsNamedInsideTheProjectWhereverTheHookRan() {
        val files = listOf("src/lib/billing.ts")
        fun name(path: String, root: String, files: List<String> = emptyList()) =
            shown("$path\n  1:1  error  x", root, files).first()
        assertEquals(
            "# src/lib/billing.ts",
            name("C:\\Repo\\src\\lib\\billing.ts", root = "c:\\repo")
        )
        assertEquals(
            "# src/lib/billing.ts",
            name("/home/dev/app/src/lib/billing.ts", root = "", files = files)
        )
        assertEquals(
            "# /elsewhere/other.ts",
            name("/elsewhere/other.ts", root = "/repo", files = files)
        )
        assertEquals("# src/lib/billing.ts", name("src/lib/billing.ts", root = "/repo"))
    }

    @Test
    fun linesThatNameTheirOwnFileStayAsTheyAre() {
        val tsc = "src/a.ts(4,7): error TS2322: nope\n\nFound 1 error in src/a.ts:4"
        assertEquals(
            listOf(CommitHookLine("src/a.ts(4,7): error TS2322: nope")),
            failure(tsc).preview
        )
    }

    @Test
    fun withNothingReportedThePreviewIsTheLastSixLines() {
        val output = (1..9).joinToString("\n") { "step $it" } + "\n\t\n"
        val f = failure(output)
        assertEquals((4..9).map { CommitHookLine("step $it") }, f.preview)
        assertEquals(11, f.lineCount)
        assertEquals(0, failure("").lineCount)
        assertEquals(emptyList<CommitHookLine>(), failure("").preview)
        assertEquals(
            "what failed included",
            listOf("✖ npm test:", "no luck"),
            shown("[STARTED] test\n✖ npm test:\nno luck")
        )
    }

    @Test
    fun theFindingsShownStopAtSix() {
        val output = (1..8).joinToString("\n") { "src/a.ts:$it:1 error" }
        assertEquals(
            (1..6).map { CommitHookLine("src/a.ts:$it:1 error") },
            failure(output).preview
        )
    }

    @Test
    fun thePromptNamesTheCommitWhatItPrintedAndTheFiles() {
        val f = failure("line one\nline two", summary = "eslint · 3 errors in src/a.ts")
        assertEquals(
            """
            I tried to commit with the message "feat: checkout", and the pre-commit hook stopped it. It found: eslint · 3 errors in src/a.ts. What it printed:

            ```
            line one
            line two
            ```

            Fix what it found, then commit the same files again with the same message. Let the hook run: don't skip it with --no-verify.

            Files in the commit:
            - src/a.ts
            - src/b.ts
            """.trimIndent(),
            f.prompt("  feat: checkout\n\nWith a body\n", listOf("src/a.ts", "src/b.ts"))
        )
    }

    @Test
    fun thePromptKeepsTheLastLinesAndListsThirtyFiles() {
        val output = (1..130).joinToString("\n") { "l$it" }
        val files = (1..32).map { "f$it.ts" }
        val prompt = failure(output).prompt("fix", files)
        val lines = prompt.split("\n")
        assertEquals(
            "I tried to commit with the message \"fix\", and the pre-commit hook stopped it. " +
                "What it printed:",
            lines[0]
        )
        assertEquals("l11", lines[3])
        assertEquals("l130", lines[122])
        assertEquals("- f30.ts", lines[lines.size - 2])
        assertEquals("- and 2 more", lines.last())
        assertEquals(
            "no files, no list",
            false,
            failure("x").prompt("fix", emptyList()).contains("Files in the commit:")
        )
    }

    @Test
    fun anAgentIsToldTheRestOfAPartlyCommittedFileIsForLater() {
        val prompt = failure("x").prompt("fix", listOf("a.ts", "b.ts"), listOf("b.ts"))
        assertEquals(
            """
            Fix what it found and leave the changes uncommitted, so I can commit again.

            Files in the commit:
            - a.ts
            - b.ts

            Only some of the changes in these were in the commit; the rest are for later:
            - b.ts
            """.trimIndent(),
            prompt.substringAfterLast("```\n\n")
        )
    }
}
