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

    /**
     * What comes along with the start picked. When origin's branch is ahead, [behind] says
     * how far and [rest] ends the line, with origin's in [latest] to start from instead.
     */
    data class Line(
        val text: String,
        val behind: String = "",
        val rest: String = "",
        val latest: GitBranch? = null
    )

    private fun latestOf(b: GitBranch?): GitBranch? =
        b?.takeIf { !it.isRemote && it.behind > 0 }?.let { GitBranch(it.name, "", ORIGIN) }

    fun line(from: GitBranch?): Line = when {
        choices.isEmpty() ->
            Line("Nothing is committed here yet, and a worktree needs a commit to start from.")

        from != null -> pickedLine(from)

        detached -> Line("The commit you're on, which is on no branch.$separate")

        else -> lineHere()
    }

    private fun lineHere(): Line {
        val along =
            if (branch == defaultBranch) "." else ", so its commits come along.$separate"
        val on = choices.firstOrNull(::isOn)
        // A branch can also follow another one's on origin, which it may be behind.
        val missing =
            on?.behind?.takeIf { it > 0 } ?: behind.takeIf { branch == defaultBranch } ?: 0
        return if (missing > 0) {
            Line("The branch you're on, ", "$missing behind origin", along, latestOf(on))
        } else {
            Line("The branch you're on$along")
        }
    }

    private fun pickedLine(from: GitBranch): Line {
        val here = if (detached) "the commit you're on" else branch
        return when {
            from.isRemote ->
                Line("Starts from the last commit fetched from ${from.remote}, not from $here.")

            from.behind > 0 ->
                Line(
                    "Starts from ${from.name}'s last commit here, ",
                    "${from.behind} behind origin/${from.name}",
                    ".",
                    latestOf(from)
                )

            else -> Line("Starts from ${from.name}'s last commit, not from $here.")
        }
    }

    private val separate: String
        get() = choices.firstOrNull { it.name == defaultBranch }
            ?.let { " Pick ${it.id} for separate work." }.orEmpty()

    private companion object {
        const val ORIGIN = "origin"
    }
}
