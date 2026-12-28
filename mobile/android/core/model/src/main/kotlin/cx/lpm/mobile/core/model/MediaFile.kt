package cx.lpm.mobile.core.model

/** A picture or video on the Mac, told by [version] from the one at the same path before. */
data class MediaFile(val path: String, val version: Long? = null)
