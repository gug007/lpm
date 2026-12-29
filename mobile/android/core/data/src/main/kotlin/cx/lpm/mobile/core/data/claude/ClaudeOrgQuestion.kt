package cx.lpm.mobile.core.data.claude

/**
 * Asked before a project, or one conversation, goes onto an account an organization may
 * pay for, as the desktop does: one tap in a menu shouldn't put personal work on the
 * company's bill.
 */
data class ClaudeOrgQuestion(
    /** The account's name. */
    val account: String,
    val use: Use,
    val then: () -> Unit
) {
    sealed interface Use {
        data class Project(val name: String) : Use

        data object Conversation : Use

        data object Session : Use
    }
}
