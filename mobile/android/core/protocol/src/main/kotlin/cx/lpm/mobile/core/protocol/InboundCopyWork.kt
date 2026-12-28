package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.CopyMerge
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string

/** The Mac's answer about a copy's setup or its merge into the original. */
sealed interface CopyWorkReply : Inbound {
    val project: String

    /** What the setup printed so far; null once it's over. */
    data class Output(override val project: String, val text: String?) : CopyWorkReply

    /** The setup printed more since it was last read. */
    data class More(override val project: String) : CopyWorkReply

    data class Stopped(override val project: String, val error: String?) : CopyWorkReply

    /** What a merge would bring; null when the copy can't be merged. */
    data class Merge(override val project: String, val merge: CopyMerge?) : CopyWorkReply

    data class Merged(override val project: String, val error: String?, val conflicts: Boolean) :
        CopyWorkReply
}

internal val copyWorkParsers = parsers {
    put("copySetupOutput") { o -> CopyWorkReply.Output(o.str("project"), o.string("output")) }
    put("copySetupMore") { o -> CopyWorkReply.More(o.str("project")) }
    put("stopCopySetup") { o ->
        CopyWorkReply.Stopped(o.str("project"), o.failure("Couldn't stop the setup."))
    }
    put("copyMerge") { o ->
        CopyWorkReply.Merge(o.str("project"), o.obj("merge")?.let(CopyMerge::parse))
    }
    put("copyMergeInto") { o ->
        CopyWorkReply.Merged(
            project = o.str("project"),
            error = o.failure("Couldn't merge it."),
            conflicts = o.bool("conflicts") ?: false
        )
    }
}
