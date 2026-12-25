package cx.lpm.mobile.core.model

/**
 * Where an agent started on an issue works: a new worktree on the issue's own branch,
 * or the project's own checkout.
 */
enum class IssueStartPlace(val wire: String) {
    Worktree("worktree"),
    Here("here")
}

/**
 * An agent asked for on an issue (`startFromIssue`): `launch.prompt` is its first
 * prompt, the issue's text as the user left it. With [closesIssue] the worktree's branch
 * is linked to the issue, so its pull request closes it. [from] is the branch the
 * worktree starts from; null for the commit the project is on.
 */
data class IssueStartRequest(
    val project: String,
    val issue: RepoIssue,
    val launch: AgentLaunch,
    val place: IssueStartPlace,
    val closesIssue: Boolean,
    val from: GitBranch? = null
)
