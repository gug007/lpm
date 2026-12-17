package cx.lpm.mobile.wear.ui

import android.content.Context
import android.text.format.DateFormat
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.wear.R

/**
 * The tile's and complication's words for the last list (iOS `NeedsYouWidgetView`):
 * how many need you, the first of them, and how old an old list is.
 */
class GlanceWords(private val context: Context, private val glance: WatchGlance?) {
    val count: Int get() = glance?.items?.size ?: 0

    private val noMac: Boolean get() = glance?.noMac == true

    /** "2 need you", or "Nothing needs you", or that the phone has no Mac. */
    val needYou: String
        get() = if (count == 0) {
            context.getString(
                if (noMac) R.string.wear_no_mac_short else R.string.wear_nothing_short
            )
        } else {
            context.resources.getQuantityString(R.plurals.wear_need_you, count, count)
        }

    /** "lpm" alone with nothing waiting, else "needs you" beside the count. */
    val countLabel: String
        get() = if (count == 0) {
            context.getString(R.string.wear_lpm)
        } else {
            context.getString(
                if (count ==
                    1
                ) {
                    R.string.wear_needs_you_label
                } else {
                    R.string.wear_need_you_label
                }
            )
        }

    /** "lpm: 2 need you", in one line. */
    val inline: String
        get() = if (count == 0) {
            context.getString(if (noMac) R.string.wear_lpm_no_mac else R.string.wear_lpm_nothing)
        } else {
            context.getString(R.string.wear_lpm_line, needYou)
        }

    /** "lpm · 2 need you" above the first of them, orange while one blocks. */
    val heading: String
        get() = if (count == 0) {
            context.getString(R.string.wear_lpm)
        } else {
            context.getString(R.string.wear_lpm_heading, needYou)
        }

    val blocking: Boolean get() = (glance?.blocking ?: 0) > 0

    val firstTitle: String? get() = glance?.items?.firstOrNull()?.title

    val firstHeadline: String? get() = glance?.items?.firstOrNull()?.headline

    /** "Updated 3:42 PM": when an old list came, at the time it came. */
    val updated: String?
        get() = glance?.updated?.let {
            context.getString(
                R.string.wear_updated_at,
                DateFormat.getTimeFormat(context).format(it)
            )
        }
}
