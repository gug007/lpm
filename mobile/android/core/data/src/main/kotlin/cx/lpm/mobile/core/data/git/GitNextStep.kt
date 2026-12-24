package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitSnapshot

/** What usually follows a push, on its notice, as on the desktop's toast. */
enum class GitNextStep(val label: String) {
    Checks("Watch checks"),
    CreatePr("Create PR");

    companion object {
        /**
         * Watching the checks of a branch that has some; else a pull request for one that
         * has none. [known] is whether the Mac has said how the branch stands on CI.
         */
        fun afterPush(checks: GitChecks?, known: Boolean, snapshot: GitSnapshot?): GitNextStep? {
            val watch = Checks.takeIf { checks?.verdict != null }
            if (watch != null && checks?.pr != null) return watch
            val ownBranch = snapshot != null && snapshot.ghCli && !snapshot.detached &&
                snapshot.defaultBranch.isNotEmpty() && snapshot.branch != snapshot.defaultBranch
            return if (known && checks?.pr == null && ownBranch) CreatePr else watch
        }
    }
}
