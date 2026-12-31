package cx.lpm.mobile.core.data.prefs

/** The iOS UserDefaults key names, kept identical (PORTING.md "Persisted state"). */
object PreferenceKeys {
    const val MACS = "lpm.macs"
    const val ACTIVE_MAC_ID = "lpm.activeMacId"
    const val MACHINE_IMPORTS = "lpm.machineImports"
    const val MACHINE_IMPORTS_REVOKED = "lpm.machineImportsRevoked"

    const val NOTIFY_ENABLED = "lpm.notify.enabled"
    const val NOTIFY_WAITING = "lpm.notify.waiting"
    const val NOTIFY_DONE = "lpm.notify.done"
    const val NOTIFY_ERROR = "lpm.notify.error"
    const val NOTIFY_AUTOMATION_STARTED = "lpm.notify.automation.started"
    const val NOTIFY_AUTOMATION_DONE = "lpm.notify.automation.done"
    const val NOTIFY_AUTOMATION_ERROR = "lpm.notify.automation.error"
    const val NOTIFY_WEEKLY_RECAP = "lpm.notify.weeklyRecap"
    const val NOTIFY_CI = "lpm.notify.ci"
    const val NOTIFY_DISK = "lpm.notify.disk"
    const val NOTIFY_LIVE_ACTIVITY = "lpm.notify.liveActivity"
    const val NOTIFY_PROJECTS = "lpm.notify.projects"
    const val NOTIFY_QUIET_ENABLED = "lpm.notify.quiet.enabled"
    const val NOTIFY_QUIET_START = "lpm.notify.quiet.start"
    const val NOTIFY_QUIET_END = "lpm.notify.quiet.end"
    const val NOTIFY_QUIET_WAITING = "lpm.notify.quiet.waiting"

    const val LOCK_ENABLED = "lpm.lock.enabled"
    const val LOCK_AFTER = "lpm.lock.after"
    const val LOCK_CONFIRM_RISKY = "lpm.lock.confirmRisky"

    /** Android only: the Macs whose agents-at-work card was swiped away until they're done. */
    const val LIVE_DISMISSED = "liveActivity.dismissed"

    const val APPEARANCE_MODE = "appearanceMode"
    const val TERMINAL_FONT_SIZE = "terminalFontSize"
    const val TERMINAL_THEME = "terminalTheme"
    const val TERMINAL_VIEW = "terminal.view"
    const val TERMINAL_KEY_BAR = "terminal.keyBar"
    const val TERMINAL_CHAT_REPLIES = "terminal.chatReplies"
    const val PROJECT_ASK_DOCK_FOLDED = "projectAskDockFolded"
    const val CONVERSATION_SEEN = "conversation.seen"
    const val CONVERSATION_REPLY_FOOTER = "conversation.replyFooter"
    const val CONVERSATION_VIDEO_DEPTH = "conversation.videoDepth"
    const val CONVERSATION_VIDEO_PLACES = "conversation.videoPlaces"
    const val CONVERSATION_VIEW = "conversation.view"

    const val SPEECH_ENGINE = "speech.engine"
    const val SPEECH_VOICE_ID = "speech.voiceId"
    const val SPEECH_RATE = "speech.rate"

    const val BUILT_IN_TAILSCALE_ENABLED = "builtInTailscale.enabled"
    const val USES_TAILSCALE_APP = "pairing.usesTailscaleApp"

    const val AUTOMATION_SCHEDULE_OPEN = "automation.scheduleOpen"
    const val AUTOMATION_SETUP_OPEN = "automation.setupOpen"
    const val FILE_PREVIEW_MARKDOWN_SOURCE = "filePreviewMarkdownSource"
    const val ACTION_PRIMARY_LAST_USED = "actionPrimaryLastUsed"
    const val MEMORY_CONTINUE_LAST_USED = "memoryContinueLastUsed"
    const val ZONE_OPEN_LAYERS = "zoneOpenLayers"
    const val NEW_TAB_LAST_PICK = "newTab.lastPick"
    const val NEW_TAB_LAST_OPTION = "newTab.lastOption"
    const val TODOS_LAST_AGENT = "todos.lastAgent"
    const val TODOS_LAST_PLACE = "todos.lastPlace"
    const val GIT_REVIEW_WRAP = "gitReview.wrap"
    const val GIT_REVIEW_HIDE_WHITESPACE = "gitReview.hideWhitespace"
    const val PR_DRAFTS = "prDrafts"
    const val PR_AS_DRAFT = "prAsDraft"
    const val GIT_REVIEW_COMMENTED = "gitReview.commented"
    const val GIT_REVIEW_PICTURES = "gitReview.pictures"
    const val CODE_BLOCK_WRAP = "codeBlock.wrap"
    const val GIT_MERGE_METHOD = "gitMerge.method"
    const val START_ANYWAY = "lpm.startAnyway"
    const val TIPS_CLOSED = "lpm.tips.closed"
    const val MERGED_COPIES_DISMISSED = "lpm.mergedCopies.dismissed"
    const val SIDEBAR_HIDDEN = "projects.sidebarHidden"
    const val ALL_MACHINES = "lpm.allMachines"
    const val SHOWN_MACHINES = "lpm.shownMachines"
    const val HIDDEN_MACHINES = "lpm.hiddenMachines"
    const val LIST_FOLDS = "lpm.listFolds"
    const val AWAY_PROJECTS = "lpm.awayProjects"

    const val TOKEN_ACTIVITY_RANGE = "tokenActivity.range"
    const val STATS_CHOICE = "stats.choice"

    const val SHARE_MAC = "share.mac"
    const val SHARE_PROJECT = "share.project"
    const val SHARE_DESTINATION = "share.destination"
    const val SHARE_AGENT = "share.agent"

    /** The last push registration a Mac acknowledged. */
    fun pushRegistered(localId: String): String = "lpm.push.registered.$localId"

    fun macUpdateDismissed(id: String): String = "macUpdate.dismissed.$id"

    /** The release a Mac ran when it last answered here. */
    fun macUpdateSeen(id: String): String = "macUpdate.seen.$id"

    /** The update of a Mac's nobody has read about yet. */
    fun macUpdateNote(id: String): String = "macUpdate.note.$id"
}
