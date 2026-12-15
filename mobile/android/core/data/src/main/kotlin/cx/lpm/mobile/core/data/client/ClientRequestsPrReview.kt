package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.protocol.Wire

// Reviewing pull requests from the phone. Reads queue while the link is down; a review,
// a reviewers change and Update Branch go out only on a live link, so one made before a
// reconnect isn't sent twice.

fun LpmClient.requestPrReviewRequests(project: String) = send(Wire.prReviewRequests(project))

fun LpmClient.requestPr(verb: String, project: String, number: Int) =
    send(Wire.pr(verb, project, number))

fun LpmClient.actOnPr(verb: String, project: String, number: Int) =
    sendLive(Wire.pr(verb, project, number))

fun LpmClient.submitPrReview(
    project: String,
    number: Int,
    verdict: String,
    body: String,
    commit: String,
    notes: List<PrLineNote>
) = sendLive(Wire.prSubmitReview(project, number, verdict, body, commit, notes))

fun LpmClient.setPrReviewers(
    project: String,
    number: Int,
    add: List<String>,
    remove: List<String>
) = sendLive(Wire.prSetReviewers(project, number, add, remove))
