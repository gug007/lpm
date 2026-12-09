package cx.lpm.mobile.core.demo

/**
 * Demo handler for Stop Agent Sign-ins: the demo Mac closes its agent browsers and puts
 * its one Always login back on Ask (iOS `DemoSignInStop.swift`).
 */
internal fun DemoServer.registerSignInStopHandlers() {
    register("stopSignins") {
        pushAfter(0.6) { mapOf("t" to "stopSignins", "ok" to true, "changed" to 1) }
    }
}
