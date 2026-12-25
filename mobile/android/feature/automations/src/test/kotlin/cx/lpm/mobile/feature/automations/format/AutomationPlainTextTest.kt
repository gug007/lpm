package cx.lpm.mobile.feature.automations.format

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * A run's words without their Markdown: the desktop's samples (`markdownPlain.test.ts`),
 * so a row reads the same on both.
 */
class AutomationPlainTextTest {
    @Test
    fun `signs that are part of the words stay`() {
        listOf(
            "Set MAX_RETRY_COUNT to 3 in billing_worker.ts for #431. No new errors since.",
            "#431 is fixed",
            "snake_case and _private",
            "\$_ and trailing_",
            "MAX_ and _min",
            "__init__ calls __main__",
            "src/pkg/__init__.py and __tests__/run.test.ts",
            "2 * 3 * 4 is 24, and 2*3*4 too",
            "def run(*args, **kwargs)",
            "Match *.ts, **/*.tsx and src/**/*.css",
            "cat log.txt | grep 500 > out.txt",
            "a -> b, x > 3",
            "Uses C# and F#",
            "A lone ` and a lone ** stay"
        ).forEach { assertEquals(it, automationPlainText(it)) }
    }

    @Test
    fun `marks go`() {
        mapOf(
            "**bold** and *italic* and ***both***" to "bold and italic and both",
            "__two words__ and _one_" to "two words and one",
            "Ran `npm ci`, then `npm test`." to "Ran npm ci, then npm test.",
            "**Fixed #431:** retries in *checkout_worker*" to
                "Fixed #431: retries in checkout_worker",
            "**run `a * b` _now_**" to "run a * b now",
            "已修复**三个**问题" to "已修复三个问题",
            "Edited `__init__.py` and `**/*.ts`" to "Edited __init__.py and **/*.ts",
            "See [the *PR*](https://x.y/a_b_c)" to "See the PR",
            "## Done\n### Next" to "Done Next",
            "> quoted\n> > twice" to "quoted twice",
            "* one\n* two\n- three" to "one two - three",
            "Before\n***\nafter" to "Before after",
            "| Job | Cost |\n|---|:--:|\n| triage | \$0.38 |" to "Job Cost triage \$0.38",
            "Ran\n```\nnpm i\n```\nfine" to "Ran fine"
        ).forEach { (markdown, plain) -> assertEquals(plain, automationPlainText(markdown)) }
    }

    @Test
    fun `marks don't pair across lines`() {
        assertEquals("5 stars: *a and b* too", automationPlainText("5 stars: *a\nand b* too"))
    }

    @Test
    fun `the first line keeps its words`() {
        assertEquals(
            "#431 is fixed in billing_worker.ts",
            automationFirstLine("#431 is fixed in *billing_worker.ts*")
        )
        assertNull(automationFirstLine("#\n---\n"))
    }
}
