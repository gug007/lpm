package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * One of the buttons or details a turn's reply can show under it, as the desktop's
 * reply footer has them (conversation/replyFooter.ts). Pin, tokens and cost start off.
 */
enum class ReplyFooterItem(val id: String, val label: String) {
    COPY("copy", "Copy"),
    READ("read", "Read Aloud"),
    VIDEO("video", "Explain in a Video"),
    QUOTE("quote", "Quote in Reply"),
    FORK("fork", "Fork Session"),
    PIN("pin", "Pin"),
    WORKED("worked", "Time Worked"),
    FILES("files", "Files Changed"),
    MODEL("model", "Model"),
    EFFORT("effort", "Reasoning Level"),
    TOKENS("tokens", "Tokens"),
    COST("cost", "Cost"),
    TIME("time", "Time");

    val shownByDefault: Boolean get() = this != PIN && this != TOKENS && this != COST

    companion object {
        val buttons = listOf(COPY, READ, VIDEO, QUOTE, FORK, PIN)
        val details = listOf(WORKED, FILES, MODEL, EFFORT, TOKENS, COST, TIME)

        fun of(id: String): ReplyFooterItem? = entries.firstOrNull { it.id == id }
    }
}

/**
 * Which items a reply shows, kept on the phone for every conversation. More always
 * stays, since it holds the rest and the way back here. Saved as only the items
 * turned away from their default, so a default changed later reaches everyone who
 * never touched that item.
 */
@ConsistentCopyVisibility
data class ReplyFooter private constructor(val overrides: Map<ReplyFooterItem, Boolean>) {
    constructor() : this(emptyMap())

    /** `{"time":false,"tokens":true}`, its keys sorted; "" when everything is the default. */
    val raw: String
        get() = if (overrides.isEmpty()) {
            ""
        } else {
            JsonObject(
                overrides.entries.sortedBy { it.key.id }
                    .associate { it.key.id to JsonPrimitive(it.value) }
            ).toString()
        }

    val isDefault: Boolean get() = overrides.isEmpty()

    fun shows(item: ReplyFooterItem): Boolean = overrides[item] ?: item.shownByDefault

    fun with(item: ReplyFooterItem, shown: Boolean): ReplyFooter = ReplyFooter(
        if (shown == item.shownByDefault) overrides - item else overrides + (item to shown)
    )

    companion object {
        /** What [raw] saved; unknown items and choices equal to the default are dropped. */
        fun of(raw: String?): ReplyFooter {
            val saved = raw?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }
                .asObject() ?: return ReplyFooter()
            // All or nothing, as iOS's `as? [String: Bool]` reads it.
            val values = saved.mapValues { it.value.asBool() ?: return ReplyFooter() }
            return ReplyFooter(
                values.mapNotNull { (key, on) ->
                    ReplyFooterItem.of(key)?.takeIf { on != it.shownByDefault }?.let { it to on }
                }.toMap()
            )
        }
    }
}
