package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.model.LandedUpdate
import cx.lpm.mobile.core.model.RestartImpact
import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.core.model.summary

/** Where an install of lpm on the Mac stands, as this phone follows it. */
sealed interface MacUpdatePhase {
    data object Checking : MacUpdatePhase

    /** Whole percent; -1 until the size is known. */
    data class Downloading(val percent: Int) : MacUpdatePhase

    /** Replacing the app, past the point it can be cancelled. */
    data object Installing : MacUpdatePhase

    /** The connection dropped mid-install: lpm is restarting there. */
    data object Restarting : MacUpdatePhase

    /** Back on the new release. */
    data class Updated(val release: String) : MacUpdatePhase

    val inProgress: Boolean get() = this !is Updated

    val cancellable: Boolean get() = this == Checking || this is Downloading
}

/** A check asked for from the menu, until it turns up a release to offer. */
sealed interface MacUpdateLookup {
    data object Checking : MacUpdateLookup

    data object UpToDate : MacUpdateLookup

    data class Failed(val message: String) : MacUpdateLookup
}

/**
 * lpm on the Mac (iOS `MacUpdateStore`'s state): the release it runs, a newer one
 * when there is one and whether now is a good time for it, and an install of it there,
 * running or waiting, whoever started it.
 */
data class MacUpdateState(
    val version: String? = null,
    val canUpdate: Boolean = false,
    /** The release the Mac could move to; null while it is up to date. */
    val newer: String? = null,
    val phase: MacUpdatePhase? = null,
    val cancelling: Boolean = false,
    /** The bar was closed for this release, so it stays away until the next one. */
    val dismissed: String? = null,
    val lookup: MacUpdateLookup? = null,
    /** The Mac's agents keep running through the restart an update ends in. */
    val keepsAgents: Boolean = false,
    /**
     * What that restart would do now; null from a Mac that predates it, which leaves the
     * warning to [keepsAgents].
     */
    val impact: RestartImpact? = null,
    /** The install waiting on the Mac for its work to finish. */
    val scheduled: ScheduledUpdate? = null,
    /** The update lpm on the Mac came back from. */
    val landed: LandedUpdate? = null,
    /**
     * The one the bar tells about until it's closed: it stopped work there, or nobody
     * watched it from this phone.
     */
    val note: LandedUpdate? = null,
    /** Waiting on the Mac's answer to Update When Done. */
    val scheduling: Boolean = false,
    val error: String? = null
) {
    val canInstall: Boolean get() = canUpdate && newer != null && phase?.inProgress != true

    val canCheck: Boolean
        get() = canUpdate && lookup != MacUpdateLookup.Checking && phase?.inProgress != true

    val showsBar: Boolean
        get() {
            if (phase != null || error != null || lookup != null || note != null) return true
            if (!canUpdate) return false
            if (scheduled != null) return true
            return newer != null && newer != dismissed
        }

    /** An update to offer now: nothing installing, and none waiting to. */
    val offering: Boolean get() = canInstall && scheduled == null

    /** The release the bar says the Mac was updated to, when nothing newer needs it. */
    val updatedTo: String?
        get() = when {
            lookup != null -> null
            phase is MacUpdatePhase.Updated -> phase.release
            phase == null && error == null -> note?.to
            else -> null
        }

    /** What the restart did, for the release it landed on; empty when nothing ran. */
    fun restartSummary(release: String): String =
        listOfNotNull(note, landed).firstOrNull { it.to == release }?.restart?.summary.orEmpty()

    /** A failed install's message, once nothing runs any more. */
    val failure: String? get() = error?.takeIf { phase == null }
}
