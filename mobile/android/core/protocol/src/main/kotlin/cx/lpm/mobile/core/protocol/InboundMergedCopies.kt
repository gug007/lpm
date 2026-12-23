package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.objects

/** The Mac's copies whose pull request has merged. */
data class MergedCopiesReply(val copies: List<MergedCopy>) : Inbound

internal val mergedCopiesParsers = parsers {
    put("mergedCopies") { o ->
        MergedCopiesReply(o.objects("copies").orEmpty().mapNotNull(MergedCopy::parse))
    }
}
