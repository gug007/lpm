package cx.lpm.mobile.core.web

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive

/**
 * The calls into terminal.html, the same ones the iOS view makes. Output and
 * composed text cross as base64(UTF-8), so nothing needs escaping.
 */
internal object TerminalScripts {
    /** The handlers WebTerminalView registers, i.e. every `post(…)` in terminal.html. */
    val handlers =
        listOf(
            "input",
            "enter",
            "resize",
            "ready",
            "submitted",
            "openPath",
            "openURL",
            "extent",
            "find",
            "selection",
            "lastCommand"
        )

    const val REVIVE = "window.lpmRevive()"
    const val SNAPSHOT = "window.lpmSnapshot()"
    const val FOCUS = "document.querySelector('textarea')?.focus()"
    const val BLUR = "document.activeElement?.blur()"

    fun feed(bytes: ByteArray) = "window.lpmFeed('${JsLiteral.base64(bytes)}')"

    /** `cols` is the PTY's width, which the replay was drawn at. */
    fun seed(data: String, cols: Int) = "window.lpmSeed('${JsLiteral.base64(data)}', $cols)"

    /** The PTY's size, for the page to keep to while the phone doesn't set it; 0 when it does. */
    fun follow(cols: Int, rows: Int) = "window.lpmFollow($cols, $rows)"

    fun showSaved(text: String) = "window.lpmShowSaved('${JsLiteral.base64(text)}')"

    /**
     * [agent] is the CLI the terminal's tab runs, "" for none. [covered]: the chat shows
     * instead of the terminal, so the message is held from a panel open in there, and from
     * the shell once the agent has [ended].
     */
    fun submit(text: String, agent: String, covered: Boolean = false, ended: Boolean = false) =
        "window.lpmSubmit('${JsLiteral.base64(text)}', ${JsLiteral.string(agent)}, " +
            "$covered, $ended)"

    fun setInsets(top: Int, bottom: Int) = "window.lpmSetInsets($top, $bottom)"

    fun setFontSize(px: Int) = "window.lpmSetFontSize($px)"

    fun setTheme(theme: TerminalTheme) = with(theme) {
        "window.lpmSetTheme('$background','$foreground','$cursor','$selection','$ansi')"
    }

    fun capture(lines: Int) = "window.lpmCapture($lines)"

    const val LAST_OUTPUT = "window.lpmLastOutput()"

    /** `step` is "type" while the query is typed, else "next" or "prev". */
    fun find(query: String, step: String) = "window.lpmFind('${JsLiteral.base64(query)}', '$step')"

    const val FIND_CLEAR = "window.lpmFindClear()"

    /** `evaluateJavascript` hands results back as JSON; anything but a string reads as "". */
    fun captured(result: String?): String {
        val value = try {
            result?.let(Json::parseToJsonElement)
        } catch (_: IllegalArgumentException) {
            null
        }
        return (value as? JsonPrimitive)?.takeIf { it.isString }?.content ?: ""
    }
}
