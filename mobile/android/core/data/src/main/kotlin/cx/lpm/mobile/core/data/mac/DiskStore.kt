package cx.lpm.mobile.core.data.mac

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.disk
import cx.lpm.mobile.core.data.client.diskClean
import cx.lpm.mobile.core.data.push.DiskNotice
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.MacDisk
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What the phone knows of the disk of the session's Mac. */
data class DiskState(
    val disk: MacDisk? = null,
    /** The words of the notification a Mac too old to be asked sent, once it was tapped. */
    val notice: DiskNotice? = null,
    val starting: Boolean = false,
    val error: String? = null,
    val sheetOpen: Boolean = false,
    /** A tapped notification waits for the Mac to say how its disk is. */
    val tapped: DiskNotice? = null
) {
    val isGoing: Boolean get() = starting || disk?.cleaning != null
}

/**
 * Freeing space on the session's Mac while its disk is low. The Mac owns what may go;
 * this mirrors what it reports and asks it to start (iOS `DiskStore`).
 */
class DiskStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(DiskState())
    val state: StateFlow<DiskState> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onDisk = { next -> if (client === session.client) apply(next) }
        client.onDiskClean = { next, error ->
            if (client === session.client) {
                mutable.update { it.copy(starting = false, error = error) }
                if (next != null) apply(next)
            }
        }
    }

    override fun reset() {
        mutable.value = DiskState()
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(starting = false) }
    }

    override fun onReady(client: LpmClient) {
        if (client.hostFeatures.contains(LpmClient.DISK_CLEAN_FEATURE)) {
            mutable.update { it.copy(notice = null, starting = false) }
            client.disk()
        } else {
            mutable.update {
                DiskState(notice = it.tapped ?: it.notice, sheetOpen = false)
            }
        }
    }

    fun apply(next: MacDisk) {
        mutable.update {
            it.copy(
                disk = next,
                sheetOpen = if (it.tapped != null) next.low else it.sheetOpen,
                tapped = null
            )
        }
    }

    fun open() {
        mutable.update { it.copy(sheetOpen = true, error = null) }
    }

    fun close() {
        mutable.update { it.copy(sheetOpen = false) }
    }

    fun clean() {
        val client = session.client ?: return
        mutable.update { it.copy(starting = true, error = null) }
        client.diskClean()
    }

    /**
     * The notification that the disk is low was tapped: the sheet once the Mac says it
     * still is, or the notification's own words from an older one.
     */
    fun openTapped(notice: DiskNotice) {
        mutable.update { it.copy(tapped = notice, error = null) }
        val client = session.client
        if (client != null && session.state.value.isReady) onReady(client)
    }

    fun closeNotice() {
        mutable.update { it.copy(notice = null) }
    }
}
