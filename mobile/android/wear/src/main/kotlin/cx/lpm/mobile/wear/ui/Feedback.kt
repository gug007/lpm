package cx.lpm.mobile.wear.ui

/** A haptic for the screen to play once: success or failure, told apart by its count. */
data class Feedback(val success: Boolean, val count: Int)

fun Feedback?.next(success: Boolean) = Feedback(success, (this?.count ?: 0) + 1)
