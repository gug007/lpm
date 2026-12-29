package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationsPause
import cx.lpm.mobile.core.model.hasOnOffSwitch
import cx.lpm.mobile.core.model.pauseNow
import java.time.LocalTime
import java.time.ZonedDateTime

/** "until 11:12", "until tomorrow at 09:00", or "" when nobody knows. */
fun AutomationsPause.untilText(now: AutomationClock): String {
    val at = until ?: return ""
    val day = now.dayWord(at).takeUnless { it == "today" }?.let { "$it at " }.orEmpty()
    return "until $day${now.time(at)}"
}

/** Only the pause keeps it from starting by itself. */
fun AutomationJob.isPaused(now: AutomationClock, project: String? = null): Boolean =
    enabled && hasOnOffSwitch && pauseNow(now.now.epochSecond) != null &&
        !automationOnHold(this, project)

/** How long Pause all lasts, as its menu offers it; [until] null is until you resume them. */
data class AutomationPauseChoice(val label: String, val note: String, val until: Long?) {
    companion object {
        fun all(clock: AutomationClock): List<AutomationPauseChoice> {
            val now = clock.now.atZone(clock.zone)
            fun timed(label: String, date: ZonedDateTime): AutomationPauseChoice {
                val until = date.toEpochSecond()
                return AutomationPauseChoice(label, "Until ${clock.time(until)}", until)
            }
            val morning = nextMorning(now)
            val today = morning.toLocalDate() == now.toLocalDate()
            return listOf(
                timed("For an hour", now.plusHours(1)),
                timed(if (today) "Until this morning" else "Until tomorrow morning", morning),
                AutomationPauseChoice("Until I resume them", "Nothing starts by itself", null)
            )
        }

        /** The next 9 in the morning that is at least an hour away, as the desktop's. */
        private fun nextMorning(now: ZonedDateTime): ZonedDateTime {
            val nine = now.with(LocalTime.of(MORNING_HOUR, 0))
            return if (nine.isBefore(now.plusHours(1))) nine.plusDays(1) else nine
        }

        private const val MORNING_HOUR = 9
    }
}
