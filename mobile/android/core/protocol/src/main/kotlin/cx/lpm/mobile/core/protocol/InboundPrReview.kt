package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.PrBranchPull
import cx.lpm.mobile.core.model.PrDetails
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.PrReviewerChoices
import cx.lpm.mobile.core.model.PrVerdict
import cx.lpm.mobile.core.model.WaitingPr
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import kotlinx.serialization.json.JsonObject

/** Any reply about one pull request: which one, and why it didn't go through. */
sealed interface PrReply : Inbound {
    val project: String
    val number: Int
    val error: String?
    val key: PrKey get() = PrKey(project, number)
}

/** The pull requests waiting on your review; null when the Mac couldn't read them. */
data class PrWaitingReply(val project: String, val prs: List<WaitingPr>?, val error: String?) :
    Inbound

data class PrDetailsReply(
    override val project: String,
    override val number: Int,
    val pr: PrDetails?,
    val discussion: PrDiscussion?,
    override val error: String?
) : PrReply

data class PrFilesReply(
    override val project: String,
    override val number: Int,
    val files: List<PrFile>,
    val more: Boolean,
    /** The commit the diffs are of. */
    val commit: String,
    override val error: String?
) : PrReply

data class PrSubmitReply(
    override val project: String,
    override val number: Int,
    val verdict: PrVerdict,
    override val error: String?
) : PrReply

data class PrReviewersReply(
    override val project: String,
    override val number: Int,
    val choices: PrReviewerChoices?,
    override val error: String?
) : PrReply

data class PrSetReviewersReply(
    override val project: String,
    override val number: Int,
    override val error: String?
) : PrReply

data class PrUpdateBranchReply(
    override val project: String,
    override val number: Int,
    val upToDate: Boolean,
    /** How pulling it into the project's folder went; null from a Mac that doesn't say. */
    val pulled: PrBranchPull?,
    override val error: String?
) : PrReply

/** GitHub's own words when it has them. */
const val PR_REPLY_FALLBACK = "GitHub didn't answer. Try again."

internal val prReviewParsers = parsers {
    put("prReviewRequests") { o ->
        PrWaitingReply(
            project = o.str("project"),
            prs = if (o.ok) o.objects("prs").orEmpty().mapNotNull(WaitingPr::parse) else null,
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
    put("prReview") { o ->
        val pr = if (o.ok) o.obj("pr")?.let(PrDetails::parse) else null
        PrDetailsReply(
            project = o.str("project"),
            number = o.number,
            pr = pr,
            discussion = pr?.let { o.obj("discussion")?.let { d -> PrDiscussion.parse(d, "") } },
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
    put("prFiles") { o ->
        PrFilesReply(
            project = o.str("project"),
            number = o.number,
            files = if (o.ok) {
                o.objects(
                    "files"
                ).orEmpty().mapNotNull(PrFile::parse)
            } else {
                emptyList()
            },
            more = o.bool("more") ?: false,
            commit = o.str("commit"),
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
    put("prSubmitReview") { o ->
        PrSubmitReply(
            project = o.str("project"),
            number = o.number,
            verdict = PrVerdict.of(o.string("verdict")) ?: PrVerdict.COMMENT,
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
    put("prReviewers") { o ->
        PrReviewersReply(
            project = o.str("project"),
            number = o.number,
            choices = if (o.ok) o.obj("reviewers")?.let(PrReviewerChoices::parse) else null,
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
    put("prSetReviewers") { o ->
        PrSetReviewersReply(o.str("project"), o.number, o.failure(PR_REPLY_FALLBACK))
    }
    put("prUpdateBranch") { o ->
        PrUpdateBranchReply(
            project = o.str("project"),
            number = o.number,
            upToDate = o.bool("upToDate") ?: false,
            pulled = PrBranchPull.of(o.string("pulled")),
            error = o.failure(PR_REPLY_FALLBACK)
        )
    }
}

private val JsonObject.number: Int get() = int("number") ?: 0
