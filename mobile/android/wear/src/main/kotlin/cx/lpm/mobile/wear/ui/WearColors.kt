package cx.lpm.mobile.wear.ui

import androidx.compose.ui.graphics.Color

/** The iOS colors lpm Link on the Apple Watch uses, as watchOS draws them on black. */
object WearColors {
    val orange = Color(0xFFFF9230)
    val green = Color(0xFF30D158)
    val red = Color(0xFFFF4245)
    val blue = Color(0xFF0091FF)

    /** A question's badge: iOS `Color(red: 0.39, green: 0.66, blue: 1)`. */
    val question = Color(0xFF63A8FF)

    /** The fill behind a card's lines and a chip: white at 10 and 14 percent. */
    val card = Color(0x1AFFFFFF)
    val chip = Color(0x24FFFFFF)
}
