package cx.lpm.mobile.core.demo

private const val DISK_FREE = 14_200_000_000L

private class DiskItem(val group: String, val name: String, val bytes: Long)

private val DISK_ITEMS = listOf(
    DiskItem("Build files", "storefront · .next", 13_400_000_000),
    DiskItem("Build files", "mobile-app · build", 9_200_000_000),
    DiskItem("Download caches", "npm", 9_400_000_000),
    DiskItem("Old test runs", "storefront", 3_800_000_000),
    DiskItem("Simulator pictures", "iPhone 18", 1_400_000_000)
)

/**
 * Demo handlers for the disk: the demo Mac starts low on space, and freeing what comes
 * back by itself takes a few seconds and makes room (iOS `DemoDisk.swift`).
 */
internal fun DemoServer.registerDiskHandlers() {
    register("disk") {
        pushAfter(0.2) { mapOf("t" to "disk", "state" to diskState(world.diskStep)) }
    }
    register("diskClean") {
        if (world.diskStep == null && !world.diskCleaned) freeDisk()
    }
}

private fun DemoServer.freeDisk() {
    world.diskStep = 0
    pushAfter(0.2) { mapOf("t" to "diskClean", "ok" to true, "state" to diskState(0)) }
    for (step in 1..DISK_ITEMS.size) {
        pushAfter(0.2 + step * 0.8) {
            val over = step == DISK_ITEMS.size
            world.diskStep = step.takeUnless { over }
            world.diskCleaned = over
            mapOf("t" to "disk", "state" to diskState(world.diskStep))
        }
    }
}

private fun DemoServer.diskState(step: Int?): Dict {
    val all = DISK_ITEMS.sumOf { it.bytes }
    val freed = if (world.diskCleaned) all else DISK_ITEMS.take(step ?: 0).sumOf { it.bytes }
    val groups = if (step == null && !world.diskCleaned) {
        DISK_ITEMS.groupBy { it.group }.map { (name, items) ->
            mapOf("name" to name, "bytes" to items.sumOf { it.bytes })
        }
    } else {
        emptyList()
    }
    return mapOf(
        "low" to !world.diskCleaned,
        "free" to DISK_FREE + freed,
        "total" to 494_000_000_000L,
        "comesBack" to mapOf("bytes" to if (groups.isEmpty()) 0L else all, "groups" to groups),
        "cleaning" to step?.let {
            mapOf("freed" to freed, "of" to all, "name" to DISK_ITEMS[it].name)
        },
        "cleaned" to if (world.diskCleaned) mapOf("freed" to all, "problem" to null) else null
    )
}
