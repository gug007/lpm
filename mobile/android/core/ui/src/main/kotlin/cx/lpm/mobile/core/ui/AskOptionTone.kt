package cx.lpm.mobile.core.ui

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** How the answer Enter would pick looks in the card's amber, whole on a plain one. */
internal object AskOptionTone {
    private val corner = 10.dp

    /** What's written on the amber, in either appearance. */
    val ink = Color(0xFF1F1600)
    val shape = RoundedCornerShape(corner)

    /** An answer a pen closes, and that pen. */
    val start = RoundedCornerShape(topStart = corner, bottomStart = corner)
    val end = RoundedCornerShape(topEnd = corner, bottomEnd = corner)
}
