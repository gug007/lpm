package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.AIRetry

/**
 * The retry each project's commit message or PR draft was last sent with after a
 * Claude limit, kept until its reply names who wrote it.
 */
internal class GitRetries {
    private val pending = mutableMapOf<Pair<GitOp, String>, AIRetry>()

    fun put(op: GitOp, project: String, retry: AIRetry?) {
        if (retry == null) pending.remove(op to project) else pending[op to project] = retry
    }

    fun take(op: GitOp, project: String): AIRetry? = pending.remove(op to project)
}

/** [map] with [project] set to [value], or without it when there's none. */
internal fun <V> Map<String, V>.with(project: String, value: V?): Map<String, V> =
    if (value == null) this - project else this + (project to value)
