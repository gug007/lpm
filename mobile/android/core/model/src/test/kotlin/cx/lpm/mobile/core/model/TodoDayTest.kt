package cx.lpm.mobile.core.model

import java.time.LocalDate
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TodoDayTest {
    private val friday: LocalDate = LocalDate.of(2026, 12, 11)

    @Test
    fun `the quick ones count from today`() {
        assertEquals("2026-12-12", TodoDayChoice.Tomorrow.day(friday).toString())
        assertEquals("2026-12-14", TodoDayChoice.Monday.day(friday).toString())
        assertEquals("2026-12-25", TodoDayChoice.TwoWeeks.day(friday).toString())
        assertEquals("2027-01-11", TodoDayChoice.Month.day(friday).toString())
        assertNull(TodoDayChoice.AnyDay.day(friday))
        assertNull(TodoDayChoice.Pick.day(friday))
    }

    @Test
    fun `on a Monday, Monday is the next one, and a short month ends where it ends`() {
        val monday = LocalDate.of(2026, 12, 14)
        assertEquals("2026-12-21", TodoDayChoice.Monday.day(monday).toString())
        assertEquals(
            "2027-02-28",
            TodoDayChoice.Month.day(LocalDate.of(2027, 1, 31)).toString()
        )
    }

    @Test
    fun `a day is named by the choice that stands for it`() {
        assertEquals(TodoDayChoice.AnyDay, TodoDayChoice.of("", friday))
        assertEquals(TodoDayChoice.TwoWeeks, TodoDayChoice.of("2026-12-25", friday))
        assertEquals(TodoDayChoice.Pick, TodoDayChoice.of("2026-12-29", friday))
        val sunday = LocalDate.of(2026, 12, 13)
        assertEquals(TodoDayChoice.Tomorrow, TodoDayChoice.of("2026-12-14", sunday))
    }

    @Test
    fun `labels name the year only a year or more away`() {
        fun short(day: String) = TodoDay.short(day, friday, Locale.US)
        assertEquals("Dec 29", short("2026-12-29"))
        assertEquals("Dec 10", short("2027-12-10"))
        assertEquals("Dec 11, 2027", short("2027-12-11"))
        assertEquals("Tue, Dec 29", TodoDay.withWeekday("2026-12-29", friday, Locale.US))
        assertEquals("December 29", TodoDay.spoken("2026-12-29", friday, Locale.US))
        assertEquals("someday", short("someday"))
    }
}
