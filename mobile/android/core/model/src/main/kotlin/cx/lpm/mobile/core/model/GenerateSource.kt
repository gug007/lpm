package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The image an `lpm generate` request changes. */
data class GenerateSource(
    val path: String,
    /** The path as the project sees it. */
    val shown: String,
    /** The new image is saved over it. */
    val replaced: Boolean
) {
    val line: String
        get() = "From $shown, which ${if (replaced) "the new image replaces" else "stays as it is"}"

    companion object {
        fun parse(o: JsonObject): GenerateSource? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            return GenerateSource(
                path = path,
                shown = o.string("shown") ?: path,
                replaced = o.bool("replaced") ?: false
            )
        }
    }
}
