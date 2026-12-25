package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationZone
import cx.lpm.mobile.feature.automations.editor.JobEditorDraft
import cx.lpm.mobile.feature.automations.editor.ScheduleMode
import cx.lpm.mobile.feature.automations.editor.editorClockNote
import cx.lpm.mobile.feature.automations.job
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import kotlinx.serialization.json.JsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * An automation that runs on a computer in another time zone: whose clock its times are,
 * and when that is on this phone. The desktop's hostClock.test.ts.
 */
class AutomationClockNoteTest {
    private val dubai = ZoneId.of("Asia/Dubai")
    private val utc = AutomationZone("UTC", 0)
    private val newYork = AutomationZone("America/New_York", -240)
    private val tokyo = AutomationZone("Asia/Tokyo", 540)
    private val macInDubai = AutomationZone("Asia/Dubai", 240)
    private val locale = Locale.getDefault()

    @Before
    fun english() = Locale.setDefault(Locale.US)

    @After
    fun restore() = Locale.setDefault(locale)

    private fun unix(iso: String) = Instant.parse(iso).epochSecond

    private fun clock(now: String, here: ZoneId = dubai) = AutomationClock(Instant.parse(now), here)

    private fun scheduled(schedule: String, machine: String = "srv", more: String = "") = job(
        """"schedule":{$schedule},"machines":[{"id":"$machine","name":"build-server"}]$more"""
    )

    private fun known(server: AutomationZone?, mac: AutomationZone? = macInDubai) = listOf(
        AutomationMachine("mac", "Studio", here = true, timeZone = mac),
        AutomationMachine("srv", "build-server", here = false, timeZone = server)
    )

    private fun host(job: AutomationJob, known: List<AutomationMachine>) =
        AutomationHostClock.of(job.machines.map { it.id }, known)

    private fun note(
        schedule: String,
        zone: AutomationZone?,
        now: String = MORNING,
        here: ZoneId = dubai
    ): String? {
        val job = scheduled(schedule)
        return host(job, known(zone))?.note(AutomationTimes.of(job), clock(now, here))
    }

    private fun slots(
        schedule: String,
        zone: AutomationZone,
        after: String,
        count: Int = 1
    ): List<String> {
        val found = mutableListOf<String>()
        AutomationTimes.of(scheduled(schedule)).firstSlot(unix(after), zone.zone) {
            found += Instant.ofEpochSecond(it.at).toString()
            found.size == count
        }
        return found
    }

    @Test
    fun `the note says whose times they are and what one is here`() {
        assertEquals(
            "Times are build-server's (UTC). 09:00 there is 13:00 here.",
            note(DAILY, utc)
        )
        assertEquals(
            "Times are build-server's (New York). 01:00 there is 10:00 here.",
            note(""""mode":"calendar","atMinutes":60""", newYork)
        )
        assertEquals(
            "Times are build-server's (UTC). 22:00 there is 02:00 here, the next day.",
            note(""""mode":"calendar","atMinutes":1320""", utc)
        )
        assertEquals(
            "Times are build-server's (UTC). 09:00 there is 13:00 here.",
            note(""""mode":"cron","cron":"0 9 * * *"""", utc)
        )
    }

    @Test
    fun `nothing is said while the clocks agree or from an older Mac`() {
        assertNull(note(DAILY, macInDubai))
        assertNull(note(DAILY, AutomationZone("Europe/Samara", 240)))
        assertNull(note(DAILY, AutomationZone("", 240)))
        assertNull(note(DAILY, null))
        assertNull(note(""""mode":"manual"""", utc))
        assertNull(note(""""mode":"event","on":"mailReceived"""", utc))
        assertNull(note(""""mode":"interval","everySecs":14400""", utc))
    }

    @Test
    fun `two clocks that agree today say from when they won't`() {
        val phoenix = AutomationZone("America/Phoenix", -420)
        val losAngeles = ZoneId.of("America/Los_Angeles")
        assertEquals(
            "Times are build-server's (Phoenix). From Sun, Nov 1, 09:00 there is 08:00 here.",
            note(DAILY, phoenix, now = "2026-10-20T12:00:00Z", here = losAngeles)
        )
        assertEquals(
            "Times are build-server's (Phoenix). 09:00 there is 08:00 here.",
            note(DAILY, phoenix, now = "2026-12-20T12:00:00Z", here = losAngeles)
        )
    }

    @Test
    fun `the clock is the paired Mac's unless another computer comes first`() {
        val machines = known(tokyo, mac = utc)
        assertEquals(
            "Times are this Mac's (UTC). 09:00 there is 13:00 here.",
            AutomationHostClock.of(emptyList(), machines)
                ?.note(AutomationTimes.of(scheduled(DAILY)), clock(MORNING))
        )
        fun computer(vararg ids: String) = AutomationHostClock.of(ids.toList(), machines)?.computer
        assertEquals("build-server", computer("srv", "mac"))
        assertEquals("this Mac", computer("mac", "srv"))
        assertEquals("this Mac", computer("any"))
        assertNull(computer("gone"))
    }

    @Test
    fun `runs follow their own daylight saving both ways`() {
        assertEquals(
            listOf("2026-10-31T13:00:00Z", "2026-11-01T14:00:00Z", "2026-11-02T14:00:00Z"),
            slots(DAILY, newYork, "2026-10-31T10:00:00Z", 3)
        )
        assertEquals(
            listOf("2027-03-13T14:00:00Z", "2027-03-14T13:00:00Z", "2027-03-15T13:00:00Z"),
            slots(DAILY, newYork, "2027-03-13T10:00:00Z", 3)
        )
        assertEquals(
            "Times are build-server's (New York). 09:00 there is 17:00 here.",
            note(DAILY, newYork, now = "2026-10-31T10:00:00Z")
        )
        assertEquals(
            "Times are build-server's (New York). 09:00 there is 18:00 here.",
            note(DAILY, newYork, now = "2026-11-01T10:00:00Z")
        )
    }

    @Test
    fun `a skipped and a repeated time are read as the scheduler does`() {
        assertEquals(
            listOf("2027-03-14T07:30:00Z"),
            slots(""""mode":"calendar","atMinutes":150""", newYork, "2027-03-14T05:00:00Z")
        )
        assertEquals(
            listOf("2026-11-01T05:30:00Z"),
            slots(""""mode":"calendar","atMinutes":90""", newYork, "2026-11-01T04:30:00Z")
        )
        assertEquals(
            listOf("2026-11-01T07:00:00Z"),
            slots(""""mode":"calendar","atMinutes":120""", newYork, "2026-11-01T04:30:00Z")
        )
    }

    @Test
    fun `days are counted on its calendar`() {
        // Dec 26 in Tokyo, still Dec 25 here.
        val now = "2026-12-25T15:30:00Z"
        val saturday = listOf("2026-12-26T00:00:00Z")
        assertEquals(saturday, slots(""""mode":"cron","cron":"0 9 26 12 *"""", tokyo, now))
        assertEquals(saturday, slots("""$DAILY,"days":["sat"]""", tokyo, now))
        assertEquals(saturday, slots("""$DAILY,"onDates":["2026-12-26"]""", tokyo, now))
    }

    @Test
    fun `the other ways to name a day`() {
        fun first(rule: String, count: Int = 1) = slots("$DAILY,$rule", utc, NOON, count)
        assertEquals(listOf("2027-01-15T09:00:00Z"), first(""""monthDays":[15]"""))
        assertEquals(listOf("2026-12-31T09:00:00Z"), first(""""lastDay":true"""))
        assertEquals(listOf("2027-01-04T09:00:00Z"), first(""""nth":"first","nthOf":"mon""""))
        assertEquals(listOf("2026-12-31T09:00:00Z"), first(""""nth":"last","nthOf":"weekday""""))
        assertEquals(listOf("2027-01-03T09:00:00Z"), first(""""nth":"third","nthOf":"day""""))
        assertEquals(
            listOf("2026-12-31T09:00:00Z", "2027-01-31T09:00:00Z", "2027-02-28T09:00:00Z"),
            first(""""monthDays":[31],"shortMonths":"last"""", 3)
        )
        assertEquals(
            listOf("2026-12-25T09:00:00Z", "2026-12-25T17:30:00Z", "2026-12-26T09:00:00Z"),
            slots("""$DAILY,"alsoAtMinutes":[1050]""", utc, MORNING, 3)
        )
        assertEquals(
            listOf(
                "2026-12-25T09:00:00Z",
                "2026-12-25T13:00:00Z",
                "2026-12-25T17:00:00Z",
                "2026-12-26T09:00:00Z"
            ),
            slots(WORK_HOURS, utc, MORNING, 4)
        )
    }

    @Test
    fun `cron lines`() {
        fun first(line: String) = slots(""""mode":"cron","cron":"$line"""", utc, NOON).single()
        assertEquals("2026-12-25T17:30:00Z", first("30 9,17 * * mon-fri"))
        assertEquals("2026-12-25T11:00:00Z", first("*/15 11-12 * * *"))
        assertEquals("2027-01-01T09:00:00Z", first("0 9 13 * fri"))
        assertEquals("2027-02-01T09:00:00Z", first("0 9 1 feb 7"))
        assertEquals("2026-12-27T00:00:00Z", first("@weekly"))
        assertNull(AutomationCron.parse("0 9 * *"))
        assertNull(AutomationCron.parse("0 25 * * *"))
        assertNull(AutomationCron.parse("0 9 * * 5-1"))
    }

    /** What the Mac, in Dubai, sends: its own 09:00, which is 05:00 UTC. */
    private fun next(
        schedule: String,
        zone: AutomationZone?,
        now: String,
        nextFireAt: String,
        mac: AutomationZone = macInDubai,
        machine: String = "srv",
        here: ZoneId = dubai
    ): AutomationNextRun? = AutomationNextRun.of(
        scheduled(schedule, machine, ""","nextFireAt":${unix(nextFireAt)}"""),
        known(zone, mac),
        clock(now, here)
    )

    private fun AutomationNextRun?.at() = this?.let { Instant.ofEpochSecond(it.slot.at).toString() }

    @Test
    fun `another computer's next run is worked out by its clock, not the Mac's`() {
        // 09:00 has gone by on the Mac, not on the server.
        val run = next(DAILY, utc, now = MORNING, nextFireAt = "2026-12-26T05:00:00Z")
        assertEquals("2026-12-25T09:00:00Z", run.at())
        assertEquals("13:00 here, in 3 hours", run?.inList())
        assertEquals("in 3 hours", run?.relative())
        // The phone keeps the server's time, so there's one clock to show; the moment is
        // still the server's.
        val there = next(
            DAILY,
            utc,
            now = MORNING,
            nextFireAt = "2026-12-26T05:00:00Z",
            here = ZoneId.of("UTC")
        )
        assertEquals("2026-12-25T09:00:00Z", there.at())
        assertNull(there?.zone)
        assertEquals("in 3 hours", there?.inList())
    }

    @Test
    fun `the Mac's own next run is as it says`() {
        val run = next(
            DAILY,
            tokyo,
            now = MORNING,
            nextFireAt = "2026-12-25T09:02:00Z",
            mac = utc,
            machine = "mac"
        )
        assertEquals("2026-12-25T09:02:00Z", run.at())
        assertEquals("13:02 here, in 3 hours", run?.inList())
        val older = next(DAILY, null, now = MORNING, nextFireAt = "2026-12-26T05:00:00Z")
        assertEquals("2026-12-26T05:00:00Z", older.at())
        assertEquals("in 23 hours", older?.inList())
        assertEquals("Tomorrow at 9:00 AM", older?.onClock()?.plain())
    }

    @Test
    fun `both times are said, with the day here when it is another`() {
        fun said(minutes: Int) = next(
            """"mode":"calendar","atMinutes":$minutes""",
            utc,
            now = MORNING,
            nextFireAt = "2026-12-26T05:00:00Z"
        )?.onClock()?.plain()
        assertEquals("Fri at 9:00 AM (1:00 PM here)", said(540))
        assertEquals("Fri at 10:00 PM (Sat 2:00 AM here)", said(1320))
    }

    @Test
    fun `a time drawn elsewhere is said as its window`() {
        val run = next(WINDOW, utc, now = MORNING, nextFireAt = "2026-12-25T08:00:00Z")
        assertEquals(
            "Fri between 9:00 AM and 5:00 PM (1:00 PM–9:00 PM here)",
            run?.onClock()?.plain()
        )
        assertEquals("13:00–21:00 here, in 3 hours", run?.inList())
    }

    @Test
    fun `a run only the other computer can tell isn't guessed`() {
        val now = "2026-12-25T11:00:00Z"
        val tomorrow = "2026-12-26T08:00:00Z"
        listOf("""$DAILY,"pickDays":2""", WINDOW, WORK_HOURS).forEach {
            assertNull(next(it, utc, now, tomorrow))
            assertNotNull(next(it, utc, now, tomorrow, machine = "mac"))
        }
    }

    @Test
    fun `the row and the pill go by the computer that runs it`() {
        val next = ""","nextFireAt":${unix("2026-12-26T05:00:00Z")}"""
        val daily = scheduled(DAILY, more = next)
        assertEquals(
            "Every day at 09:00 · 13:00 here, in 3 hours",
            automationStatusText(daily, clock(MORNING), known(utc))
        )
        assertEquals("Next run in 3 hours", pill(daily))
        val drawn = scheduled("""$DAILY,"pickDays":2""", more = next)
        assertEquals(automationScheduleText(drawn), pill(drawn))
        assertEquals(
            automationScheduleText(drawn),
            automationStatusText(drawn, clock(MORNING), known(utc))
        )
    }

    private fun pill(job: AutomationJob) =
        automationPillText(job, clock(MORNING), machines = known(utc))

    @Test
    fun `the editor's times are the form's`() {
        var draft = JobEditorDraft(machines = listOf("srv"), time = "18:30")
        fun said(job: AutomationJob? = null) =
            editorClockNote(draft, job, known(utc), clock(MORNING))
        assertEquals("Times are build-server's (UTC). 18:30 there is 22:30 here.", said())
        draft = draft.copy(randomWindow = true, untilTime = "19:00")
        assertEquals("Times are build-server's (UTC). 18:30 there is 22:30 here.", said())
        draft = draft.copy(keptSchedule = JsonObject(emptyMap()))
        assertEquals(
            "Times are build-server's (UTC). 09:00 there is 13:00 here.",
            said(scheduled(""""mode":"cron","cron":"0 9 * * *""""))
        )
        assertNull(said())
        draft = draft.copy(keptSchedule = null, scheduleMode = ScheduleMode.Interval)
        assertNull(said())
        draft = draft.copy(scheduleMode = ScheduleMode.Manual)
        assertNull(said())
        draft = draft.copy(scheduleMode = ScheduleMode.Time, machines = listOf("mac"))
        assertNull(said())
    }

    @Test
    fun `a zone is named by its place or its offset`() {
        assertEquals("UTC", AutomationZone("Etc/UTC", 0).label)
        assertEquals("Buenos Aires", AutomationZone("America/Argentina/Buenos_Aires", -180).label)
        assertEquals("UTC+5:30", AutomationZone("", 330).label)
        assertEquals("UTC-4", AutomationZone("", -240).label)
        assertTrue(AutomationZone("Mars/Olympus", 120).zone == ZoneId.of("+02:00"))
    }

    /** The space before AM is a narrow one on some Javas. */
    private fun String.plain() = replace('\u202F', ' ')

    private companion object {
        const val MORNING = "2026-12-25T06:00:00Z"
        const val NOON = "2026-12-25T10:00:00Z"
        const val DAILY = """"mode":"calendar","atMinutes":540"""
        const val WINDOW = """$DAILY,"untilMinutes":1020"""
        const val WORK_HOURS =
            """"mode":"interval","everySecs":14400,"fromMinutes":540,"untilMinutes":1020"""
    }
}
