package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Where a change is: not committed yet, an agent's last turn, the branch's own commits, one
 * commit, or a pull request.
 */
sealed interface PictureReview {
    data object Working : PictureReview

    data class Turn(val base: String, val head: String) : PictureReview

    data object Branch : PictureReview

    data class Commit(val hash: String) : PictureReview

    data class PullRequest(val number: Int) : PictureReview
}

/**
 * A changed picture in one of the reviews, and how to ask the Mac for what it was and
 * what it is.
 */
data class ChangedPicture(
    val project: String,
    val path: String,
    val status: String,
    val oldPath: String?,
    val review: PictureReview,
    /** What says it changed again: a new one reads it again. */
    val stamp: String = ""
) {
    enum class Side(val wire: String) { Old("old"), New("new") }

    /** The versions a change of this kind has. */
    val sides: List<Side>
        get() = when (status) {
            "added", "untracked" -> listOf(Side.New)
            "deleted" -> listOf(Side.Old)
            else -> listOf(Side.Old, Side.New)
        }

    /** What the picture was called in a version. */
    fun name(side: Side): String =
        lastPathComponent(if (side == Side.Old) oldPath ?: path else path)

    /** `fileChunk`'s `git`. */
    fun wire(side: Side): JsonObject = buildJsonObject {
        when (review) {
            PictureReview.Working -> put("from", "working")

            is PictureReview.Turn -> {
                put("from", "turn")
                put("base", review.base)
                put("head", review.head)
            }

            PictureReview.Branch -> put("from", "branch")

            is PictureReview.Commit -> {
                put("from", "commit")
                put("commit", review.hash)
            }

            is PictureReview.PullRequest -> {
                put("from", "pr")
                put("number", review.number)
            }
        }
        put("side", side.wire)
        put("status", status)
        oldPath?.let { put("oldPath", it) }
    }

    companion object {
        private val EXTENSIONS = setOf(
            "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "avif", "ico"
        )

        fun names(path: String): Boolean =
            lastPathComponent(path).substringAfterLast('.', "").lowercase() in EXTENSIONS
    }
}
