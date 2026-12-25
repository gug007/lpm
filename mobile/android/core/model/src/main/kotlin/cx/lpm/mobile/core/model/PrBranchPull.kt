package cx.lpm.mobile.core.model

/**
 * What came of pulling an updated branch's new commit into its folder on the Mac
 * (`pulled` in `prUpdateBranch`), in the desktop's words (`updatedText`). An older Mac
 * never pulls and doesn't say. [text] is null when the folder is on another branch.
 */
enum class PrBranchPull(private val wire: String, val text: String?) {
    HERE("here", "The new commit is in this folder too."),
    CHANGES(
        "changes",
        "This folder has uncommitted changes, so the new commit wasn't pulled. " +
            "Pull it when you're ready."
    ),
    UNPUSHED(
        "unpushed",
        "This folder has commits you haven't pushed, so the new commit wasn't pulled. " +
            "Pull it when you're ready."
    ),
    FAILED(
        "failed",
        "The new commit couldn't be pulled into this folder. Pull it when you're ready."
    ),
    OTHER_BRANCH("otherBranch", null);

    companion object {
        fun of(wire: String?): PrBranchPull? = entries.firstOrNull { it.wire == wire }
    }
}
