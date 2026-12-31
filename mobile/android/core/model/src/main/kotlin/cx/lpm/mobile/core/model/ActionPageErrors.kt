package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/**
 * One error or failed request of a mini app's page, however many times it came (iOS
 * `ActionPageError`).
 */
data class ActionPageError(
    val key: Int,
    val kind: Kind,
    val message: String,
    /** What a failed request asked for, "GET https://…"; empty for the rest. */
    val request: String,
    val file: String,
    val line: Int?,
    val column: Int?,
    val stack: String,
    val count: Int
) {
    /** In the order they broke the page: crashes, then failed requests, then what it logged. */
    enum class Kind(val wire: String, val label: String, val rank: Int) {
        Error("error", "Uncaught error", 0),
        Rejection("rejection", "Unhandled promise rejection", 0),
        Console("console", "console.error", 2),
        Request("request", "Failed request", 1)
    }

    /** Where it was: the whole path, or just the file. */
    fun place(short: Boolean = false): String {
        if (file.isEmpty()) return ""
        val name = if (short) file.split('/').lastOrNull { it.isNotEmpty() } ?: file else file
        return listOfNotNull(name, line, column.takeIf { line != null }).joinToString(":")
    }

    /** A failed request on one line, which its scheme would only take room on. */
    val shortRequest: String get() = request.replace(SCHEME, "$1")

    /** All of it, as the open row shows it. */
    val details: String
        get() = listOf(message, request, place(), stack)
            .filter { it.isNotEmpty() }
            .joinToString("\n\n")

    /** As an agent is told it. */
    val told: String
        get() = listOf(
            "${kind.label}${if (count > 1) " ($count times)" else ""}: $message",
            request,
            if (file.isEmpty()) "" else "at ${place()}",
            if (stack.isEmpty()) "" else "Stack:\n$stack"
        ).filter { it.isNotEmpty() }.joinToString("\n")

    private companion object {
        val SCHEME = Regex("(^|\\s)https?://")
    }
}

/**
 * What went wrong on a mini app's page, as `page-errors.js` in it tells (iOS
 * `ActionPageErrors`). The page could post one itself, so what arrives is text, cut in
 * size and number here.
 */
data class ActionPageErrors(
    val errors: List<ActionPageError> = emptyList(),
    /** How many came that aren't in [errors]. */
    val more: Int = 0,
    /** Made up anew by each document, so two pages' keys never mix. */
    private val page: String = "",
    private val left: String = ""
) {
    val worstFirst: List<ActionPageError> get() = errors.sortedBy { it.kind.rank }

    /**
     * With what the page posted. The first report of an error is whole; a later one says
     * only how many times it came by then.
     */
    fun take(message: String): ActionPageErrors {
        if (message.length > MAX_REPORT) return this
        val sent = runCatching { Json.parseToJsonElement(message) }.getOrNull()
        val report = sent.asObject()?.obj(CHANNEL)
        val from = report?.string("page")?.takeIf { it != left } ?: return this
        val kept = (if (from == page) errors else emptyList()).toMutableList()
        report.objects("errors").orEmpty().take(MAX_ERRORS).forEach { told ->
            val key = told.int("key") ?: return@forEach
            val count = (told.int("count") ?: 1).coerceAtLeast(1)
            val known = kept.indexOfFirst { it.key == key }
            if (known >= 0) {
                kept[known] = kept[known].copy(count = count)
            } else if (kept.size < MAX_ERRORS) {
                error(key, count, told)?.let(kept::add)
            }
        }
        val more = (report.int("more") ?: 0).coerceAtLeast(0)
        return copy(errors = kept, more = more, page = from)
    }

    fun cleared(): ActionPageErrors = copy(errors = emptyList(), more = 0)

    /** Another page takes this one's place; what this one still had to say is dropped. */
    fun startedOver(): ActionPageErrors = ActionPageErrors(left = page)

    private fun error(key: Int, count: Int, told: JsonObject): ActionPageError? {
        val kind = ActionPageError.Kind.entries.find { it.wire == told.string("kind") }
            ?: return null
        fun text(field: String, max: Int): String {
            val said = told.string(field).orEmpty().trimmingWhitespace()
            return if (said.length > max) said.take(max) + "…" else said
        }
        return ActionPageError(
            key = key,
            kind = kind,
            message = text("message", MAX_MESSAGE).ifEmpty { "An error with no message" },
            request = text("request", MAX_REQUEST),
            file = text("file", MAX_FILE),
            line = told.int("line"),
            column = told.int("column"),
            stack = text("stack", MAX_STACK),
            count = count
        )
    }

    companion object {
        /** The one field of what `page-errors.js` posts. */
        const val CHANNEL = "lpmPageErrors"
        private const val MAX_REPORT = 64 * 1024
        private const val MAX_ERRORS = 50
        private const val MAX_MESSAGE = 1000
        private const val MAX_REQUEST = 521
        private const val MAX_FILE = 500
        private const val MAX_STACK = 4000
    }
}
