package cx.lpm.mobile.feature.todos

import androidx.compose.material3.ExperimentalMaterial3Api
import java.time.LocalDate
import java.util.TimeZone
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalMaterial3Api::class)
class TodoDayDialogTest {
    private val zone = TimeZone.getDefault()
    private val today = LocalDate.of(2026, 12, 11)

    @After
    fun restoreZone() = TimeZone.setDefault(zone)

    @Test
    fun `a picked day is the one tapped, east and west of UTC`() {
        listOf("Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC").forEach { id ->
            TimeZone.setDefault(TimeZone.getTimeZone(id))
            assertEquals(id, today, pickerDay(today.pickerMillis()))
        }
    }

    @Test
    fun `today and later can be picked, and nothing before`() {
        val dates = FromDay(today)
        assertFalse(dates.isSelectableDate(today.minusDays(1).pickerMillis()))
        assertTrue(dates.isSelectableDate(today.pickerMillis()))
        assertTrue(dates.isSelectableDate(today.plusYears(2).pickerMillis()))
        assertFalse(dates.isSelectableYear(2025))
        assertTrue(dates.isSelectableYear(2026))
    }
}
