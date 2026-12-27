package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.HistorySearch

/**
 * Demo handlers for the paged message-History screen (query/paging, favorites, folders,
 * drafts, delete).
 */
internal fun DemoServer.registerHistoryHandlers() {
    seedHistoryFixtures()

    register("historyQuery") { o ->
        val project = o.string("project")?.takeIf { it.isNotEmpty() }
        val search = o.string("search").orEmpty()
        val favoritesOnly = o.bool("favoritesOnly") ?: false
        val folder = o.string("folder")?.takeIf { it.isNotEmpty() }
        var items: List<DemoWorld.HistoryMessage> = world.historyMessages
        if (project != null) {
            val original = world.originalName(project)
            items = items.filter { world.originalName(it.project) == original }
        }
        // A prompt sent several times is one row, where it was last sent.
        var rows = items.groupBy(::historyPrompt).values.map(::HistoryRow)
        if (favoritesOnly) {
            rows = rows.filter { it.message.favorite }
        } else if (folder != null) {
            rows = rows.filter { it.message.folder == folder }
        }
        rows = rows
            .filter { HistorySearch.matches(search, listOf(it.message.text, it.message.project)) }
            .sortedWith(compareBy(latestSend) { it.message })
        val before = o.dict("before")
        val at = before?.get("at").numberValue()
        val seq = before?.get("seq").numberValue()
        if (at != null && seq != null) {
            rows = rows.filter { (message) ->
                message.at < at || (message.at == at && message.seq < seq)
            }
        }
        val page = rows.take(60)
        push(
            mapOf(
                "t" to "historyQuery",
                "items" to page.map { historyItemDict(it.message) + ("sends" to it.sends) },
                "hasMore" to (rows.size > page.size)
            )
        )
    }

    register("historySaveDraft") { o ->
        val text = o.string("message") ?: o.dict("message")?.string("text")
        if (settleDraft(o.string("draft"), text ?: "", o.string("project") ?: "")) {
            push(mapOf("t" to "historySaveDraft", "ok" to true))
            return@register
        }
        val nowMs = nowMillis()
        val seq = (world.historyMessages.maxOfOrNull { it.seq } ?: 0) + 1
        world.historyMessages.add(
            DemoWorld.HistoryMessage(
                id = "hm-$seq",
                text = text ?: "",
                timestamp = nowMs,
                kind = "draft",
                project = o.string("project") ?: "",
                at = nowMs,
                seq = seq
            )
        )
        push(mapOf("t" to "historySaveDraft", "ok" to true))
    }

    register("historyToggleFavorite") { o ->
        val id = o.string("id") ?: return@register
        val sends = historySends(id, o.string("scope"))
        if (sends.isEmpty()) {
            push(
                mapOf(
                    "t" to "historyToggleFavorite",
                    "id" to id,
                    "ok" to false,
                    "error" to "Message not found."
                )
            )
            return@register
        }
        val favorite = sends.none { it.favorite }
        for (message in sends) message.favorite = favorite
        push(
            mapOf(
                "t" to "historyToggleFavorite",
                "id" to id,
                "ok" to true,
                "favorite" to favorite
            )
        )
    }

    register("historySetFolder") { o ->
        val id = o.string("id") ?: return@register
        val sends = historySends(id, o.string("scope"))
        if (sends.isEmpty()) {
            push(mapOf("t" to "historySetFolder", "ok" to false, "error" to "Message not found."))
            return@register
        }
        val folder = o.string("folder")?.takeIf { it.isNotEmpty() }
        for (message in sends) message.folder = folder
        push(mapOf("t" to "historySetFolder", "ok" to true))
    }

    register("historyDelete") { o ->
        val id = o.string("id") ?: return@register
        val sends = historySends(id, o.string("scope"))
        val others = sends.filter { it.id != id }.sortedWith(latestSend)
        var deleted = sends.firstOrNull { it.id == id }?.let(::historyItemDict)
        if (deleted != null && others.isNotEmpty()) {
            deleted = deleted + ("others" to others.map(::historyItemDict))
        }
        world.historyMessages.removeAll(sends)
        push(mapOf("t" to "historyDelete", "ok" to true, "deleted" to deleted))
    }

    register("historyRestore") { o ->
        val given = o.dict("message")
        if (given == null || given.string("id").isNullOrEmpty()) {
            push(mapOf("t" to "historyRestore", "ok" to false, "error" to "Message not found."))
            return@register
        }
        for (m in listOf(given) + given.dicts("others").orEmpty()) {
            val id = m.string("id") ?: continue
            if (world.historyMessages.any { it.id == id }) continue
            world.historyMessages.add(
                DemoWorld.HistoryMessage(
                    id = id,
                    text = m.string("text") ?: "",
                    timestamp = m["timestamp"].numberValue() ?: 0,
                    favorite = m.bool("favorite") ?: false,
                    folder = m.string("folder")?.takeIf { f ->
                        world.historyFolders.any { it.id == f }
                    },
                    kind = m.string("kind") ?: "sent",
                    project = m.string("project") ?: "",
                    at = m["at"].numberValue() ?: 0,
                    seq = m["seq"].numberValue()?.toInt() ?: 0
                )
            )
        }
        push(mapOf("t" to "historyRestore", "ok" to true))
    }

    registerHistoryFolderHandlers()
}

/**
 * A prompt opened from the saved draft [id], stored in that draft's place, sent or saved
 * again; false when it came from none.
 */
internal fun DemoServer.settleDraft(
    id: String?,
    text: String,
    project: String,
    sent: Boolean = false
): Boolean {
    val message = world.historyMessages.firstOrNull { it.id == id && it.kind == "draft" }
        ?: return false
    val nowMs = nowMillis()
    message.text = text
    message.project = project
    message.timestamp = nowMs
    message.at = nowMs
    if (sent) message.kind = "sent"
    return true
}

private fun DemoServer.registerHistoryFolderHandlers() {
    register("historyFolders") {
        val folders = world.historyFolders.sortedWith(
            compareBy(localizedCaseInsensitive) {
                it.name
            }
        )
        push(mapOf("t" to "historyFolders", "folders" to folders.map { historyFolderDict(it) }))
    }

    register("historyCreateFolder") { o ->
        val name = (o.string("name") ?: "").trimmingWhitespacesAndNewlines()
        if (name.isEmpty()) {
            push(
                mapOf(
                    "t" to "historyCreateFolder",
                    "ok" to false,
                    "error" to "Folder name can't be empty."
                )
            )
            return@register
        }
        val existing = world.historyFolders.firstOrNull { it.name.equals(name, ignoreCase = true) }
        if (existing != null) {
            push(
                mapOf(
                    "t" to "historyCreateFolder",
                    "ok" to true,
                    "folder" to historyFolderDict(existing)
                )
            )
            return@register
        }
        val taken = world.historyFolders.mapNotNull { it.id.drop("folder-".length).toIntOrNull() }
        val next = (taken.maxOrNull() ?: 0) + 1
        val folder = DemoWorld.HistoryFolder(id = "folder-$next", name = name)
        world.historyFolders.add(folder)
        push(
            mapOf("t" to "historyCreateFolder", "ok" to true, "folder" to historyFolderDict(folder))
        )
    }

    register("historyRenameFolder") { o ->
        val name = (o.string("name") ?: "").trimmingWhitespacesAndNewlines()
        val folder = world.historyFolders.firstOrNull { it.id == o.string("id") }
        if (name.isNotEmpty()) folder?.name = name
        push(mapOf("t" to "historyRenameFolder", "ok" to true))
    }

    register("historyDeleteFolder") { o ->
        val byId = o.string("id")
        val byName = o.string("name")
        val folder = world.historyFolders.firstOrNull {
            (byId != null && it.id == byId) || (byName != null && it.name == byName)
        }
        if (folder != null) {
            for (m in world.historyMessages) if (m.folder == folder.id) m.folder = null
            world.historyFolders.removeAll { it.id == folder.id }
        }
        push(mapOf("t" to "historyDeleteFolder", "ok" to true))
    }
}

// prompts sent more than once

private val latestSend =
    compareByDescending<DemoWorld.HistoryMessage> { it.at }.thenByDescending { it.seq }

/** The same for every send of a prompt; a draft is one of its own. */
private fun historyPrompt(m: DemoWorld.HistoryMessage): Pair<String, String?> =
    m.text to m.id.takeIf { m.kind == "draft" }

private data class HistoryRow(val message: DemoWorld.HistoryMessage, val sends: Int) {
    constructor(sends: List<DemoWorld.HistoryMessage>) : this(
        sends.sortedWith(latestSend).let { sorted ->
            sorted.first().copy(
                favorite = sorted.any { it.favorite },
                folder = sorted.firstNotNullOfOrNull { it.folder }
            )
        },
        sends.size
    )
}

/** The sends of a prompt: in its project and the copies of it, or in every one. */
private fun DemoServer.historySends(id: String, scope: String?): List<DemoWorld.HistoryMessage> {
    val message = world.historyMessages.firstOrNull { it.id == id } ?: return emptyList()
    val project = world.originalName(message.project)
    return world.historyMessages.filter {
        historyPrompt(it) == historyPrompt(message) &&
            (scope == "all" || world.originalName(it.project) == project)
    }
}

// history fixtures + builders

private class HistorySeed(
    val minutesAgo: Int,
    val text: String,
    val project: String,
    val kind: String = "sent",
    val favorite: Boolean = false,
    val folder: String? = null
)

private fun DemoServer.seedHistoryFixtures() {
    val nowMs = nowMillis()
    val checkout = "folder-1"
    world.historyFolders = mutableListOf(DemoWorld.HistoryFolder(id = checkout, name = "Checkout"))

    val newestFirst = mutableListOf(
        HistorySeed(
            18,
            "Investigate the flaky checkout e2e — start with the payment mock timeouts",
            "storefront",
            "draft"
        ),
        HistorySeed(
            42,
            "Fix the checkout button spacing on mobile",
            "storefront",
            folder = checkout
        ),
        HistorySeed(
            95,
            "Handle declined cards gracefully in the checkout flow",
            "storefront",
            favorite = true,
            folder = checkout
        ),
        HistorySeed(
            160,
            "Add rate limiting middleware to the gateway",
            "api-gateway",
            favorite = true
        ),
        HistorySeed(230, "Write unit tests for lib/payments.ts", "storefront", folder = checkout),
        HistorySeed(310, "Fix the flicker when switching tabs on Android", "mobile-app"),
        HistorySeed(
            420,
            "Refactor CheckoutForm to use react-hook-form",
            "storefront",
            favorite = true,
            folder = checkout
        ),
        HistorySeed(560, "Draft a post about the Astro migration", "blog"),
        HistorySeed(700, "Fix Button focus ring in dark mode", "design-system"),
        HistorySeed(840, "Add loading skeletons to the product grid", "storefront"),
        HistorySeed(1_000, "Return 429 with Retry-After when the limiter trips", "api-gateway"),
        HistorySeed(
            1_200,
            "Plan the Q3 component audit — list components missing dark mode",
            "design-system",
            "draft"
        ),
        HistorySeed(1_400, "Why is the cart badge not updating after adding an item?", "storefront")
    )

    for (pass in 0 until 2) {
        historyFiller.forEachIndexed { i, (text, project) ->
            val age = 1_600 + (pass * historyFiller.size + i) * 710
            newestFirst.add(HistorySeed(age, text, project))
        }
    }

    world.historyMessages = newestFirst.reversed().mapIndexedTo(mutableListOf()) { i, e ->
        val at = nowMs - e.minutesAgo * 60_000L
        DemoWorld.HistoryMessage(
            id = "hm-${i + 1}",
            text = e.text,
            timestamp = at,
            favorite = e.favorite,
            folder = e.folder,
            kind = e.kind,
            project = e.project,
            at = at,
            seq = i + 1
        )
    }
}

private val historyFiller = listOf(
    "Add empty state to the order history page" to "storefront",
    "Optimize product images with next/image" to "storefront",
    "Add a promo code field to the cart summary" to "storefront",
    "Debounce the header search input" to "storefront",
    "Migrate the product page to server components" to "storefront",
    "Add Apple Pay to the payment options" to "storefront",
    "Tighten Lighthouse scores on the landing page" to "storefront",
    "Fix the hydration warning on the cart drawer" to "storefront",
    "Add structured logging with request IDs" to "api-gateway",
    "Write a health check that verifies upstream connectivity" to "api-gateway",
    "Profile the proxy hot path and cut allocations" to "api-gateway",
    "Add graceful shutdown on SIGTERM" to "api-gateway",
    "Cache upstream auth lookups for a minute" to "api-gateway",
    "Add pull to refresh on the feed screen" to "mobile-app",
    "Persist auth tokens in the secure store" to "mobile-app",
    "Profile app startup and trim the bundle" to "mobile-app",
    "Fix the keyboard avoiding view on the login screen" to "mobile-app",
    "Add RSS feed generation" to "blog",
    "Fix code block overflow on small screens" to "blog",
    "Add reading time estimates to post headers" to "blog",
    "Set up OG image generation for posts" to "blog",
    "Add a Tooltip component with keyboard support" to "design-system",
    "Document the color tokens in Storybook" to "design-system",
    "Add size variants to the TextField component" to "design-system",
    "Write visual regression tests for Button states" to "design-system"
)

private fun historyItemDict(m: DemoWorld.HistoryMessage): Dict {
    val d = mutableMapOf<String, Any?>(
        "id" to m.id,
        "text" to m.text,
        "images" to emptyMap<String, String>(),
        "timestamp" to m.timestamp,
        "favorite" to m.favorite,
        "kind" to m.kind,
        "project" to m.project,
        "at" to m.at,
        "seq" to m.seq
    )
    m.folder?.let { d["folder"] = it }
    return d
}

private fun DemoServer.historyFolderDict(f: DemoWorld.HistoryFolder): Dict {
    val count = world.historyMessages.filter { it.folder == f.id }.distinctBy(::historyPrompt).size
    return mapOf("id" to f.id, "name" to f.name, "count" to count)
}
