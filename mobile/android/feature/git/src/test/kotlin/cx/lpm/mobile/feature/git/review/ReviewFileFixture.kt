package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import java.time.Instant

/** A file as the review lists it: ticked, open and not viewed unless said. */
internal fun reviewFile(
    file: GitFile,
    parsed: ParsedDiff? = null,
    result: GitDiffResult? = null,
    error: String? = null,
    shown: ParsedDiff? = parsed,
    selected: Boolean = true,
    viewed: Boolean = false,
    collapsed: Boolean = false,
    expanded: Boolean = false,
    changedSince: Instant? = null,
    pick: CommitPick? = null
) = ReviewFile(
    file = file,
    result = result,
    error = error,
    parsed = parsed,
    shown = shown,
    selected = selected,
    viewed = viewed,
    collapsed = collapsed,
    expanded = expanded,
    changedSince = changedSince,
    pick = pick
)
