package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * Why a repo's .lpm.yml doesn't load. The Mac then counts it as empty, so what it holds
 * is missing from the project.
 */
data class RepoConfigError(
    /** The problem in words, naming its line. */
    val error: String,
    /** The file still gives its actions; only its services and profiles are lost. */
    val actions: Boolean
) {
    companion object {
        fun parse(o: JsonObject): RepoConfigError? = o.string("error")
            ?.takeIf { it.isNotEmpty() }
            ?.let { RepoConfigError(it, o.bool("actions") ?: false) }
    }
}
