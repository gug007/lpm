package cx.lpm.mobile.feature.projects.sync

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.UnfinishedSync
import cx.lpm.mobile.feature.projects.R

internal val UnfinishedSync.icon: Int
    get() = if (state == UnfinishedSync.State.Stopped) {
        DesignR.drawable.ic_pause_circle
    } else {
        DesignR.drawable.ic_sync
    }

/** Beside its name in the projects list. */
@Composable
internal fun UnfinishedSync.mark(): String = when (state) {
    UnfinishedSync.State.Arriving -> stringResource(R.string.unfinished_sync_arriving, from)
    UnfinishedSync.State.Waiting -> stringResource(R.string.unfinished_sync_waiting, from)
    UnfinishedSync.State.Stopped -> stringResource(R.string.unfinished_sync_stopped)
}

/** What the project's screen says about it: the first words, then the [rest]. */
@Composable
internal fun UnfinishedSync.lead(): String = when (state) {
    UnfinishedSync.State.Arriving -> stringResource(R.string.unfinished_sync_arriving_lead, from)
    UnfinishedSync.State.Waiting -> stringResource(R.string.unfinished_sync_waiting_lead, from)
    UnfinishedSync.State.Stopped -> stringResource(R.string.unfinished_sync_stopped_lead)
}

@Composable
internal fun UnfinishedSync.rest(): String = when (state) {
    UnfinishedSync.State.Arriving -> stringResource(R.string.unfinished_sync_arriving_rest)
    UnfinishedSync.State.Waiting -> stringResource(R.string.unfinished_sync_waiting_rest)
    UnfinishedSync.State.Stopped -> why
}
