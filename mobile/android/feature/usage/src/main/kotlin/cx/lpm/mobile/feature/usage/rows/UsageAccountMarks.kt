package cx.lpm.mobile.feature.usage.rows

import cx.lpm.mobile.core.model.ClaudeInUse
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class UsageAccountMark {
    /** New sessions use this account. */
    @SerialName("current")
    Current,

    /** The rest of the pool, which switching can move to. */
    @SerialName("standby")
    Standby
}

/**
 * The tags of [rows]: whether new sessions use a row's account, or it's in the pool they
 * can switch to. [codex] is the Codex account they use, null for an SSH project. As on the
 * desktop, a tool's lone account needs no tag to tell it apart.
 */
internal class UsageAccountMarks(
    rows: List<UsageRow>,
    private val claude: ClaudeInUse?,
    private val codex: String?
) {
    private val claudeTagged = rows.count { it.account != null } >= 2
    private val codexTagged = rows.count { it.codexAccount != null } >= 2

    fun of(row: UsageRow): UsageAccountMark? {
        if (row.codexAccount != null) {
            return UsageAccountMark.Current.takeIf { codexTagged && row.codexAccount == codex }
        }
        val account = row.account
        if (!claudeTagged || account == null || claude == null) return null
        return when (account) {
            claude.current -> UsageAccountMark.Current
            in claude.standby -> UsageAccountMark.Standby
            else -> null
        }
    }
}
