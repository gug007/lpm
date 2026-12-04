package cx.lpm.mobile.core.designsystem.component

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmColors

/**
 * A note, tip or warning the words call out, as GitHub's five alerts name them: its icon
 * beside its first line, its kind's name in its colour leading the words, and no box
 * around it (iOS `CalloutKind`). The desktop's remarkCallouts.ts and MessageCallout.
 */
enum class CalloutKind(val label: String, @param:DrawableRes val icon: Int) {
    Note("Note", R.drawable.ic_info),
    Tip("Tip", R.drawable.ic_lightbulb),
    Important("Important", R.drawable.ic_feedback),
    Warning("Warning", R.drawable.ic_warning),
    Caution("Caution", R.drawable.ic_report);

    fun color(colors: LpmColors): Color = when (this) {
        Note -> colors.blue
        Tip -> colors.green
        Important -> colors.purple
        Warning -> colors.orange
        Caution -> colors.red
    }

    companion object {
        private val alerts = entries.associateBy { it.name.lowercase() }

        /** The words an agent opens a callout with, "Danger" being a caution. */
        private val named = alerts + ("danger" to Caution)

        private val ALERT = Regex("""\[!([A-Za-z]+)\][ \t]*(.*)""")
        private val LABELED = listOf(
            Regex("""\*\*([A-Za-z]+)\s*:\s*\*\*\s*([\s\S]*)"""),
            Regex("""\*\*([A-Za-z]+)\*\*\s*:\s*([\s\S]*)"""),
            Regex("""([A-Za-z]+)\s*:\s*([\s\S]*)""")
        )
        private const val WARNING_SIGN = '⚠'
        private const val EMOJI_STYLE = '️'

        /** A GitHub alert's marker line, `[!WARNING]` and any title after it. */
        fun alert(line: String): Pair<CalloutKind, String>? {
            val match = ALERT.matchEntire(line) ?: return null
            val kind = alerts[match.groupValues[1].lowercase()] ?: return null
            return kind to match.groupValues[2].trim()
        }

        /**
         * A paragraph that opens with a kind's name and a colon, `**Warning:**`,
         * `**Warning**:` or `Warning:`, or with the warning sign: its kind and the words
         * after, their first letter a capital.
         */
        fun labeled(paragraph: String): Pair<CalloutKind, String>? {
            for (pattern in LABELED) {
                val match = pattern.matchEntire(paragraph) ?: continue
                val kind = named[match.groupValues[1].lowercase()] ?: continue
                return kind to capitalized(match.groupValues[2])
            }
            if (paragraph.firstOrNull() == WARNING_SIGN) {
                val rest = paragraph.dropWhile {
                    it == WARNING_SIGN || it == EMOJI_STYLE || it == ' '
                }
                return Warning to capitalized(rest)
            }
            return null
        }

        private fun capitalized(text: String): String = text.replaceFirstChar { it.uppercase() }
    }
}
