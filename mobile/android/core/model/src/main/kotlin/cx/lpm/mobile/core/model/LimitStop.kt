package cx.lpm.mobile.core.model

import java.time.ZoneId
import java.util.Locale
import kotlin.math.roundToLong
import kotlinx.serialization.json.JsonObject

/**
 * Why a Claude tab stopped, as the Mac lists it with the terminal (iOS `LimitStop`): its
 * account's limit, the account put on hold, or one model's weekly limit; and where the
 * conversation can go on. Also a run on Codex, Gemini or OpenCode whose plan ran out.
 * Worded as the desktop's bar words it.
 */
data class LimitStop(
    /** "limit", "hold" or "model". */
    val kind: String,
    val account: String,
    val accountLabel: String,
    /** "fiveHour" or "weekly", with "limit". */
    val window: String?,
    val model: String?,
    /** Unix seconds; 0 when unknown or for a hold. */
    val resetsAt: Long,
    val offer: Offer?,
    val firstFree: FirstFree?,
    /** The agent that ran out ("codex"); null for a Claude account. */
    val agent: String? = null,
    /** The rest come from a Mac with "limitWays". With "model": where Switch to goes. */
    val switchTo: SwitchTo? = null,
    /** With "limit": when `continueAtReset` would go on, in unix millis. */
    val continueAt: Long? = null,
    val continues: Continues? = null,
    /**
     * With [continueAt]: how many tabs the limit stopped, this one included, when
     * `continueAtReset` can take them all.
     */
    val alike: Int? = null
) {
    data class Offer(
        val account: String,
        val label: String,
        val fiveHour: Double?,
        val weekly: Double?,
        /** Every account with room is close to a limit; this one has the most. */
        val near: Boolean
    )

    data class FirstFree(val account: String, val label: String, val resetsAt: Long)

    /** The Claude model `continueWithModel` switches to. */
    data class SwitchTo(val model: String, val label: String)

    /** What is set for the reset, off with `queuedRemove`. */
    data class Continues(val id: String, val at: Long)

    /** The stop alone, as a Mac without "limitWays" lists it. */
    val plain: LimitStop
        get() = copy(switchTo = null, continueAt = null, continues = null, alike = null)

    /** "Main login hit its weekly limit", "Main login was put on hold". */
    val headline: String
        get() = when (kind) {
            "hold" -> "$accountLabel was put on hold"

            "model" -> "$accountLabel hit its weekly ${model ?: "model"} limit"

            else -> {
                val name = when (window) {
                    "fiveHour" -> "5-hour"
                    "weekly" -> "weekly"
                    else -> "usage"
                }
                "$accountLabel hit its $name limit"
            }
        }

    /** "resets in 2d 14h"; empty for a hold or an unknown reset. `now` is unix millis. */
    fun reset(now: Double): String = resetText(resetsAt, now)

    /** Where the conversation can go, or why it can't. */
    fun detail(now: Double): String = when (kind) {
        "hold" -> HOLD_DETAIL

        "model" ->
            "This account still works with other models." +
                if (switchTo == null) " Type /model to switch." else ""

        else -> if (agent != null) {
            AGENT_DETAIL
        } else {
            offer?.let { offer ->
                val room = if (offer.near) "has the most room" else "has room"
                val used = listOf(
                    "5-hour" to offer.fiveHour,
                    "weekly" to offer.weekly
                ).mapNotNull { (name, pct) ->
                    pct?.let { "$name ${it.roundToLong()}%" }
                }
                (listOf("${offer.label} $room") + used).joinToString(" · ")
            } ?: firstFree?.let { first ->
                val span = resetShort(first.resetsAt, now)
                val wait = if (span == "now") "now" else "in $span"
                if (span.isEmpty()) {
                    "Every account is at a limit."
                } else {
                    "Every account is at a limit. ${first.label} resets first, $wait."
                }
            } ?: "No other account in your list has room."
        }
    }

    /** A limit or model stop is over once its window resets; a hold, with no reset, lasts. */
    fun holds(now: Double): Boolean = resetsAt == 0L || resetsAt * 1000.0 > now

    /**
     * When the bar offers to continue at the reset; null while it [moves] to an account
     * with room, or is set already.
     */
    fun continuesAt(moves: Boolean): Long? =
        continueAt.takeIf { kind == "limit" && !moves && continues == null }

    companion object {
        fun parse(o: JsonObject?): LimitStop? {
            val kind = o?.string("kind")?.takeIf { it.isNotEmpty() } ?: return null
            return LimitStop(
                kind = kind,
                account = o.string("account").orEmpty(),
                accountLabel = o.string("accountLabel").orEmpty(),
                window = o.string("window"),
                model = o.string("model"),
                resetsAt = o.numberLong("resetsAt") ?: 0,
                offer = o.obj("offer")?.let { f ->
                    val account = f.string("account")?.takeIf { it.isNotEmpty() } ?: return@let null
                    Offer(
                        account = account,
                        label = f.string("label") ?: account,
                        fiveHour = f.number("fiveHour"),
                        weekly = f.number("weekly"),
                        near = f.bool("near") ?: false
                    )
                },
                firstFree = o.obj("firstFree")?.let { f ->
                    val account = f.string("account")?.takeIf { it.isNotEmpty() } ?: return@let null
                    FirstFree(account, f.string("label") ?: account, f.numberLong("resetsAt") ?: 0)
                },
                agent = o.string("agent")?.takeIf { it.isNotEmpty() },
                switchTo = o.obj("switchTo")?.let { s ->
                    val model = s.string("model")?.takeIf { it.isNotEmpty() } ?: return@let null
                    SwitchTo(model, s.string("label") ?: model)
                },
                continueAt = o.numberLong("continueAt")?.takeIf { it > 0 },
                continues = o.obj("continues")?.let { c ->
                    val id = c.string("id")?.takeIf { it.isNotEmpty() } ?: return@let null
                    Continues(id, c.numberLong("at") ?: return@let null)
                },
                alike = o.int("alike")?.takeIf { it > 1 }
            )
        }

        /**
         * "at 3:00 PM" today, "tomorrow 3:00 PM" after, "Thu 3:00 PM" further on; [clock] is
         * the time of [at].
         */
        fun whenWords(
            at: Long,
            clock: String,
            now: Long,
            zone: ZoneId = ZoneId.systemDefault(),
            locale: Locale = Locale.getDefault()
        ): String = when (val day = talkDayLabel(at, now, zone, locale)) {
            "Today" -> "at $clock"
            "Tomorrow" -> "tomorrow $clock"
            else -> "$day $clock"
        }
    }
}

private const val AGENT_DETAIL = "Another AI can write it instead."

private const val HOLD_DETAIL = "Account switching is paused. " +
    "Conversations stay on their account until you turn switching back on."
