package cx.lpm.mobile.core.model

import java.util.Locale
import kotlinx.serialization.json.JsonObject

/**
 * The Mac's disk while it's low on space (`disk` in PROTOCOL.md): what is free, what
 * comes back by itself once it's freed, and how freeing it goes (iOS `MacDisk`).
 */
data class MacDisk(
    val low: Boolean = false,
    val free: Long? = null,
    /** Null until the Mac has added it up; no bytes when it isn't worth it. */
    val comesBack: ComesBack? = null,
    val cleaning: Cleaning? = null,
    /** The last one started from a phone. */
    val cleaned: Cleaned? = null
) {
    data class Group(val name: String, val bytes: Long)

    /** [groups] has the biggest first. */
    data class ComesBack(val bytes: Long, val groups: List<Group>)

    /** [name] is what goes now: "web · target". */
    data class Cleaning(val freed: Long, val of: Long, val name: String) {
        val fraction: Float get() = if (of > 0) (freed.toFloat() / of).coerceAtMost(1f) else 0f
        val line: String get() = "${size(freed)} of ${size(of)}"
    }

    data class Cleaned(val freed: Long, val problem: String?)

    /** "14.2 GB is free. What comes back by itself makes room for 37.2 GB more." */
    fun line(noun: String): String {
        val more = when {
            cleaning != null -> "Freed ${cleaning.line} so far."

            comesBack == null -> "Adding up what comes back by itself…"

            comesBack.bytes > 0 ->
                "What comes back by itself makes room for ${size(comesBack.bytes)} more."

            else -> "Open Disk space on the $noun to choose what else can go."
        }
        return listOfNotNull(free?.let { "${size(it)} is free." }, more).joinToString(" ")
    }

    /** The card's button; null when there is nothing to free from here. */
    val button: String?
        get() = when {
            cleaning != null -> "Show Progress…"
            else -> comesBack?.bytes?.takeIf { it > 0 }?.let { "Free ${size(it)}…" }
        }

    companion object {
        fun lowTitle(macName: String): String =
            "${macName.replaceFirstChar(Char::uppercaseChar)} is low on disk space"

        fun parse(o: JsonObject): MacDisk = MacDisk(
            low = o.bool("low") ?: false,
            free = o.long("free"),
            comesBack = o.obj("comesBack")?.let { found ->
                ComesBack(
                    bytes = found.long("bytes") ?: 0,
                    groups = found.objects("groups").orEmpty().mapNotNull { group ->
                        val name = group.string("name") ?: return@mapNotNull null
                        group.long("bytes")?.let { Group(name, it) }
                    }
                )
            },
            cleaning = o.obj("cleaning")?.let {
                Cleaning(
                    freed = it.long("freed") ?: 0,
                    of = it.long("of") ?: 0,
                    name = it.string("name").orEmpty()
                )
            },
            cleaned = o.obj("cleaned")?.let {
                Cleaned(freed = it.long("freed") ?: 0, problem = it.string("problem"))
            }
        )

        /** As the Mac's Disk space page says it: "14.2 GB", "2 GB", "250 MB". */
        fun size(bytes: Long): String {
            val gb = bytes / 1e9
            return when {
                gb >= 99.95 -> "%.0f GB".format(Locale.ROOT, gb)
                gb >= 0.9995 -> "%.1f GB".format(Locale.ROOT, gb).replace(".0 ", " ")
                else -> "${bytes / 1_000_000} MB"
            }
        }
    }
}
