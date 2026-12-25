package cx.lpm.mobile.feature.config.add

import cx.lpm.mobile.core.model.trimmingWhitespace

/**
 * The name a new SSH project is offered: the folder it opens, or the account it signs
 * in with when there is no folder to name it after. The desktop's sshProjectName.ts
 * picks the same.
 */
data class SshProjectName(val name: String, val hint: Hint?) {
    /** Said under the name while it is still lpm's. */
    sealed interface Hint {
        data object FromFolder : Hint

        /** [name] is in use, so this is the next one that isn't. */
        data class Taken(val name: String) : Hint
    }

    companion object {
        fun of(dir: String, user: String, host: String, taken: Set<String>): SshProjectName {
            val folder = folderSlug(dir)
            val account = listOf(user, host).map { it.trimmingWhitespace() }
                .filter { it.isNotEmpty() }
                .joinToString("-")
            val idea = folder.ifEmpty { slugify(account) }
            val free = free(idea, taken)
            return SshProjectName(
                name = free,
                hint = when {
                    free != idea -> Hint.Taken(idea)
                    folder.isNotEmpty() -> Hint.FromFolder
                    else -> null
                }
            )
        }

        private fun folderSlug(dir: String): String {
            val last = dir.trimmingWhitespace().split('/').lastOrNull { it.isNotEmpty() }.orEmpty()
            return if (last == "~") "" else slugify(last.trimStart('.'))
        }

        private fun free(idea: String, taken: Set<String>): String =
            if (idea.isEmpty() || idea !in taken) {
                idea
            } else {
                generateSequence(2) { it + 1 }.map { "$idea-$it" }.first { it !in taken }
            }
    }
}

/** Why the Mac refused a name, or null when that isn't what went wrong. */
enum class NameProblem {
    Exists,
    Invalid
    ;

    companion object {
        fun of(error: String): NameProblem? = when {
            error.startsWith("project ") && error.endsWith(" already exists") -> Exists
            error.startsWith("invalid project name") -> Invalid
            else -> null
        }
    }
}
