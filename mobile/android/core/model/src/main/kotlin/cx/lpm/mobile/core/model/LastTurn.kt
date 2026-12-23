package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What the last turn an agent took changed (`gitTurnFiles`): the files as it left them
 * ([head]) against the files as it started ([base]), two copies the Mac saves around
 * every turn. [at] is when it started, in milliseconds.
 */
data class LastTurn(
    val base: String,
    val head: String,
    val at: Long,
    val agent: String,
    /** Still going: [head] is the files now. */
    val running: Boolean,
    val files: List<GitFile>
) {
    /** "Claude Code’s turn, 5m ago" */
    fun heading(nowSeconds: Long): String {
        val whose = if (agent.isEmpty()) "The turn" else "${AIRetry.agentName(agent)}’s turn"
        return "$whose, ${if (running) "still going" else relativeAgo(at / 1000, nowSeconds)}"
    }

    companion object {
        fun parse(o: JsonObject): LastTurn? {
            return LastTurn(
                base = o.string("base") ?: return null,
                head = o.string("head") ?: return null,
                at = o.long("at") ?: 0,
                agent = o.string("agent").orEmpty(),
                running = o.bool("running") == true,
                files = o.objects("files").orEmpty().map(GitFile::parse)
            )
        }
    }
}
