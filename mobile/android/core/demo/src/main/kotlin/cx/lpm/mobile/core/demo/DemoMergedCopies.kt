package cx.lpm.mobile.core.demo

/** Demo Mode's merged copies: any whose pull request was merged from this phone. */
internal fun DemoServer.registerMergedCopiesHandlers() {
    register("mergedCopies") {
        val copies = world.projects
            .filter { it.parentName.isNotEmpty() && it.name in world.ciMerged }
            .filter { (world.git[it.name]?.ahead ?: 0) == 0 }
            .map { p ->
                mapOf(
                    "project" to p.name,
                    "number" to 42,
                    "title" to world.ciCreated[p.name]?.title.orEmpty(),
                    "clean" to (world.git[p.name]?.let { it.isRepo && it.files.isEmpty() } ?: true)
                )
            }
        push(mapOf("t" to "mergedCopies", "copies" to copies))
    }
}

/**
 * What a copy has that neither its original nor origin does, as the Mac counts it. Its
 * merged pull request was squashed, so the commit it holds is on no branch there.
 */
internal fun DemoWorld.onlyHere(project: String, repo: DemoWorld.GitRepo): Dict? {
    val parent = project(project)?.parentName.orEmpty()
    if (!repo.isRepo || parent.isEmpty()) return null
    val there = git[parent]?.takeIf { it.branch == repo.branch }?.ahead ?: 0
    val squashed = if (project in ciMerged) 1 else 0
    return mapOf(
        "commits" to maxOf(0, repo.ahead - there) + squashed,
        "offHead" to 0,
        "stashes" to 0,
        "head" to "5d1f0a7c3e9b2d4f6a8c0e1b3d5f7a9c2e4b6d80"
    )
}
