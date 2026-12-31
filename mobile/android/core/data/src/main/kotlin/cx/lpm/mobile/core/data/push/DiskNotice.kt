package cx.lpm.mobile.core.data.push

/**
 * The notification that a Mac is low on disk space, in its own words. A tap opens the
 * card that frees space there (iOS `DiskNotice`).
 */
data class DiskNotice(val title: String, val body: String) {
    companion object {
        /** Where a tap leads, in place of the Mac's own page. */
        const val TARGET = "disk"
        const val TITLE = "diskTitle"
        const val BODY = "diskBody"
        private const val OLDER_TITLE = "is low on disk space"

        /** An older Mac doesn't mark it as [low], so its title says so. */
        fun of(key: String, low: Boolean, title: String, body: String): DiskNotice? =
            DiskNotice(title, body).takeIf {
                key == PushMacNotice.DISK_KEY && (low || title.endsWith(OLDER_TITLE))
            }
    }
}
