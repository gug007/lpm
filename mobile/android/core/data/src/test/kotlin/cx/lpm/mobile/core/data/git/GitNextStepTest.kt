package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.GitSnapshot
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GitNextStepTest {
    private val pushed = GitSnapshot(
        isRepo = true,
        branch = "feat/x",
        detached = false,
        hasUpstream = true,
        ahead = 0,
        behind = 0,
        defaultBranch = "main",
        ghCli = true,
        files = emptyList(),
        autoPulled = null,
        ownCommits = 2
    )

    private fun ready(snapshot: GitSnapshot, known: Boolean = true) =
        GitNextStep.readyForPr(checks = null, known = known, snapshot = snapshot)

    @Test
    fun `a branch is ready for a pull request once pushed`() {
        assertTrue(ready(pushed))
        assertFalse("CI hasn't answered", ready(pushed, known = false))
        assertFalse(ready(pushed.copy(ahead = 1)))
        assertFalse(ready(pushed.copy(ownCommits = 0)))
        assertFalse(ready(pushed.copy(branch = "main")))
        assertFalse(ready(pushed.copy(hasUpstream = false)))
        assertFalse(ready(pushed.copy(ghCli = false)))
    }
}
