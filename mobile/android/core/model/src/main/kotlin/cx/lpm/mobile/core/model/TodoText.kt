package cx.lpm.mobile.core.model

/**
 * A to-do's text in words and images (iOS `TodoText`). An image rides in it as its
 * path on the Mac, bare or in the double quotes a paste gives one with spaces; the
 * desktop reads it the same way (todoImages.ts) and shows each as "Image N".
 */
object TodoText {
    /** [image] is the image's path, numbered by [index] from 1 through the text; null for words. */
    data class Part(val text: String, val image: String?, val index: Int)

    private val imageExtensions = listOf(
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tif", ".tiff", ".heic", ".heif", ".svg"
    )

    fun label(index: Int): String = "Image $index"

    fun parts(text: String, first: Int = 1): List<Part> {
        val out = mutableListOf<Part>()
        var index = first
        var last = 0
        var at = 0
        while (true) {
            val start = (at until text.length).firstOrNull { !text[it].isWhitespace() } ?: break
            val (end, word) = quoted(text, start) ?: run {
                val end =
                    (start until text.length).firstOrNull { text[it].isWhitespace() } ?: text.length
                end to text.substring(start, end)
            }
            if (isImage(word)) {
                if (last < start) out += Part(text.substring(last, start), null, 0)
                out += Part(text.substring(start, end), word, index++)
                last = end
            }
            at = end
        }
        if (last < text.length) out += Part(text.substring(last), null, 0)
        return out
    }

    /** The text with each image named the way the desktop's chip reads. */
    fun labeled(text: String, first: Int = 1): String =
        parts(text, first).joinToString("") { part ->
            part.image?.let { label(part.index) }
                ?: part.text
        }

    fun images(text: String): List<String> = parts(text).mapNotNull { it.image }

    /** The path in a double-quoted word starting at [start], and where the word ends. */
    private fun quoted(text: String, start: Int): Pair<Int, String>? {
        if (text[start] != '"') return null
        val path = StringBuilder()
        var i = start + 1
        while (i < text.length) {
            val c = text[i]
            when {
                c == '"' -> {
                    val end = i + 1
                    return if (end == text.length ||
                        text[end].isWhitespace()
                    ) {
                        end to path.toString()
                    } else {
                        null
                    }
                }

                c == '\n' || c == '\r' -> return null

                c == '\\' && i + 1 < text.length && (text[i + 1] == '"' || text[i + 1] == '\\') -> {
                    path.append(text[i + 1])
                    i += 2
                    continue
                }

                else -> path.append(c)
            }
            i++
        }
        return null
    }

    private fun isImage(path: String): Boolean {
        val lower = path.lowercase()
        if (imageExtensions.none { lower.endsWith(it) }) return false
        return path.startsWith("/") || path.startsWith("\\\\") || isDrivePath(path)
    }

    private fun isDrivePath(path: String): Boolean =
        path.length >= 3 && path[0].isLetter() && path[0].code < 128 && path[1] == ':' &&
            (path[2] == '\\' || path[2] == '/')
}
