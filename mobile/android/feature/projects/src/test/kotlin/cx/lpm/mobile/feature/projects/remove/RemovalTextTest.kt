package cx.lpm.mobile.feature.projects.remove

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.feature.projects.gitFile
import cx.lpm.mobile.feature.projects.gitSnapshot
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The Remove question's words, as iOS's CopyRemovalTests has them. */
@RunWith(RobolectricTestRunner::class)
class RemovalTextTest {
    @get:Rule
    val compose = createComposeRule()

    private fun snapshot(
        onlyHere: OnlyHere? = null,
        changed: List<String> = emptyList(),
        untracked: List<String> = emptyList()
    ) = gitSnapshot(
        onlyHere,
        changed.map { gitFile(it) } + untracked.map { gitFile(it, "untracked") }
    )

    private fun only(commits: Int, offHead: Int = 0, stashes: Int = 0) =
        OnlyHere(commits, offHead, stashes, head = "abc")

    private fun merged(gitLab: Boolean = false) =
        PullRequestCheck.Answered(MergedCopy("a", 41, clean = true, isGitLab = gitLab))

    private fun copy(
        name: String,
        s: GitSnapshot?,
        pr: PullRequestCheck = PullRequestCheck.Unasked,
        checking: Boolean = false,
        failed: Boolean = false
    ) = CopyRemoval(project(name, parent = "shop"), s, checking, pullRequest = pr, failed = failed)

    private fun check(
        s: GitSnapshot?,
        pr: PullRequestCheck = PullRequestCheck.Unasked,
        checking: Boolean = false
    ) = copy("a", s, pr, checking)

    private fun texts(vararg messages: @Composable () -> String?): List<String?> {
        var said = emptyList<String?>()
        compose.setContent { said = messages.map { it() } }
        compose.waitForIdle()
        return said
    }

    /** What the sheet shows under what is deleted, a section to a paragraph. */
    @Composable
    private fun shown(copy: CopyRemoval): String {
        if (copy.checking) return "Checking for unsaved work…"
        val work = copy.lost
        val lines = work.flatMap { listOf("• " + unsavedWorkText(it)) + shownPaths(it.paths) }
            .joinToString("\n")
        val header = if (copy.isUnknown) "Last seen here" else "Work that exists only here"
        return listOfNotNull(
            "Couldn't check for unsaved work.".takeIf { copy.isUnknown },
            "$header:\n$lines".takeIf { work.isNotEmpty() },
            pullRequestNote(copy)
        ).joinToString("\n\n")
    }

    /** The rows of a sheet for several, under what is at risk. */
    @Composable
    private fun rows(copies: List<CopyRemoval>): String {
        val rows = copies.byRisk().first.map { copy ->
            "• ${copy.project.name}" + rowNote(copy)?.let { ": $it" }.orEmpty()
        }
        return (listOfNotNull(riskNote(copies)) + rows).joinToString("\n")
    }

    private fun said(
        vararg copies: CopyRemoval,
        also: (@Composable () -> String)? = null
    ): List<String?> = texts(
        *copies.map<CopyRemoval, @Composable () -> String?> { copy -> { shown(copy) } }
            .toTypedArray(),
        *listOfNotNull(also).toTypedArray()
    )

    @Test
    fun `a merged pull request with every commit calms the warning`() {
        val four = snapshot(only(4))
        assertEquals(
            listOf(
                "Work that exists only here:\n• 4 commits found nowhere else",
                "Checking whether its 4 commits are merged…",
                "Pull request #41 is merged with all 4 commits. Nothing is lost.",
                "Merge request !41 is merged with its commit. Nothing is lost."
            ),
            said(
                check(four, PullRequestCheck.Answered(null)),
                check(four, PullRequestCheck.Asking),
                check(four, merged()),
                check(snapshot(only(1)), merged(gitLab = true))
            )
        )
    }

    @Test
    fun `anything else in it is still lost`() {
        assertEquals(
            listOf(
                """
                Work that exists only here:
                • 1 changed file not committed
                src/a.ts

                Pull request #41 is merged with all 4 commits.
                """.trimIndent(),
                """
                Work that exists only here:
                • 2 stashes
                • 1 commit found nowhere else

                Pull request #41 is merged with all 4 commits.
                """.trimIndent(),
                "Work that exists only here:\n• 3 commits found nowhere else"
            ),
            said(
                check(snapshot(only(4), changed = listOf("src/a.ts")), merged()),
                check(snapshot(only(5, offHead = 1, stashes = 2)), merged()),
                check(snapshot(OnlyHere(commits = 3, offHead = 1)))
            )
        )
    }

    @Test
    fun `a copy the Mac couldn't read is not passed for a safe one`() {
        val none = snapshot().copy(isRepo = false)
        val broken = none.copy(unreadable = true)
        val three = listOf(
            copy("a", snapshot(only(0))),
            copy("b", broken),
            copy("c", snapshot(only(0), changed = listOf("x.ts")))
        )
        assertEquals(
            listOf(
                "Couldn't check for unsaved work.",
                "",
                "Checking for unsaved work…",
                """
                2 of 3 may have unsaved work
                • c: 1 changed file not committed
                • b: Couldn't check
                • a
                """.trimIndent()
            ),
            said(check(broken), check(none), check(broken, checking = true)) { rows(three) }
        )
        assertEquals(1, three.take(2).byRisk().second)
    }

    @Test
    fun `a check without an answer is not passed for a safe copy`() {
        val clean = snapshot(only(0))
        val edited = snapshot(only(0, stashes = 1), changed = listOf("src/a.ts"))
        val unsure = "Couldn't check for unsaved work."
        fun unanswered(held: GitSnapshot?, name: String = "a", checking: Boolean = false) =
            copy(name, held, checking = checking, failed = true)
        val copies = listOf(
            copy("a", clean),
            unanswered(null, "b"),
            unanswered(snapshot(only(0), changed = listOf("x.ts")), "c"),
            unanswered(clean, "d")
        )
        assertEquals(
            listOf(
                unsure,
                unsure,
                unsure,
                """
                $unsure

                Last seen here:
                • 1 changed file not committed
                src/a.ts
                • 1 stash
                """.trimIndent(),
                "Checking for unsaved work…",
                """
                3 of 4 may have unsaved work
                • c: Couldn't check, last seen with 1 changed file not committed
                • b: Couldn't check
                • d: Couldn't check
                • a
                """.trimIndent()
            ),
            said(
                unanswered(null),
                unanswered(clean),
                unanswered(clean.copy(isRepo = false)),
                unanswered(edited),
                unanswered(edited, checking = true)
            ) { rows(copies) }
        )
    }

    @Test
    fun `ignored files of its own are named`() {
        val ignored = snapshot(only(0).copy(ignored = listOf(".env")))
        val copy = check(ignored).copy(original = "shop")
        assertEquals(
            listOf(
                "Work that exists only here:\n• 1 ignored file differs from shop's\n.env",
                "Work that exists only here:\n• 1 ignored file differs\n.env",
                "1 ignored file differs from shop's"
            ),
            texts({ shown(copy) }, { shown(check(ignored)) }, { rowNote(copy) })
        )
    }

    @Test
    fun `a kept branch says where its commits stay`() {
        val two = OnlyHere(3, 0, branch = "lpm/a", offBranch = 1)
        val none = OnlyHere(0, 0, branch = "lpm/a", branchIn = "shop-main")
        val tree = project("a", parent = "shop").copy(worktree = true)
        assertEquals(
            listOf(
                "2 commits found nowhere else stay in shop.",
                "2 commits found nowhere else would stay in shop.",
                "1 commit found nowhere else stays in shop.",
                "The branch and its commits stay in shop-main.",
                "The branch and its commits would stay in shop-main.",
                "This deletes “a”: its worktree folder and everything inside it. " +
                    "This can't be undone.",
                "This deletes “a”: its worktree folder, everything inside it, " +
                    "and its branch lpm/a. This can't be undone."
            ),
            texts(
                { branchNote(two, "shop", keeps = true) },
                { branchNote(two, "shop", keeps = false) },
                { branchNote(two.copy(commits = 2), "shop", keeps = true) },
                { branchNote(none, "shop", keeps = true) },
                { branchNote(none, "shop", keeps = false) },
                { deletesText(tree, keepsBranch = true) },
                { deletesText(tree) }
            )
        )
    }

    @Test
    fun `the scripts that run first are named once each`() {
        assertEquals(
            listOf(
                "Its cleanup script runs first: make drop",
                "Their cleanup script runs first: make drop, rm db",
                null
            ),
            texts(
                { cleanupNote(listOf("make drop")) },
                { cleanupNote(listOf("make drop", "", "rm db", "make drop")) },
                { cleanupNote(listOf("")) }
            )
        )
    }

    @Test
    fun `the first five files of each kind are named`() {
        val s = snapshot(
            changed = (1..9).map { "src/$it.ts" },
            untracked = listOf("tmp/debug.log")
        )
        assertEquals(
            """
            Work that exists only here:
            • 9 changed files not committed
            src/1.ts
            src/2.ts
            src/3.ts
            src/4.ts
            src/5.ts
            and 4 more
            • 1 untracked file
            tmp/debug.log
            """.trimIndent(),
            said(check(s)).single()
        )
        assertEquals(
            "src/components/sett…/PlanCard.tsx",
            cutPath("src/components/settings/billing/PlanCard.tsx", 33)
        )
        val long = cutPath("db/20261225_add_stripe_webhook_signature_checks.sql", 33)
        assertEquals(33, long.length)
    }

    @Test
    fun `copies with work to lose come first once all are checked`() {
        val a = copy("a", snapshot(only(2)), merged())
        val b = copy("b", snapshot(only(2, stashes = 1), changed = listOf("x.ts")), merged())
        assertEquals(
            """
            1 of 2 has unsaved work
            • b: 1 changed file not committed, 1 stash
            • a
            """.trimIndent(),
            texts({ rows(listOf(a, b)) }).single()
        )
        val waiting = listOf(a, b, copy("c", snapshot(only(0)), checking = true))
        assertEquals(waiting to 0, waiting.byRisk())
        val older = listOf(a, b, copy("c", snapshot(changed = listOf("x.ts"))))
        assertEquals("an older Mac keeps the order", older to 0, older.byRisk())
    }
}
