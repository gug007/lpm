package cx.lpm.mobile.feature.terminal.composer

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * What History puts in the field: a picked prompt goes after what's typed, not over
 * it, and the toast offers the draft back.
 */
internal class HistoryPicks(private val field: CommandField) {
    private val mutable = MutableStateFlow<ComposerRestore?>(null)

    /** The draft before the last pick went after it, while the toast offers it back. */
    val restore: StateFlow<ComposerRestore?> = mutable.asStateFlow()

    /** True when [picked] went after a draft in tab [tab], which the toast now offers back. */
    fun pick(picked: String, tab: String?): Boolean {
        val before = field.text
        if (before.isBlank()) {
            field.replace(picked)
            return false
        }
        field.replace(before + (if (before.endsWith("\n")) "\n" else "\n\n") + picked)
        if (tab == null) return false
        mutable.value = ComposerRestore(tab, before)
        return true
    }

    fun dismiss() {
        mutable.value = null
    }
}
