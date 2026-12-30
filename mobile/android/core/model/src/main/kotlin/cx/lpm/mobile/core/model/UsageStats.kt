package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

// Wire mirror of the desktop `AgentUsageStats` (src-tauri/agent_usage.rs, camelCase
// JSON). Token counts can reach the billions, so they're read as 64-bit, and every
// count is read like NSNumber's integer value: any number, truncated.

private fun JsonObject.stat(key: String): Long = numberLong(key) ?: 0

private fun JsonObject.statInt(key: String): Int = stat(key).toInt()

private fun JsonObject.tokens(key: String): UsageTokens =
    UsageTokens.parse(obj(key) ?: JsonObject(emptyMap()))

/**
 * One bucket of token counts. `inputTokens` ALREADY includes the cached input
 * (cacheCreation + cacheRead); `cacheCreation1hInputTokens ⊆ cacheCreationInputTokens`;
 * `reasoningTokens ⊆ outputTokens`; `totalTokens = inputTokens + outputTokens`.
 */
data class UsageTokens(
    val inputTokens: Long,
    val cachedInputTokens: Long,
    val cacheCreationInputTokens: Long,
    val cacheCreation1hInputTokens: Long,
    val cacheReadInputTokens: Long,
    val outputTokens: Long,
    val reasoningTokens: Long,
    val totalTokens: Long
) {
    companion object {
        fun parse(o: JsonObject): UsageTokens = UsageTokens(
            inputTokens = o.stat("inputTokens"),
            cachedInputTokens = o.stat("cachedInputTokens"),
            cacheCreationInputTokens = o.stat("cacheCreationInputTokens"),
            cacheCreation1hInputTokens = o.stat("cacheCreation1hInputTokens"),
            cacheReadInputTokens = o.stat("cacheReadInputTokens"),
            outputTokens = o.stat("outputTokens"),
            reasoningTokens = o.stat("reasoningTokens"),
            totalTokens = o.stat("totalTokens")
        )
    }
}

/**
 * Tokens aggregated under one key — a provider, a project, or a model. Model rows
 * carry their provider, and fast-mode usage arrives as its own row with `fast` set,
 * as does usage billed at the model's long-context rates with `longContext`.
 */
data class UsageBreakdown(
    val key: String,
    val label: String,
    val sessions: Int,
    val tokens: UsageTokens,
    val provider: String?,
    val fast: Boolean,
    val longContext: Boolean = false
) {
    val id: String
        get() = key + (if (fast) "#fast" else "") + (if (longContext) "#long" else "")

    companion object {
        fun parse(o: JsonObject): UsageBreakdown = UsageBreakdown(
            key = o.string("key").orEmpty(),
            label = o.string("label").orEmpty(),
            sessions = o.statInt("sessions"),
            tokens = o.tokens("tokens"),
            provider = o.string("provider"),
            fast = o.bool("fast") ?: false,
            longContext = o.bool("longContext") ?: false
        )
    }
}

/**
 * One day's token totals, split by provider, for the activity chart. [models] prices
 * the day on its own, for the Token activity widget.
 */
data class UsageDaily(
    // "YYYY-MM-DD"
    val date: String,
    val claudeTokens: Long,
    val codexTokens: Long,
    val totalTokens: Long,
    val models: List<UsageDailyModel> = emptyList()
) {
    val id: String get() = date

    companion object {
        fun parse(o: JsonObject): UsageDaily = UsageDaily(
            date = o.string("date").orEmpty(),
            claudeTokens = o.stat("claudeTokens"),
            codexTokens = o.stat("codexTokens"),
            totalTokens = o.stat("totalTokens"),
            models = o.list("models", UsageDailyModel::parse)
        )
    }
}

/**
 * One model's tokens within a day; fast-mode and long-context usage arrive as rows
 * of their own, as in [AgentStats.models].
 */
data class UsageDailyModel(
    val provider: String,
    val model: String,
    val tokens: UsageTokens,
    val fast: Boolean,
    val longContext: Boolean
) {
    companion object {
        fun parse(o: JsonObject): UsageDailyModel = UsageDailyModel(
            provider = o.string("provider").orEmpty(),
            model = o.string("model").orEmpty(),
            tokens = o.tokens("tokens"),
            fast = o.bool("fast") ?: false,
            longContext = o.bool("longContext") ?: false
        )
    }
}

/**
 * One recent agent session (`startedAt`/`lastAt` are unix **milliseconds**). [machine]
 * is the computer that ran it ("local" or a paired one's slug), set when several
 * computers' sessions are listed together. [models] is what each of its models used,
 * for its cost; empty from a Mac that doesn't say.
 */
data class UsageSession(
    val provider: String,
    val project: String,
    val model: String,
    val startedAt: Long,
    val lastAt: Long,
    val tokens: UsageTokens,
    val machine: String? = null,
    val models: List<UsageDailyModel> = emptyList()
) {
    val id: String get() = provider + "\n" + project + "\n" + model + "\n" + startedAt

    companion object {
        fun parse(o: JsonObject): UsageSession = UsageSession(
            provider = o.string("provider").orEmpty(),
            project = o.string("project").orEmpty(),
            model = o.string("model").orEmpty(),
            startedAt = o.stat("startedAt"),
            lastAt = o.stat("lastAt"),
            tokens = o.tokens("tokens"),
            machine = o.string("machine"),
            models = o.list("models", UsageDailyModel::parse)
        )
    }
}

/**
 * A computer the Stats screen can show: the Mac itself ("local") or one it pairs
 * with, with its total for the period once read. [error] says why it is out of
 * the "all" total.
 */
data class UsageMachine(
    val id: String,
    val name: String,
    val platform: String,
    val headless: Boolean?,
    val local: Boolean,
    val connected: Boolean,
    val totalTokens: Long?,
    val error: String?
) {
    val isLinuxHost: Boolean get() = platform == "linux" && headless != false
    val isCounted: Boolean get() = connected && error == null

    companion object {
        fun parse(o: JsonObject): UsageMachine = UsageMachine(
            id = o.string("id").orEmpty(),
            name = o.string("name").orEmpty(),
            platform = o.string("platform").orEmpty(),
            headless = o.bool("headless"),
            local = o.bool("local") ?: false,
            connected = o.bool("connected") ?: false,
            totalTokens = o.numberLong("totalTokens"),
            error = o.string("error")
        )
    }
}

/** How many history files each provider contributed (for the footer note). */
data class UsageSource(val provider: String, val files: Int) {
    val id: String get() = provider

    companion object {
        fun parse(o: JsonObject): UsageSource = UsageSource(
            provider = o.string("provider").orEmpty(),
            files = o.statInt("files")
        )
    }
}

/**
 * The full stats snapshot for a period. `models` drives the cost estimate;
 * `providers`/`projects` the breakdowns; `daily` the chart. [machine] is whose usage
 * it is ("all", "local" or a slug; null from a Mac that predates picking, which only
 * answers for itself), picked from [machines], this Mac first. [hours] is today by the
 * hour ("YYYY-MM-DDTHH"), from a `days: 1` answer; [copies] names each copy's original.
 */
data class AgentStats(
    val generatedAt: Long,
    val days: Int,
    val sessions: Int,
    val totals: UsageTokens,
    val providers: List<UsageBreakdown>,
    val projects: List<UsageBreakdown>,
    val models: List<UsageBreakdown>,
    val daily: List<UsageDaily>,
    val recentSessions: List<UsageSession>,
    val sources: List<UsageSource>,
    val machine: String? = null,
    val machines: List<UsageMachine> = emptyList(),
    val hours: List<UsageDaily> = emptyList(),
    val copies: Map<String, String> = emptyMap()
) {
    companion object {
        fun parse(o: JsonObject, reply: JsonObject = JsonObject(emptyMap())): AgentStats =
            AgentStats(
                generatedAt = o.stat("generatedAt"),
                days = o.statInt("days"),
                sessions = o.statInt("sessions"),
                totals = o.tokens("totals"),
                providers = o.list("providers", UsageBreakdown::parse),
                projects = o.list("projects", UsageBreakdown::parse),
                models = o.list("models", UsageBreakdown::parse),
                daily = o.list("daily", UsageDaily::parse),
                recentSessions = o.list("recentSessions", UsageSession::parse),
                sources = o.list("sources", UsageSource::parse),
                machine = reply.string("machine"),
                machines = reply.list("machines", UsageMachine::parse),
                hours = o.list("hours", UsageDaily::parse),
                copies = o.stringMap("copies").orEmpty()
            )
    }
}
