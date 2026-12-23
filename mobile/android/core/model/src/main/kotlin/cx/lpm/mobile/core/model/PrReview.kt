package cx.lpm.mobile.core.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** Which pull request of which project. */
@Serializable
data class PrKey(val project: String, val number: Int)

/** How a pull request's checks stand, all of them together. */
enum class PrChecks(val wire: String, val label: String, val ciState: CiCheck.State?) {
    PASS("pass", "checks passed", CiCheck.State.PASS),
    FAIL("fail", "checks failed", CiCheck.State.FAIL),
    PENDING("pending", "checks running", CiCheck.State.PENDING),
    NONE("none", "", null);

    companion object {
        fun of(wire: String?): PrChecks = entries.firstOrNull { it.wire == wire } ?: NONE
    }
}

/** A pull request waiting on your review (`prReviewRequests`). */
data class WaitingPr(
    val number: Int,
    val title: String,
    val author: String,
    val additions: Int,
    val deletions: Int,
    val changedFiles: Int,
    val isDraft: Boolean,
    val checks: PrChecks,
    val stack: PrStack? = null
) {
    companion object {
        fun parse(o: JsonObject): WaitingPr? {
            val number = o.int("number")?.takeIf { it > 0 } ?: return null
            return WaitingPr(
                number = number,
                title = o.string("title").orEmpty(),
                author = o.string("author").orEmpty(),
                additions = o.int("additions") ?: 0,
                deletions = o.int("deletions") ?: 0,
                changedFiles = o.int("changedFiles") ?: 0,
                isDraft = o.bool("isDraft") ?: false,
                checks = PrChecks.of(o.string("checks")),
                stack = o.obj("stack")?.let(PrStack::parse)
            )
        }
    }
}

/**
 * Where a pull request stands among the open ones built on one another: [place] is 1 for
 * the one to merge first, [on] the one it's built on (null for the first), [base] the
 * branch it merges into. The Mac leaves it out for one that stands alone, and an older Mac
 * for all of them.
 */
data class PrStack(val place: Int, val of: Int, val on: Int?, val base: String) {
    companion object {
        fun parse(o: JsonObject): PrStack? {
            return PrStack(
                place = o.int("place") ?: return null,
                of = o.int("of") ?: return null,
                on = o.int("on"),
                base = o.string("base").orEmpty()
            )
        }
    }
}

/** Someone asked to review, or who has, by their latest verdict. */
data class PrReviewer(val login: String, val state: State) {
    enum class State(val wire: String, val label: String) {
        APPROVED("approved", "Approved"),
        CHANGES("changes", "Asked for changes"),
        COMMENTED("commented", "Commented"),
        WAITING("waiting", "Waiting")
    }

    val label: String get() = state.label

    companion object {
        fun parse(o: JsonObject): PrReviewer? {
            val login = o.string("login")?.takeIf { it.isNotEmpty() } ?: return null
            val state = State.entries.firstOrNull { it.wire == o.string("state") } ?: State.WAITING
            return PrReviewer(login, state)
        }
    }
}

/** One pull request opened for review (`prReview`). */
data class PrDetails(
    val number: Int,
    val title: String,
    val url: String,
    val body: String,
    val author: String,
    val additions: Int,
    val deletions: Int,
    val changedFiles: Int,
    val isDraft: Boolean,
    val state: String,
    /** The commit the review is left on. */
    val headSha: String,
    val base: String,
    val head: String,
    val checks: PrChecks,
    /** You opened it: GitHub lets you only comment. */
    val mine: Boolean,
    val reviewers: List<PrReviewer>
) {
    val isOpen: Boolean get() = state.isEmpty() || state == "OPEN"

    companion object {
        fun parse(o: JsonObject): PrDetails? {
            val number = o.int("number")?.takeIf { it > 0 } ?: return null
            return PrDetails(
                number = number,
                title = o.string("title").orEmpty(),
                url = o.string("url").orEmpty(),
                body = o.string("body").orEmpty(),
                author = o.string("author").orEmpty(),
                additions = o.int("additions") ?: 0,
                deletions = o.int("deletions") ?: 0,
                changedFiles = o.int("changedFiles") ?: 0,
                isDraft = o.bool("isDraft") ?: false,
                state = o.string("state").orEmpty(),
                headSha = o.string("headSha").orEmpty(),
                base = o.string("base").orEmpty(),
                head = o.string("head").orEmpty(),
                checks = PrChecks.of(o.string("checks")),
                mine = o.bool("mine") ?: false,
                reviewers = o.objects("reviewers").orEmpty().mapNotNull(PrReviewer::parse)
            )
        }
    }
}

/** One file a pull request changes, with its hunks (`prFiles`). */
data class PrFile(
    val path: String,
    val previousPath: String?,
    val status: String,
    val additions: Int,
    val deletions: Int,
    val diff: String,
    val binary: Boolean,
    val truncated: Boolean,
    val tooBig: Boolean,
    /** Names what the file holds; null from a Mac that doesn't say. */
    val contents: String? = null
) {
    val name: String get() = path.substringAfterLast('/')
    val directory: String get() = if ('/' in path) path.substringBeforeLast('/') else ""

    companion object {
        fun parse(o: JsonObject): PrFile? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            return PrFile(
                path = path,
                previousPath = o.string("previousPath"),
                status = o.string("status") ?: "modified",
                additions = o.int("additions") ?: 0,
                deletions = o.int("deletions") ?: 0,
                diff = o.string("diff").orEmpty(),
                binary = o.bool("binary") ?: false,
                truncated = o.bool("truncated") ?: false,
                tooBig = o.bool("tooBig") ?: false,
                contents = o.string("contents")
            )
        }
    }
}

/** A note left on one line of a pull request's diff, sent with the review. */
data class PrLineNote(val path: String, val line: Int, val side: Side, val body: String) {
    enum class Side(val wire: String) { LEFT("LEFT"), RIGHT("RIGHT") }

    val id: String get() = "$path\u0000${side.wire}\u0000$line"
}

/** What the review says of the pull request. */
enum class PrVerdict(val wire: String, val title: String, val submitted: String) {
    COMMENT("comment", "Comment", "Review sent"),
    APPROVE("approve", "Approve", "Approved"),
    CHANGES("changes", "Request changes", "Changes requested");

    companion object {
        fun of(wire: String?): PrVerdict? = entries.firstOrNull { it.wire == wire }
    }
}

/** The review being written: its verdict and summary. */
data class PrReviewDraft(val verdict: PrVerdict = PrVerdict.APPROVE, val body: String = "")

/** Who reviews your pull request, and who else could (`prReviewers`). */
data class PrReviewerChoices(
    val requested: List<String>,
    val reviewed: List<PrReviewer>,
    val candidates: List<String>
) {
    /**
     * Who's checked once these take [old]'s place: what was changed by hand stays, and
     * everyone else is as GitHub has them now.
     */
    fun keeping(picked: Set<String>?, old: PrReviewerChoices?): Set<String> {
        val now = requested.toSet()
        if (picked == null || old == null) return now
        val was = old.requested.toSet()
        return now + (picked - was) - (was - picked)
    }

    companion object {
        fun parse(o: JsonObject): PrReviewerChoices = PrReviewerChoices(
            requested = o.strings("requested").orEmpty(),
            reviewed = o.objects("reviewed").orEmpty().mapNotNull(PrReviewer::parse),
            candidates = o.strings("candidates").orEmpty()
        )
    }
}
