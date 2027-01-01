package cx.lpm.mobile.core.protocol

import org.junit.Assert.assertEquals
import org.junit.Test

class WireCoverageTest {
    // Every static func on iOS's Wire, its MemoryTypes and NotesTypes extensions included.
    private val iosBuilders = listOf(
        "json", "pair", "pairRequest", "auth", "relay", "unpair", "projects", "sidebar", "stats",
        "limits", "ttsSpeak", "terminals", "slash", "upload", "uploadBegin", "uploadChunk",
        "uploadDone", "uploadAbort", "mentions", "history", "historyAdd", "status", "clearStatus",
        "jobs", "jobHistory", "jobLiveOutput", "runJob", "stopJob", "takeOverJob", "setJobEnabled",
        "continueJobRun", "pauseJobs", "resumeJobs", "skipJobRun", "mailPreview",
        "markJobSeen", "markAllJobsSeen", "sendJobFollowup", "answerJobQuestion",
        "dismissJobQuestion",
        "jobConfig", "saveJob", "deleteJob", "sub", "unsub",
        "claim", "release", "presence", "input", "resize", "runAction", "runActionBackground",
        "actionBgOutput", "cancelActionBackground", "backgroundRuns", "newTerminal",
        "closeTerminal", "renameTerminal", "pinTerminal", "reorderTerminals", "duplicate",
        "continueWithModel", "continueAtReset",
        "duplicateDefaults", "remove", "renameProject", "setProjectAbout", "setCopyPorts",
        "copyScripts", "setCopyScripts", "allowCopyScripts", "copyWork",
        "linkIcon", "readFile",
        "setWorkStatus", "setAutoPull",
        "claudeAccounts", "setClaudeAccount", "codexAccounts", "setCodexAccount",
        "sidebarCreateFolder", "sidebarRenameFolder",
        "sidebarDeleteFolder", "sidebarMoveProject", "fileChunk", "start", "stop", "toggleService",
        "ping", "apnsToken", "git", "gitDiff", "gitDiffs", "gitCommit", "gitPush", "gitGenMessage",
        "gitGenPr", "gitCreatePr", "gitPull", "gitFetch", "gitAutoPullUndo", "gitBranches",
        "gitCheckout", "gitCreateBranch", "gitDiscardAll", "gitRestoreDiscarded", "gitAuto",
        "gitAutoState",
        "gitAutoCancel", "gitAutoSwitchBase", "gitWatch", "updateCheck", "updateInstall",
        "updateCancel", "updateSchedule", "updateUnschedule", "gitUnwatch", "composerActions",
        "composerDraft", "transform", "services",
        "serviceLogs", "serviceLogsWatch", "historyQuery", "historySaveDraft",
        "historyToggleFavorite", "historySetFolder", "historyDelete", "historyRestore",
        "historyFolders",
        "historyCreateFolder", "historyRenameFolder", "historyDeleteFolder", "listDirs", "makeDir",
        "listSshHosts", "checkSshProject", "machines",
        "machinePair", "machineStep", "createProject", "createSshProject", "cloneProject",
        "readConfig",
        "saveConfig", "serviceBody", "actionBody", "saveService", "deleteService", "saveProfile",
        "deleteProfile", "saveAction", "deleteAction", "reqIdString", "hexFrame", "label", "memory",
        "memorySession", "memorySave", "memoryDelete", "memorySearch", "slugify", "notesChats",
        "notesCreateChat",
        "notesRenameChat", "notesPinChat", "notesDeleteChat", "notesMessages", "notesAddMessage",
        "notesEditMessage", "notesDeleteMessage", "notesSearch", "notesSearchOthers",
        "notesAttachment",
        "restartService", "stopService", "stopRestarting",
        "restartTerminal", "restartAgent", "agentOptions", "agentSessions",
        "chatSearch", "resumeSession", "listDir", "locatePath",
        "answerAgent", "agentStatus", "liveActivity", "weeklyRecap", "archiveStatus",
        "startCheck", "startFix",
        "markStatusSeen", "markStatusUnread", "finishPaused", "sidebarPin", "gitHistory",
        "gitHistorySearch", "gitBranchPulls", "gitChecks",
        "gitChecksRerun", "gitMergePr", "gitCommitChecks", "gitCommitFiles", "ciFixLoop",
        "gitMergePrWhenReady", "gitMergePrCancel",
        "gitCommitPatch", "lpmCommands", "lpmCommandSave", "lpmCommandDelete", "lpmCommandFolder",
        "lpmCommandExpand", "lpmCommandOtherFolder", "lpmCommandConvert", "lpmSkillShare",
        "lpmSkillUpdates", "lpmSkillChanges", "lpmSkillUpdate", "agentDialog",
        "pickAgentDialog", "gitDiscardFiles", "gitMergeResolve", "gitMergeStop",
        "gitMergeAbort",
        "gitMergeContinue", "gitConflictTake", "gitConflictResolved", "actionPopup",
        "actionApp", "generateRequests",
        "answerGenerate", "signinRequests", "answerSignin", "stopSignins", "disk",
        "diskClean", "power", "lockScreen",
        "sleepNow",
        "sleepWhenIdle", "launchLpm",
        "conversationWatch", "conversationUnwatch", "conversationKept", "conversationPage",
        "conversationDetail",
        "conversationPin", "conversationUnpin", "answerVideo", "answerVideoRemake",
        "answerVideoRemove",
        "answers", "talkPlan", "talkRun", "runAfterList", "runAfterOptions", "runAfterArm",
        "runAfterCancel", "tellWhen", "tellWhenCancel", "tellWhenList",
        "todos", "todoAdd", "todoUpdate", "todoMove", "todoRemove", "todoResult", "todoRun",
        "queued", "queuePrompt", "queuedSendNow", "queuedRemove", "queuedResume",
        "undoTurns", "undoTurnPlan", "undoTurn", "undoTurnRedo",
        "undoFilePlan", "undoFile", "takeBack", "chatModel", "setChatModel",
        "mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled",
        "tabShares", "shareTab", "shareEdit", "prReviewRequests", "pr"
    )

    @Test
    fun everyIosBuilderHasAKotlinCounterpart() {
        assertEquals(293, iosBuilders.toSet().size)
        val kotlin = Wire::class.java.methods.map { it.name }.toSet()
        assertEquals(emptyList<String>(), iosBuilders.filterNot { it in kotlin })
    }
}
