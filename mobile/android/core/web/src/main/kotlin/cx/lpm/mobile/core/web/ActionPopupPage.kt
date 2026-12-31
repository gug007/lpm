package cx.lpm.mobile.core.web

import android.content.Context

/**
 * The script a popup page gets from the app (PROTOCOL.md, Action popups):
 * `web/popup/bootstrap.js` with its payload in place, put in the page's HTML ahead of
 * the page's own scripts.
 */
internal object ActionPopupPage {
    private const val TOKEN = "__LPM_POPUP_PAYLOAD__"
    private const val BOOTSTRAP = "web/popup/bootstrap.js"
    private const val ERRORS = "web/popup/page-errors.js"
    private const val ERRORS_KEY = "__lpmErrors"

    /** What a page's errors arrive under, in what it posts to [PAGE_BRIDGE]. */
    private const val ERRORS_CHANNEL = "lpmPageErrors"
    const val CLEAR_ERRORS = "window.$ERRORS_KEY && window.$ERRORS_KEY.clear();"

    private val head = Regex("<head(\\s[^>]*)?>", RegexOption.IGNORE_CASE)
    private val html = Regex("<html(\\s[^>]*)?>", RegexOption.IGNORE_CASE)
    private val doctype = Regex("<!doctype[^>]*>", RegexOption.IGNORE_CASE)

    @Volatile private var template: String? = null

    @Volatile private var errorsTemplate: String? = null

    fun template(context: Context): String =
        template ?: read(context, BOOTSTRAP).also { template = it }

    /** `page-errors.js`, which reports what goes wrong on a mini app's page. */
    fun errorsTemplate(context: Context): String =
        errorsTemplate ?: read(context, ERRORS).also { errorsTemplate = it }

    private fun read(context: Context, asset: String): String =
        context.assets.open(asset).use { it.readBytes().toString(Charsets.UTF_8) }

    /** [template] calling itself with [payload], the JSON `window.lpm` starts from. */
    fun bootstrap(template: String, payload: String): String = template.replace(TOKEN, payload)

    /**
     * [page] with [script] first in its head: after the opening `<head>`, else the
     * opening `<html>`, else the doctype, else at the very start.
     */
    fun withScript(page: String, script: String): String = inHead(page, "<script>$script</script>")

    /**
     * [page] with [script] in its head, and ahead of it [errors] (`page-errors.js`), which
     * calls the page [name] and the files under [base] by their paths from it, and is told
     * where the page's own lines are now.
     */
    fun withScripts(
        page: String,
        script: String,
        errors: String,
        name: String,
        base: String
    ): String {
        fun snippet(origin: String) =
            "<script>" + filled(errors, origin) + "</script><script>" + script + "</script>"
        // As many lines, and as long a last one, whatever the script is told.
        val blank = snippet("null")
        val before = page.substring(0, headStart(page))
        val origin = "{\"name\":${literal(name)},\"base\":${literal(base)}," +
            "\"at\":${lines(before) + 1},\"added\":${lines(blank)}," +
            "\"shift\":${lastLine(blank) - lastLine(before)}}"
        return inHead(page, snippet(origin))
    }

    fun isErrorReport(message: String): Boolean = message.startsWith("{\"$ERRORS_CHANNEL\":")

    private fun filled(errors: String, origin: String) = errors
        .replace("__LPM_ERRORS_KEY__", "\"$ERRORS_KEY\"")
        .replace("__LPM_ERRORS_CHANNEL__", "\"$ERRORS_CHANNEL\"")
        .replace("__LPM_ERRORS_PAGE__", origin)

    private fun literal(value: String) = JsLiteral.string(value).replace("<", "\\u003c")

    private fun lines(text: String) = text.count { it == '\n' }

    private fun lastLine(text: String) = text.length - (text.lastIndexOf('\n') + 1)

    private fun headStart(page: String): Int =
        (head.find(page) ?: html.find(page) ?: doctype.find(page))?.range?.last?.plus(1) ?: 0

    private fun inHead(page: String, snippet: String): String {
        val at = headStart(page)
        return page.substring(0, at) + snippet + page.substring(at)
    }
}
