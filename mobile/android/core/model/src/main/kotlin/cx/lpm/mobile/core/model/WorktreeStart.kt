package cx.lpm.mobile.core.model

/**
 * The branches a new worktree can start from, and what comes along with the one picked,
 * in the words of the desktop's Start from (iOS `WorktreeStart`). A null `from` is the
 * commit the project is on.
 */
class WorktreeStart(git: GitSnapshot, branches: List<GitBranch>) {
    /** The branch the project is on, or its commit when it's on none. */
    val branch: String = git.branch
    private val detached = git.detached
    private val behind = git.behind
    private val defaultBranch = git.defaultBranch

    /**
     * The branch the project is on, then the default one, then the rest as they came.
     * Origin's follows a local branch it is ahead of, which the Mac's list leaves out.
     */
    val choices: List<GitBranch> = run {
        val (on, others) = branches.partition(::isOn)
        val (main, rest) = others.partition { it.name == defaultBranch }
        (on + main + rest).flatMap { b ->
            val ahead = GitBranch(b.name, "", ORIGIN)
            val listed = branches.any { it.id == ahead.id }
            if (!b.isRemote && b.behind > 0 && !listed) listOf(b, ahead) else listOf(b)
        }
    }

    fun isOn(b: GitBranch): Boolean = !detached && !b.isRemote && b.name == branch

    /** What to start from for a pick: null for the commit the project is on. */
    fun from(picked: GitBranch): GitBranch? = picked.takeUnless(::isOn)

    fun isPicked(b: GitBranch, from: GitBranch?): Boolean = from?.let { it.id == b.id } ?: isOn(b)

    fun note(from: GitBranch?): String = when {
        choices.isEmpty() ->
            "Nothing is committed here yet, and a worktree needs a commit to start from."

        from != null -> pickedNote(from)

        detached -> "The commit you're on, which is on no branch.$separate"

        branch != defaultBranch -> "The branch you're on, so its commits come along.$separate"

        behind > 0 -> "The branch you're on, $behind behind origin."

        else -> "The branch you're on."
    }

    private fun pickedNote(from: GitBranch): String {
        val here = if (detached) "the commit you're on" else branch
        return when {
            from.isRemote ->
                "Starts from the last commit fetched from ${from.remote}, not from $here."

            from.behind > 0 ->
                "Starts from ${from.name}'s last commit here, " +
                    "${from.behind} behind origin/${from.name}."

            else -> "Starts from ${from.name}'s last commit, not from $here."
        }
    }

    private val separate: String
        get() = choices.firstOrNull { it.name == defaultBranch }
            ?.let { " Pick ${it.id} for separate work." }.orEmpty()

    private companion object {
        const val ORIGIN = "origin"
    }
}
