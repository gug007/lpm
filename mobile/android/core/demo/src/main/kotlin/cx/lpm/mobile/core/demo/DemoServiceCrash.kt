package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.EnvSecret

// Demo Mode's crash (iOS DemoServiceCrash.swift): the storefront's worker, started on
// its own, dies on its first job, so a crashed service, its log and the ways to fix it
// can be seen. Started with the rest of the project it keeps running, leaving the
// demo's other screens as they are.

private const val CRASHING_PROJECT = "storefront"
private const val CRASHING_SERVICE = "worker"

internal val WORKER_CRASH_LOG = listOf(
    "worker ready — waiting for jobs",
    "",
    "processed image-resize #1043 (911ms)",
    "processed inventory-sync #1044 (204ms)",
    "sending email-receipt #1045",
    "jobs/receipt.ts:42",
    "  const total = formatMoney(order.totals.grand)",
    "                                         ^",
    "",
    "TypeError: Cannot read properties of undefined (reading 'grand')",
    "    at sendReceipt (jobs/receipt.ts:42:41)",
    "    at processJob (jobs/worker.ts:88:11)",
    "    at Queue.run (jobs/worker.ts:31:7)",
    "",
    "Node.js v22.11.0",
    ""
).joinToString("\n")

internal const val RESTART_TRIES = 5

/** Seconds before a crashed service starts again, twice as long each time. */
internal fun restartWait(tries: Int): Int = 2 shl tries

/**
 * Ends [service] with exit code 1 a moment after it starts, if it's the one that
 * crashes. Set to start again, it does, and crashes each time.
 */
internal fun DemoServer.crashSoon(project: String, service: String) {
    if (project != CRASHING_PROJECT || service != CRASHING_SERVICE) return
    pushAfter(2.4) {
        val s = demoService(project, service) ?: return@pushAfter null
        if (!s.running || s.exited) return@pushAfter null
        s.exited = true
        s.exitCode = 1
        if (world.restartsOnCrash(project, service)) comeBack(project, service, s)
        mapOf("t" to "projects-changed")
    }
}

/** Why the Mac wouldn't start [service]: a secret its variables point at isn't there. */
internal fun DemoServer.startRefusal(project: String, service: String): String? {
    val env = serviceExtras(project, service).dict("env").orEmpty()
    return env.toSortedMap().firstNotNullOfOrNull { (name, value) ->
        val reference = value.asString() ?: return@firstNotNullOfOrNull null
        val secret = EnvSecret.of(reference) ?: return@firstNotNullOfOrNull null
        val found = secretState(reference, secret, ask = true)
        "$service needs $name. ${found["message"]}".takeIf { found["state"] != "found" }
    }
}

private fun DemoServer.comeBack(project: String, service: String, crashed: DemoWorld.Svc) {
    val tries = crashed.tries
    if (tries >= RESTART_TRIES) {
        crashed.gaveUp = true
        return
    }
    val wait = restartWait(tries)
    val at = world.clock.millis() + wait * 1000L
    crashed.restartAt = at
    pushAfter(wait.toDouble()) {
        val s = demoService(project, service)?.takeIf { it.restartAt == at }
            ?: return@pushAfter null
        s.start()
        s.tries = tries + 1
        crashSoon(project, service)
        mapOf("t" to "projects-changed")
    }
}

internal fun DemoServer.registerServiceRestarts() {
    register("restartService") { o -> settleService("restartService", o, running = true) }
    register("stopService") { o -> settleService("stopService", o, running = false) }
    register("stopRestarting") { o ->
        val name = o.string("name") ?: return@register
        val service = o.string("service") ?: return@register
        val s = demoService(name, service) ?: return@register
        s.restartAt = null
        pushAfter(0.1, mapOf("t" to "stopRestarting", "ok" to true))
        pushAfter(0.2, mapOf("t" to "projects-changed"))
    }
}

/** Starts [o]'s service again, or leaves it down, whatever it was doing. */
private fun DemoServer.settleService(verb: String, o: Dict, running: Boolean) {
    val name = o.string("name") ?: return
    val service = o.string("service") ?: return
    demoService(name, service) ?: return
    pushAfter(0.8, mapOf("t" to verb, "ok" to true, "name" to name, "service" to service))
    pushAfter(0.9) {
        val s = demoService(name, service) ?: return@pushAfter null
        if (running) {
            s.start()
            crashSoon(name, service)
        } else {
            s.stop()
        }
        world.project(name)?.let { p -> p.running = p.services.any { it.running } }
        mapOf("t" to "projects-changed")
    }
}

private fun DemoServer.demoService(project: String, service: String): DemoWorld.Svc? =
    world.project(project)?.services?.firstOrNull { it.name == service }

internal fun DemoWorld.Svc.start() {
    running = true
    settle()
}

internal fun DemoWorld.Svc.stop() {
    running = false
    settle()
}

private fun DemoWorld.Svc.settle() {
    exited = false
    exitCode = null
    tries = 0
    restartAt = null
    gaveUp = false
}
