package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import kotlinx.serialization.Serializable

/** "Waiting for Your Review": the pull requests asking for your review. */
@Serializable
data class PrInboxKey(val project: String, val session: SessionKey = SessionKey.Live) : NavKey

/** One pull request opened for review: what it is, its files, discussion and your review. */
@Serializable
data class PrReviewKey(
    val project: String,
    val number: Int,
    val session: SessionKey = SessionKey.Live
) : NavKey

/** Its files, every line its own row to leave a note on. */
@Serializable
data class PrFilesKey(
    val project: String,
    val number: Int,
    val session: SessionKey = SessionKey.Live
) : NavKey

/** Its discussion, oldest first. */
@Serializable
data class PrConversationKey(
    val project: String,
    val number: Int,
    val session: SessionKey = SessionKey.Live
) : NavKey

/** "Reviewers…": who reviews the branch's own pull request. */
@Serializable
data class PrReviewersKey(
    val project: String,
    val number: Int,
    val session: SessionKey = SessionKey.Live
) : NavKey
