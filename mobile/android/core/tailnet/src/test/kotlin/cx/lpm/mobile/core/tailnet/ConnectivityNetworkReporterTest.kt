package cx.lpm.mobile.core.tailnet

import android.app.Application
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.NetworkCapabilities
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetwork
import org.robolectric.shadows.ShadowNetworkCapabilities

@RunWith(RobolectricTestRunner::class)
class ConnectivityNetworkReporterTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val connectivity = app.getSystemService(ConnectivityManager::class.java)
    private val reporter = ConnectivityNetworkReporter(app)
    private val reported = mutableListOf<DefaultNetwork>()

    @After
    fun stop() = reporter.stop()

    @Test
    fun reportsAVpnThatIsAlreadyTheDefault() {
        val active = checkNotNull(connectivity.activeNetwork)
        shadowOf(connectivity).setNetworkCapabilities(active, vpnCapabilities())
        shadowOf(connectivity).setLinkProperties(active, tunnel())

        reporter.start { reported += it }

        assertEquals(DefaultNetwork(interfaceName = "tun0"), reported.first())
    }

    @Test
    fun reportsSwitchingOntoAVpn() {
        reporter.start { reported += it }
        reported.clear()
        val vpn = ShadowNetwork.newInstance(100)
        val callback = shadowOf(connectivity).networkCallbacks.single()

        callback.onCapabilitiesChanged(vpn, vpnCapabilities())
        callback.onLinkPropertiesChanged(vpn, tunnel())

        assertEquals(listOf(DefaultNetwork(interfaceName = "tun0")), reported)
    }

    private fun vpnCapabilities() = ShadowNetworkCapabilities.newInstance().also {
        shadowOf(it).addTransportType(NetworkCapabilities.TRANSPORT_VPN)
    }

    private fun tunnel() = LinkProperties().apply { interfaceName = "tun0" }
}
