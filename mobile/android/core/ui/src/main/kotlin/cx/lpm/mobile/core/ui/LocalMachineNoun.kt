package cx.lpm.mobile.core.ui

import androidx.compose.runtime.compositionLocalOf

/**
 * What copy calls the machine on screen: "Mac", "PC" or "Linux host" from the
 * platform it reports, or "computer" before one is paired (iOS `model.link.noun`).
 */
val LocalMachineNoun = compositionLocalOf { "Mac" }
