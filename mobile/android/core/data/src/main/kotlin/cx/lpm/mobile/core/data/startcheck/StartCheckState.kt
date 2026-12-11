package cx.lpm.mobile.core.data.startcheck

import cx.lpm.mobile.core.model.HeldStart

data class StartCheckState(
    /** The start on screen, waiting. */
    val held: HeldStart? = null,
    /** The item whose button was tapped, until the Mac answers. */
    val fixing: String? = null,
    val checking: Boolean = false,
    val error: String? = null,
    /** A file a fix made, to fill in. */
    val opened: MadeFile? = null
)

data class MadeFile(val project: String, val path: String)
