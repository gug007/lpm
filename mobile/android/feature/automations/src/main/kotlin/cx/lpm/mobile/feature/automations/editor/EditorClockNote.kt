package cx.lpm.mobile.feature.automations.editor

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationHostClock
import cx.lpm.mobile.feature.automations.format.AutomationTimes

/**
 * Whose clock the form's times are, once that isn't this phone's: "Times are
 * build-server's (UTC). 09:00 there is 13:00 here." A schedule the form only shows is
 * [job]'s own.
 */
fun editorClockNote(
    draft: JobEditorDraft,
    job: AutomationJob?,
    known: List<AutomationMachine>,
    clock: AutomationClock
): String? {
    val times = when {
        draft.keptSchedule != null -> job?.let(AutomationTimes::of)

        draft.scheduleMode == ScheduleMode.Time -> AutomationTimes.daily(
            atMinutes = parseTimeMinutes(draft.time) ?: 0,
            untilMinutes = draft.untilTime.takeIf { draft.randomWindow }?.let(::parseTimeMinutes),
            days = draft.days
        )

        else -> null
    }
    return times?.let { AutomationHostClock.of(draft.machines, known)?.note(it, clock) }
}
