package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The Remove question's words, as iOS's CopyRemovalTests has them. */
@RunWith(RobolectricTestRunner::class)
class CopyRemovalMessageTest {
    @get:Rule
    val compose = createComposeRule()

    private fun snapshot(
        onlyHere: OnlyHere? = null,
        changed: List<String> = emptyList(),
        untracked: List<String> = emptyList()
    ) = GitSnapshot(
        isRepo = true,
        branch = "a",
        detached = false,
        hasUpstream = false,
        ahead = 0,
        behind = 0,
        defaultBranch = "main",
        aheadOfDefault = null,
        onlyHere = onlyHere,
        ghCli = false,
        files = changed.map { GitFile(it, "modified", false, "") } +
            untracked.map { GitFile(it, "untracked", false, "") },
        autoPulled = null
    )

    private fun only(commits: Int, offHead: Int = 0, stashes: Int = 0) =
        OnlyHere(commits, offHead, stashes, head = "abc")

    private fun merged(gitLab: Boolean = false) =
        PullRequestCheck.Answered(MergedCopy("a", 41, clean = true, isGitLab = gitLab))

    private fun check(
        s: GitSnapshot,
        pr: PullRequestCheck = PullRequestCheck.Unasked,
        checking: Boolean = false
    ) = CopyRemovalCheck(s, checking, pr)

    private fun texts(vararg messages: @Composable () -> String): List<String> {
        var said = emptyList<String>()
        compose.setContent { said = messages.map { it() } }
        compose.waitForIdle()
        return said
    }

    private fun said(
        vararg checks: CopyRemovalCheck,
        also: (@Composable () -> String)? = null
    ): List<String> = texts(
        *checks.map<CopyRemovalCheck, @Composable () -> String> { check ->
            { copyRemovalMessage(project("a", parent = "shop"), check) }
        }.toTypedArray(),
        *listOfNotNull(also).toTypedArray()
    ).map {
        it.removePrefix(
            "This deletes “a” and its folder from disk. This can't be undone.\n\n"
        )
    }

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
        val plain = "This deletes “a” and its folder from disk. This can't be undone."
        val checks = mapOf(
            "a" to check(snapshot(only(0))),
            "b" to check(broken),
            "c" to check(snapshot(only(0), changed = listOf("x.ts")))
        )
        val three = checks.keys.map { project(it, parent = "shop") }
        assertEquals(
            listOf(
                "Couldn't check for unsaved work.",
                plain,
                "Checking for unsaved work…",
                """
                This deletes 3 copies and their folders from disk. This can't be undone.

                2 of 3 may have unsaved work:
                • c: 1 changed file not committed
                • b: couldn't check
                • a
                """.trimIndent()
            ),
            said(
                check(broken),
                check(none),
                check(broken, checking = true)
            ) { mergedRemovalMessage(three, checks, emptyMap()) }
        )
        assertEquals(1, three.take(2).byRisk(checks).second)
    }

    @Test
    fun `a check without an answer is not passed for a safe copy`() {
        val clean = snapshot(only(0))
        val edited = snapshot(only(0, stashes = 1), changed = listOf("src/a.ts"))
        val unsure = "Couldn't check for unsaved work."
        fun unanswered(held: GitSnapshot?, checking: Boolean = false) =
            CopyRemovalCheck(held, checking, failed = true)
        val checks = mapOf(
            "a" to check(clean),
            "b" to unanswered(null),
            "c" to unanswered(snapshot(only(0), changed = listOf("x.ts"))),
            "d" to unanswered(clean)
        )
        assertEquals(
            listOf(
                unsure,
                unsure,
                unsure,
                """
                $unsure Last seen here:
                • 1 changed file not committed
                src/a.ts
                • 1 stash
                """.trimIndent(),
                "Checking for unsaved work…",
                """
                This deletes 4 copies and their folders from disk. This can't be undone.

                3 of 4 may have unsaved work:
                • c: couldn't check, last seen with 1 changed file not committed
                • b: couldn't check
                • d: couldn't check
                • a
                """.trimIndent()
            ),
            said(
                unanswered(null),
                unanswered(clean),
                unanswered(clean.copy(isRepo = false)),
                unanswered(edited),
                unanswered(edited, checking = true)
            ) {
                val copies = checks.keys.map { project(it, parent = "shop") }
                mergedRemovalMessage(copies, checks, emptyMap())
            }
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
        val a = project("a", parent = "shop")
        val b = project("b", parent = "shop")
        val checks = mapOf(
            "a" to check(snapshot(only(2)), merged()),
            "b" to check(snapshot(only(2, stashes = 1), changed = listOf("x.ts")), merged())
        )
        assertEquals(
            """
            This deletes 2 copies and their folders from disk. This can't be undone.

            1 of 2 has unsaved work:
            • b: 1 changed file not committed, 1 stash
            • a
            """.trimIndent(),
            texts({ mergedRemovalMessage(listOf(a, b), checks, emptyMap()) }).single()
        )
        val waiting = checks + ("c" to check(snapshot(only(0)), checking = true))
        val three = listOf(a, b, project("c", parent = "shop"))
        assertEquals(three to 0, three.byRisk(waiting))
        val older = checks + ("c" to check(snapshot(changed = listOf("x.ts"))))
        assertEquals("an older Mac keeps the order", three to 0, three.byRisk(older))
    }
}
