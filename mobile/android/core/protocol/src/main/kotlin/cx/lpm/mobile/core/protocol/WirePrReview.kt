package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.PrLineNote
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** Reviewing pull requests from the phone. Only for a Mac whose `features` has "prReview". */
sealed interface WirePrReview {
    fun prReviewRequests(project: String): String = frame("prReviewRequests") {
        put("project", project)
    }

    /**
     * `prReview`, `prFiles`, `prReviewers` and `prUpdateBranch`: [verb] on pull request
     * [number].
     */
    fun pr(verb: String, project: String, number: Int): String = frame(verb) {
        put("project", project)
        put("number", number)
    }

    /** Send the review: [verdict] is `comment`, `approve` or `changes`; [commit] its head. */
    fun prSubmitReview(
        project: String,
        number: Int,
        verdict: String,
        body: String,
        commit: String,
        notes: List<PrLineNote>
    ): String = frame("prSubmitReview") {
        put("project", project)
        put("number", number)
        put("verdict", verdict)
        put("body", body)
        put("commit", commit)
        putJsonArray("notes") {
            notes.forEach {
                addJsonObject {
                    put("path", it.path)
                    put("line", it.line)
                    put("side", it.side.wire)
                    put("body", it.body)
                }
            }
        }
    }

    fun prSetReviewers(
        project: String,
        number: Int,
        add: List<String>,
        remove: List<String>
    ): String = frame("prSetReviewers") {
        put("project", project)
        put("number", number)
        putStrings("add", add)
        putStrings("remove", remove)
    }
}
