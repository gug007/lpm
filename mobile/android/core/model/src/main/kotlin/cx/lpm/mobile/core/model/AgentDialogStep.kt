package cx.lpm.mobile.core.model

/** Which of several questions an agent asks at once is on screen, and its short name. */
data class AgentDialogStep(val number: Int, val total: Int, val name: String)

/**
 * Which of a form's questions is on screen. Null for a question of its own, on the
 * last step, whose title says what it is, and where none shows as current.
 */
val AgentDialog.step: AgentDialogStep?
    get() {
        val tabs = tabs?.takeIf { it.size > 2 } ?: return null
        val at = tabs.indexOfFirst { it.current }
        if (at < 0 || at == tabs.lastIndex) return null
        return AgentDialogStep(at + 1, tabs.size - 1, tabs[at].label)
    }
