package cx.lpm.mobile.core.model

import java.net.URI

/**
 * A link in a project's About, named from its URL alone as the desktop names it
 * (src/aboutLinks.ts, iOS `AboutLinks`): a ticket's key, "Slack thread", a pull
 * request's number, or else the site.
 */
data class AboutLink(
    val url: String,
    val kind: Kind,
    /** What the link is in a word or two, for a chip or a row. */
    val name: String,
    /** The same as a phrase: "AND-1423 in Jira". */
    val what: String,
    /** The site, without "www.". */
    val host: String,
    /** The site its icon is kept for, host and port, or null for one never asked. */
    val site: String?
) {
    enum class Kind { Jira, Linear, Slack, Pr, Issue, Sentry, Notion, Figma, Web }

    /** The letter shown until the site's icon arrives, or when it has none. */
    val glyph: String
        get() = when (kind) {
            Kind.Jira -> "J"
            Kind.Linear -> "L"
            Kind.Slack -> "#"
            Kind.Sentry -> "S"
            Kind.Notion -> "N"
            Kind.Figma -> "F"
            else -> host.firstOrNull { it.isLetterOrDigit() }?.uppercase() ?: "↗"
        }

    /** Which of the six tile colors the site's letter sits on, the same on iOS. */
    val tileIndex: Int
        get() {
            var h = 0u
            for (c in host) h = h * 31u + c.code.toUInt()
            return (h % 6u).toInt()
        }
}

object AboutLinks {
    /** How many of a row's links show as icons before the rest fold into "+N". */
    const val SHOWN_ON_ROW = 3

    private val urlPattern = Regex("""https?://[^\s<>"'`]+""")
    private const val TRAILING = ".,;:!?)]"

    /** A link written as [name](url) goes by that name. */
    private val namedPattern = Regex("""\[([^\]\n]+)\]\((https?://[^\s)]+)\)""")
    private val linearKey = Regex("""linear\.app/[^/]+/issue/([A-Za-z][A-Za-z0-9]*-\d+)""")
    private val jiraKey = Regex("""/browse/([A-Za-z][A-Za-z0-9]*-\d+)(?:[/?#]|$)""")
    private val githubPull = Regex("""^https?://[^/]+/[^/]+/[^/]+/pull/(\d+)""")
    private val gitlabMerge = Regex("""/-/merge_requests/(\d+)""")
    private val githubIssue = Regex("""^https?://[^/]+/[^/]+/[^/]+/issues/(\d+)""")
    private val gitlabIssue = Regex("""/-/issues/(\d+)""")

    private fun uri(url: String): URI? = runCatching { URI(url) }.getOrNull()

    fun host(url: String): String {
        val u = uri(url)
        val written = url.substringAfter("://").substringBefore('/').substringBefore('?')
        val host = u?.host?.lowercase() ?: written.substringBefore('#').lowercase()
        val port = u?.port?.takeIf { it >= 0 }?.let { ":$it" }.orEmpty()
        return host.removePrefix("www.") + port
    }

    private fun first(pattern: Regex, text: String): String? =
        pattern.find(text)?.groupValues?.get(1)

    private fun endsWith(host: String, domain: String) = host == domain || host.endsWith(".$domain")

    fun parse(raw: String): AboutLink {
        val url = raw.trimmingWhitespace().trimEnd { it in TRAILING }
        val host = host(url)
        val bare = host.substringBefore(':')
        val site = iconSite(url)
        fun make(kind: AboutLink.Kind, name: String, what: String) =
            AboutLink(url, kind, name, what, host, site)
        first(linearKey, url)?.uppercase()?.let {
            return make(AboutLink.Kind.Linear, it, "$it in Linear")
        }
        first(jiraKey, url)?.uppercase()?.let {
            return make(AboutLink.Kind.Jira, it, "$it in Jira")
        }
        if (endsWith(bare, "slack.com") && url.contains("/archives/")) {
            return make(AboutLink.Kind.Slack, "Slack thread", "the Slack thread")
        }
        if (bare == "github.com") {
            first(githubPull, url)?.let {
                return make(AboutLink.Kind.Pr, "#$it", "pull request #$it")
            }
        }
        first(gitlabMerge, url)?.let {
            return make(AboutLink.Kind.Pr, "!$it", "merge request !$it")
        }
        if (bare == "github.com") {
            first(githubIssue, url)?.let {
                return make(AboutLink.Kind.Issue, "#$it", "issue #$it")
            }
        }
        first(gitlabIssue, url)?.let {
            return make(AboutLink.Kind.Issue, "#$it", "issue #$it")
        }
        if (endsWith(bare, "sentry.io")) {
            return make(AboutLink.Kind.Sentry, "Sentry", "the Sentry issue")
        }
        if (endsWith(bare, "notion.so") || endsWith(bare, "notion.site")) {
            return make(AboutLink.Kind.Notion, "Notion", "the Notion page")
        }
        if (endsWith(bare, "figma.com")) {
            return make(AboutLink.Kind.Figma, "Figma", "the Figma file")
        }
        val named = host.ifEmpty { url }
        return make(AboutLink.Kind.Web, named, named)
    }

    /** Each link once, in the order the text has them. */
    fun linksIn(text: String): List<AboutLink> {
        val names = namedPattern.findAll(text).associate {
            it.groupValues[2] to
                it.groupValues[1].trim()
        }
        val seen = mutableSetOf<String>()
        return urlPattern.findAll(text)
            .map { parse(it.value) }
            .filter { it.url.length > "https://".length && seen.add(it.url) }
            .map { link -> names[link.url]?.let { link.copy(name = it, what = it) } ?: link }
            .toList()
    }

    /** The site an icon is kept for: host and port. */
    fun iconSite(url: String): String? {
        val u = uri(url) ?: return null
        val scheme = u.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return null
        val host = u.host?.lowercase()?.ifEmpty { null } ?: return null
        return if (u.port >= 0) "$host:${u.port}" else host
    }
}
