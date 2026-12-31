# Icons

SF Symbols can't ship on Android, so the app uses Material Symbols **Rounded**
(weight 400) as vector drawables in this module. Add one with

```sh
tools/add-icon.sh <material-symbol-name>        # res/drawable/ic_<name>.xml
tools/add-icon.sh <material-symbol-name> fill   # res/drawable/ic_<name>_fill.xml
```

and use it as `painterResource(R.drawable.ic_<name>)`. Names are listed at
<https://fonts.google.com/icons?icon.style=Rounded>. Reuse the mapping below so the same
SF Symbol always becomes the same drawable, and add a row when you map a new one.

A Material Symbol's glyph fills less of its 24 dp canvas than an SF Symbol fills its
frame, so **draw size** is the canvas size that gives the glyph iOS draws (measured on
the iPhone screenshots). An icon-only control keeps the accessible name iOS gives it
(`contentDescription`); SwiftUI names some symbols itself, noted in the last column.

| SF Symbol | Material Symbol | Draw size | Where | iOS name |
|---|---|---|---|---|
| `chevron.right` | `chevron_right` | 24 dp (6.6 × 11.3 glyph) | row disclosure (`DisclosureChevron`), submenu rows at 22 dp | "Forward" |
| `chevron.left` (nav back) | `arrow_back_ios_new` | 24 dp | `GlassIconButton` back | |
| `chevron.down` | `keyboard_arrow_down` | 18 dp folder rows, 22 dp Mac switcher and submenu header | folder rows, Mac switcher, submenu header | |
| `chevron.up.chevron.down` | `unfold_more` | 18 dp | `PickerRow` | |
| `ellipsis` | `more_horiz` | 28 dp | "…" toolbar button | "More" |
| `plus` | `add` | 30 dp toolbar, 24 dp in rows, 22 dp stepper | "+", "New tab", stepper | "Add" |
| `minus` | `remove` | 22 dp | stepper | |
| `magnifyingglass` | `search` | 22 dp | `SearchField` | |
| `xmark` | `close` | 24 dp | close buttons | |
| `xmark.circle.fill` | `cancel` (fill) | 20 dp | search field clear ("Clear text") | |
| `checkmark` | `check` | 22 dp, 16 dp | picked option in menus (`iconDescription`), "Sent" on an agent's question | "selected" |
| `bolt` | `bolt` | 28 dp toolbar, 22 dp in rows | actions button, background-run rows | |
| `play.circle` | `play_circle` | 20 dp | "No computer nearby? Try the demo" | |
| `play.circle.fill` | `play_circle` (fill) | 18 dp | demo banner | |
| `play.rectangle.fill` | `smart_display` (fill) | 24 dp | "Watch how to connect" | |
| `stop.fill` | `stop` (fill) | 22–26 dp | Stop | |
| `checklist` | `checklist` | 22 dp | Review Changes | |
| `arrow.trianglehead.branch` | `call_split` | 22 dp | Git | |
| `brain` | `psychology` | 22 dp | Memory (`neurology` is closer but its path is too long for lint) | |
| `note.text` | `article` | 22 dp | Notes | |
| `clock.arrow.circlepath` | `history` | 22 dp, 26 dp in the bottom bar | Automations | |
| `person.crop.circle` | `account_circle` | 22 dp | Claude Account | |
| `face.smiling` | `sentiment_satisfied` | 22 dp | Status | |
| `pencil` | `edit` | 22 dp | Rename… | |
| `slider.horizontal.3` | `tune` | 22 dp | Configure… | |
| `textformat.size` | `format_size` | 22 dp | Terminal Settings | |
| `arrow.down` / `arrow.up` | `arrow_downward` / `arrow_upward` | 22 dp | Pull / Push, folder browser "Up" | |
| `arrow.triangle.2.circlepath` | `sync` | 22 dp | Fetch, a machine being added (Mac switcher) | |
| `network` | `language` | 26 dp in rows, 24 dp on a tile | Built-in Tailscale | |
| `iphone` | `smartphone` | 24 dp | Theme "System" | |
| `sun.max` / `moon` | `light_mode` / `dark_mode` | 22 dp | Theme "Light" / "Dark" | |
| `speaker.wave.2` | `volume_up` | 26 dp | Read aloud | |
| `bell.badge` | `notifications_unread` | 26 dp | Notifications | |
| `server.rack` | `dns` | 22 dp | machine section header, offline machine | |
| `wifi` | `wifi` | 22 dp | "Pairing for this Wi-Fi only", home address | |
| `qrcode.viewfinder` | `qr_code_scanner` | 24 dp | "Scan QR code" | |
| `flashlight.off.fill` / `flashlight.on.fill` | `flashlight_off` / `flashlight_on` (fill) | 26 dp | the QR scanner's torch | "Turn Torch On" / "Turn Torch Off" |
| `keyboard` | `keyboard_alt` | 24 dp, 18 dp | "Enter a code" | |
| `lock.shield` | `shield_lock` | 24 dp | Local Network access off | |
| `desktopcomputer` | `desktop_mac` | 26 dp, 22 dp in menus and headers, 17 dp in the @ menu | nearby Mac, saved Mac, Mac switcher row, machine section header, a place on another computer in the @ menu, the tab menu's Show on <computer> | |
| `hourglass` | `hourglass` | 44 dp | "Mac is busy" | |
| `exclamationmark.triangle` | `warning` | 44 dp | "Address not usable", fallback issue icon | |
| `hand.raised.slash` | `do_not_touch` | 44 dp | "Pairing declined" | |
| `clock.badge.xmark` | `timer_off` | 44 dp | "No answer" | |
| `checkmark.shield` | `verified_user` | 46 dp sheet, 22 dp row | "Confirm on your computer", "Open admin console" | |
| `checkmark.circle.fill` | `check_circle` (fill) | 56 dp, 24 dp, 22 dp, 16 dp | "Connected to …", lpm update bar ("Updated to lpm …", "lpm is up to date"), update section, Git notice ("Pulled") | |
| `checkmark.circle` | `check_circle` | 22 dp | "Test addresses", "Mark as finished" | |
| `bell.badge.fill` | `notifications_unread` (fill) | 18 dp | paired summary Notifications | |
| `exclamationmark.shield` | `gpp_maybe` | 46 dp sheet, 18 dp issue | identity check | |
| `xmark.shield` | `gpp_bad` | 18 dp | "Identity check failed" | |
| `arrow.clockwise` | `refresh` | 22 dp | "Test again", an automation row's Retry swipe | |
| `point.3.connected.trianglepath.dotted` | `device_hub` | 22 dp | "Addresses", relay issues | |
| `macbook.and.iphone` | `devices` | 22 dp | "Pair again" | |
| `trash` | `delete` | 22–24 dp | "Remove from this phone", Remove, Delete folder, Discard All Changes…, a file's Discard Changes…, config list swipe "Delete" | |
| `person.crop.circle.badge.checkmark` | `person_check` | 22 dp | "Sign in with Tailscale" | |
| `house` | `home` | 18 dp | name on your network | |
| `globe` | `public` | 18 dp | internet address | |
| `plus.circle` | `add_circle` | 22 dp | "Add address", removed machine "Tap to add" | |
| `wifi.slash` | `wifi_off` | 18 dp | phone offline | |
| `moon.zzz` / `moon.fill` | `bedtime` / `bedtime` (fill) | 18 dp | Mac not answering / asleep | |
| `app.dashed` | `check_box_outline_blank` | 18 dp | lpm not running / closed | |
| `lock.trianglebadge.exclamationmark` | `lock` | 18 dp | couldn't connect securely | |
| `wifi.exclamationmark` | `signal_wifi_bad` | 18 dp | Mac isn't answering (pairing) | |
| `key.slash` | `key_off` | 18 dp | code rejected | |
| `qrcode` | `qr_code` | 18 dp | QR mismatch | |
| `arrow.up.circle` | `arrow_circle_up` | 18 dp, 22 dp in menus | update lpm, machine "Update lpm on it to add it here" | |
| `iphone.slash` | `mobile_off` | 18 dp | remote control off | |
| `play.fill` | `play_arrow` (fill) | 22 dp | Start (project menu) | |
| `xmark.circle` | `cancel` | 22 dp | Exit Demo, Clear status | |
| `square.stack.3d.up` | `layers` | 17 dp | service logs mention | |
| `chart.bar` | `bar_chart` | 22 dp | Stats | |
| `speedometer` | `speed` | 22 dp | Usage | |
| `gearshape` | `settings` | 22 dp | Settings | |
| `arrow.down.circle` | `arrow_circle_down` | 22 dp, 24 dp in rows | Auto Pull, "Check for lpm Updates…", "Update to …" | |
| `arrow.down.circle.fill` | `arrow_circle_down` (fill) | 24 dp | lpm update bar ("lpm … is available") | |
| `clock.fill` | `schedule` (fill) | 24 dp bar, 12 sp in a line | lpm update bar ("lpm … installs when done"), the offer's "Waits for … · then installs" | |
| `checkmark.shield.fill` | `verified_user` (fill) | 12 sp | the lpm update offer's "Safe now · …" | |
| `exclamationmark.octagon.fill` (update) | `report` (fill) | 12 sp | the lpm update offer's "… would stop · …" | |
| `arrow.left.arrow.right` | `swap_horiz` | 22 dp | machine header "Switch to …" | |
| `link` | `link` | 22 dp | "Pair Directly with …" | |
| `plus.rectangle.on.folder` | `add_box` | 22 dp | Add Project… | |
| `folder.badge.plus` | `create_new_folder` | 22 dp | New Folder…, New folder… | |
| `folder` | `folder` | 22 dp menu and folder browser rows, 26 dp in the bottom bar, 56 dp empty state | Move to folder, "No projects", Mac folders, the Projects tab | |
| `folder.badge.minus` | `folder_off` | 22 dp | No folder | |
| `plus.square.on.square` | `library_add` | 22–24 dp | Duplicate (menu, swipe) | |
| `arrowshape.turn.up.right` | `forward` | 22 dp | a tab's Continue In | |
| `pin` / `pin.slash` | `keep` / `keep_off` | 22–24 dp | Pin / Unpin a tab | |
| `pin.fill` | `keep` (fill) | 13 dp | pinned tab mark | |
| `bell.fill` | `notifications` (fill) | text size | agent needs you | |
| `bell` / `bell.fill` (usage) | `notifications` / `notifications` (fill) | 18 dp | a usage meter's reset reminder | "Remind me when the <window> limit resets" |
| `faceid` | `lock` | 52 dp | the app lock's cover | |
| `exclamationmark.circle.fill` | `error` (fill) | text size | agent problem | |
| `exclamationmark.circle` | `error` | 14 dp, 16 dp, 56 dp | queued action not sent, a pick from an agent's question that didn't land, invalid configuration | |
| `clock` | `schedule` | 14 dp, 16 dp | queued action waiting, a chat card for a plan limit Claude waits out | |
| `doc.on.doc` | `content_copy` | 22 dp | Copy Branch Name | |
| `arrow.triangle.pull` | `merge` | 22 dp, 1 em inline | Create Pull Request…, Open Pull Request, a branch's pull request in Switch Branch | |
| `smallcircle.filled.circle` (New Branch) | `adjust` | 22 dp | From Issue… | |
| `sparkles` | `auto_awesome` | 22 dp | Auto Commit / Auto Create PR | |
| `arrow.uturn.backward` | `undo` | 22 dp | Undo Auto Pull | |
| `terminal` | `terminal` | 56 dp | "No Terminals" | |
| `minus.circle.fill` | `do_not_disturb_on` (fill) | 22 dp, 24 dp in the commit sheet | edit-mode delete ("Delete"), a file with only some of its changes in the commit | |
| `line.3.horizontal` | `drag_handle` | 22 dp | edit-mode reorder ("Reorder") | |
| `chevron.up` | `keyboard_arrow_up` | 22 dp | terminal key bar | "Up" |
| `chevron.left` (key) | `chevron_left` | 22 dp | terminal key bar | "Left" |
| `return` (⏎ cap) | `keyboard_return` | 17 dp | terminal key bar ⏎ (the platform font's ⏎ is thin) | "⏎" |
| `terminal` / `text.bubble` (key bar) | `terminal` / `chat_bubble` | 15 dp | an agent tab's key bar, beside "Terminal" / "Chat" | |
| `doc.on.clipboard` | `content_paste` | 22 dp | "Paste Image" | |
| `keyboard.chevron.compact.down` | `keyboard_hide` | 22 dp | key bar, closes the keyboard | "Hide keyboard" |
| `wand.and.stars` | `auto_fix_high` | 15–22 dp | "Rewrite", default rewrite action | |
| `arrow.down.right.and.arrow.up.left` | `close_fullscreen` | 20 dp | "Make shorter" | |
| `textformat.abc.dottedunderline` | `spellcheck` | 20 dp | "Fix grammar" | |
| `chevron.left.forwardslash.chevron.right` | `code` | 20 dp | code rewrite action | |
| `bolt.fill` | `bolt` (fill) | 20 dp | "More detailed" | |
| `arrow.right.circle.fill` | `arrow_circle_right` (fill) | 28 dp | run a rewrite action | |
| `photo.on.rectangle` | `photo_library` | 22 dp | "Photo Library" | |
| `camera` | `photo_camera` | 22 dp | "Take Photo" | |
| `video.slash` | `no_photography` | 56 dp | the pairing scanner's "Camera access is off" | |
| `doc` / `doc.text` | `description` | 22 dp menu, 17 dp mention | "Choose Files", file mention | |
| `doc.fill` | `description` (fill) | 24 dp | file attachment | |
| `film` | `movie` | 24 dp | video attachment | |
| `plus.bubble` | `add_comment` | 22 dp | "New prompt" | |
| `tray.and.arrow.down` | `move_to_inbox` | 22 dp | "Save as draft" | |
| `text.badge.plus` | `playlist_add` | 22 dp | "Send when done" | |
| `book` | `menu_book` | 22 dp | "Send without scrolling" | |
| `paperclip` | `attach_file` | 11 dp | prompt tab with attachments | |
| `eye` | `visibility` | 17 dp | preview a mentioned file | "Preview" |
| `arrow.branch` | `fork_right` | 17 dp | local branch mention | |
| `terminal` / `terminal.fill` | `terminal` | 17 dp row, 56 dp placeholder | output mention, "Active on …", "Terminal unavailable" | |
| `stop.circle` | `stop_circle` | 17 dp | terminal ended banner | |
| `star` / `star.fill` | `star` / `star` (fill) | 12–22 dp | history favorites | |
| `paperplane` | `send` | 22 dp | "Send now" | |
| `square.and.pencil` | `edit_square` | 22 dp | "Add to Composer" | |
| `exclamationmark.triangle.fill` | `warning` (fill) | 20 dp, 24 dp | failed rewrite variant, lpm update bar ("Couldn't update lpm") | |
| `exclamationmark.triangle.fill` (menu) | `warning` (fill) | 22 dp | an account at its limit (red) or close to it (amber) where one is picked | "warning" |
| `chart.bar.xaxis` | `bar_chart` | 40 dp | "No local agent usage yet" (Stats) | |
| `chart.bar.xaxis` (menu) | `bar_chart` | 22 dp | an action's long-press "Show Popup" | |
| `arrow.clockwise` (toolbar) | `refresh` | 22 dp | an action popup's Refresh | "Refresh" |
| `exclamationmark.triangle` (32 pt) | `warning` | 37 dp | "Couldn't load stats" / "Couldn't load usage" | |
| `chevron.right` / `chevron.down` (caption2) | `chevron_right` / `keyboard_arrow_down` | 17 dp in a 12 dp frame | usage row closed / open | |
| `checkmark.circle.fill` (title3) | `check_circle` (fill) | 24 dp | usage row "Always use …" / "Using …" | |
| `arrow.left.arrow.right.circle` | `swap_horizontal_circle` | 24 dp | usage row "Switch to …" | |
| `person.crop.circle` / `checkmark` | `account_circle` / `check` | 22 dp | usage row long-press "Switch to …" | |
| `envelope.open` | `drafts` | 22–24 dp | Mark read / Read (automation rows) | |
| `pause.fill` | `pause` (fill) | 22–24 dp, 15 dp on the pause banner | an automation row's Turn off swipe, "Automations are paused" | |
| `pause` (automations) | `pause` | 24 dp | the automations list's Pause all menu | "Pause all" |
| `internaldrive` | `hard_drive` | 24 dp | the card over the projects while the Mac is low on disk space | |
| `power` | `power_settings_new` | 22–24 dp | Turn on (automation rows, run bar), Turn off in a row's long press | |
| `clock.badge.questionmark` | `history_toggle_off` | 56 dp | "Automation not found" | |
| `nosign` | `block` | 30 dp | action color picker "No color" | |
| `square.and.pencil` (Notes bar) | `edit_square` | 24 dp toolbar, 56 dp empty chat | "New Chat", "No notes here yet" | "New Chat" |
| `note.text` (empty notebook) | `article` | 56 dp | "No notes yet" | |
| `plus` (notes attach menu) | `add` | 26 dp | notes composer's attach menu | "Attach" |
| `arrow.up.circle.fill` | `arrow_circle_up` (fill) | 32 dp | notes composer Send | "Send" |
| `xmark.circle.fill` (chip badge) | `close` on a 20 dp 55 % black circle | 13 dp | remove a queued note attachment | "Remove" |
| `xmark` (error banner) | `close` | 16 dp | notes error banner, lpm update bar | "Close" |
| `square.and.arrow.up` | `ios_share` | 20 dp card, 24 dp toolbar | note attachment Share | "Share" |
| `arrow.down.circle` (attachment) | `arrow_circle_down` | 20 dp | note attachment Download | "Download" |
| `photo` | `image` | 22 dp | image attachment not loaded yet | |
| `photo` (generate request) | `image` | 22 dp | an agent asking for an image | |
| `waveform` (generate request) | `graphic_eq` | 22 dp | an agent asking for audio | |
| `key` (generate request) | `key` | 22 dp | a request waiting for a key | |
| `person.badge.key` | `passkey` | 22 dp | an agent asking you to sign in to a site (`lpm signin`) | |
| `key` (saved login) | `key` | 22 dp | the saved login a sign-in request would use | |
| `checkmark` / `faceid` (sign-in) | `check` / `lock` | button icon | a sign-in request's "Approve" / "Approve with screen lock" | |
| `exclamationmark.triangle` (sign-in, footnote) | `warning` | 15 dp | why the Mac couldn't sign in; the warning before Always | |
| `hand.raised` | `back_hand` | 22 dp | the Mac menu's "Stop Agent Sign-ins…" | |
| `doc.questionmark` | `unknown_document` | 56 dp | "Can't open this session" | |
| `eye` (memory picker) | `visibility` | 17 dp | preview a saved session from the composer's memory picker | "Preview" |
| `trash` (memory session bar) | `delete` | 24 dp | delete a session memory | "Delete session" |
| `folder.fill` | `folder` (fill) | 20 dp, 26 dp in the bottom bar | folder browser path bar, the Projects tab when it's up | |
| `arrow.right.circle` | `arrow_circle_right` | 22 dp | "Go to Folder…" | |
| `folder.badge.questionmark` | `folder_limited` | 56 dp | "Can't open that folder" | |
| `exclamationmark.triangle` (largeTitle) | `warning` | 39 dp | "Couldn't load configuration" | |
| `lock` (largeTitle) | `lock` | 39 dp | "Not available for this project" | |
| `square.and.arrow.up` | `ios_share` | 20 dp | "Need lpm on your computer? Send the link" | |
| `square.and.arrow.up` | `ios_share` | 24 dp | file preview toolbar share (`ShareLink`) | "Share…" |
| `doc` (40 pt light) | `description` | 48 dp loading, 56 dp empty state | file preview loading, "Empty file", "No preview" | |
| `doc.questionmark` | `unknown_document` | 56 dp | "Couldn't open the file" | |
| `speaker.wave.2` (message) | `volume_up` | 18 dp | automation message read aloud (a message being read shows the "Reading" pill) | "Read aloud" |
| `backward.end.fill` / `forward.end.fill` | `skip_previous` / `skip_next` (fill) | 38 dp | full player's sentence skips, media notification | "Previous sentence" / "Next sentence" |
| `gobackward.15` / `goforward.15` | `replay` (mirrored for forward) with "15" drawn inside | 34 dp | full player's skips on the Mac's clip | "Back 15 seconds" / "Forward 15 seconds" |
| `play.fill` / `pause.fill` (reader) | `play_arrow` / `pause` (fill) | 20 dp in the mini player's 38 dp circle, 34 dp in the full player's 64 dp one | reader play / pause | "Play" / "Pause" |
| `xmark` (reader) | `close` | 20 dp | mini player stop | "Stop reading" |
| `scope` | `my_location` | 16 dp | "Back to reading" over the mini player | |
| `headphones` / `play.fill` (Catch up) | `headphones` / `play_arrow` (fill) | 22 dp on a 36 dp circle / 22 dp | Catch up at the top of Messages | |
| `arrow.counterclockwise` / `forward.end.fill` (Catch up) | `replay` / `skip_next` (fill) | 30 dp / 36 dp | Catch up's controls beside play | "Replay" / "Skip" |
| `mic.fill` (Catch up) | `mic` (fill) | 22 dp | "Reply by voice" | |
| `play.circle` (sample) | `play_circle` | 24 dp | Settings → Read aloud "Hear a sample" | |
| `waveform.badge.exclamationmark` | `graphic_eq` | 24 dp | "Your installed voices are all basic ones…" | |
| `arrow.clockwise` (service) | `refresh` | 17 dp | an ended service's Restart button and long-press Restart, "Reopened after lpm restarted" banner | "Restart <service>" |
| `stop.fill` (service menu) | `stop` (fill) | 24 dp | a service's long-press Stop | |
| `exclamationmark.triangle.fill` (footnote) | `warning` (fill) | 15 dp | "An action couldn't be loaded" notice | |
| `terminal` / `sparkle` (New Tab) | `terminal` / `auto_awesome` (fill) | 16 dp on a 28 dp tile | New Tab "Terminal" and agent rows (no single four-point sparkle in Material Symbols) | |
| `clock.arrow.circlepath` (agents) | `history` | 22 dp menu and row, 56 dp empty state | "Resume Session…", "Resume a Past Session…", "No Past Sessions" | |
| `arrow.triangle.branch` (session row) | `call_split` | 1 em, inline | a past session's branch in Resume Session | |
| `folder` (Files) | `folder` | 22 dp menu, 56 dp empty state | "Files", "Empty Folder" | |
| `folder.fill` / `doc` (Files rows) | `folder` (fill) / `description` | 24 dp | Files folder and file rows, Go to File results | |
| `eye` / `doc.on.doc` (Files menu) | `visibility` / `content_copy` | 22 dp | a Files row's long-press Preview, Copy Path, Copy Relative Path | |
| `calendar` | `calendar_month` | 24 dp row, 38 dp empty state | Stats "Weekly recap" row, "No agent work last week" | |
| `archivebox` | `archive` | 24 dp swipe, 22 dp menu | an agent row's swipe and long-press Archive | "Archive" |
| `envelope.open` / `envelope.badge` (agents) | `drafts` / `mark_email_unread` | 22 dp | an agent row's long-press Mark as Seen / Mark as Unread | |
| `terminal` (agent menu) | `terminal` | 22 dp | an agent row's long-press Open | |
| `chevron.down` / `chevron.up` (caption2) | `keyboard_arrow_down` / `keyboard_arrow_up` | 17 dp | "N more seen" / "Show fewer" under a project's agents | |
| `clock` (Git menu) | `schedule` | 22 dp | the project Git submenu's History | |
| `doc.on.doc` / `text.quote` (commit) | `content_copy` / `format_quote` | 22 dp menu, 13 dp after the hash | a commit's Copy Hash / Copy Message, the hash's copy button | "More" (menu) |
| `scissors` | `content_cut` | 18 dp | "This diff is too long to show in full." under a commit's file | |
| `pin` / `pin.slash` (project) | `keep` / `keep_off` | 22 dp | a project row's Pin to top / Unpin | |
| `square.stack` | `stacks` | 22 dp | Stats: all machines | |
| `hand.tap` / `bolt` / `checklist` (tips) | `touch_app` / `bolt` / `checklist` | 22 dp | a tip card's mark | |
| `xmark` (tip) | `close` | 15 dp | a tip card's close button | "Close tip" |
| `slash.circle` | `slash_circle` (drawn here: no Material Symbol has it) | 22 dp | project menu "Commands" | |
| `text.badge.plus` | `post_add` | 22 dp menu, 56 dp empty state | "Save as skill", "No skills" | |
| `tray` | `inbox` | 22 dp | a command list's "No folder" row | |
| `lock` | `folder_limited` | 24 dp | a skills list's "Other skills" row | |
| `slider.horizontal.3` (`/` menu) | `tune` | 14 dp | "Manage skills" | |
| `plus` (Commands bar) | `add` | 30 dp | a new lpm command | "New command" |
| `arrow.trianglehead.branch` / `checklist` (Git section) | `call_split` / `checklist` | 22 dp | the project screen's Git rows: the branch, Changes | |
| `arrow.triangle.merge` | `merge` | 22 dp | the CI sheet's "Ready to merge" | |
| `exclamationmark.triangle` (merge) | `warning` | 22 dp | the CI sheet's "Can't merge yet", the commits a merge would leave out | |
| `exclamationmark.octagon.fill` | `report` (fill) | 20 dp | the commit sheet's "The pre-commit hook stopped this commit" | |
| `checkmark.seal.fill` | `verified` (fill) | 22 dp row, 56 dp empty state | the CI sheet's "Merged #N", "Pull request created" | |
| `clock` (merge) | `schedule` | 22 dp | the CI sheet's "Merging when checks pass" | |
| `link` / `text.alignleft` | `link` / `format_align_left` | 24 dp | the share sheet's row for a link or text | |
| `plus.square` / `note.text` | `add_box` / `article` | 22 dp | the share sheet's "New agent tab" / "Notes" | |
| `laptopcomputer.and.iphone` | `devices` | 56 dp | the share sheet's "Connect lpm Link first" | |
| `checkmark.circle.fill` (share) | `check_circle` (fill) | 52 dp | the share sheet's "Sent to …" | |
| `clock.badge.checkmark` | `alarm_on` | 48 dp | the share sheet's "Saved for later" | |
| `bell.fill` / `exclamationmark.circle.fill` / `checkmark` / `terminal` / `plus` (app icon) | `notifications` (fill) / `error` (fill) / `check` / `terminal` / `add` | 40 dp canvas in a 108 dp adaptive icon, in the app tint (`feature/widgets` `app_shortcut_*`) | the app icon's long-press shortcuts: needs you, problem, done, working, New Tab | |
| `arrow.up.circle.fill` (History row) | `arrow_upward` on a 27 dp white circle | 19 dp in a 44 dp target | a History row's send | "Send now" |
| `at` / `plus.forwardslash.minus` / `doc.on.doc` / `checkmark` (file preview bar) | `alternate_email` / `exposure` / `content_copy` / `check` | 22 dp | the file preview's "Mention", "Diff", "Copy Path" / "Copied" | |
| `video` / `play.fill` (video answer) | `videocam` / `play_arrow` (fill) | 22 dp in the "+" menu, 23 dp on Send | the composer's "Answer as a video": its "+" row, and Send while it's on | "Answer as a video" / "Send for a video" / "Back to a text answer" |
| `arrow.counterclockwise` / `checklist` / `clock` / `map` / `play.rectangle.fill` (video subjects) | `replay` / `checklist` / `schedule` / `map` / `smart_display` (fill) | 22 dp | Send's long-press "Video of" rows while video is on and the field is empty: What you just did, My changes, Last commit, This project, Demo the app | "Recap as video" (Send) |
| `photo` (image answer) | `image` | 22 dp in the "+" menu and on Send, 16 dp on its chip | the composer's "Generate image": its "+" row (checked while on), its chip, and Send while it's on | "Generate image" / "Send for an image" / "Image, Back to a text answer" |
| `xmark` (answer chip) | `close` | 14 dp | the end of the composer's answer chip, which goes back to a text answer | |
| `waveform` (Talk) | `graphic_eq` | 28 dp on a 56 dp tint circle | the Talk button over the projects list | "Talk" |
| `plus.square.on.square` / `sparkle` / `paperplane` (Talk plan) | `library_add` / `auto_awesome` (fill) / `send` | 19 dp / 18 dp / 22 dp on a 36 dp tile | a Talk plan's steps: where, Start, Send | |
| `mic.circle.fill` (Talk) | `mic` on a label-colored circle (`DictationMicDisc`) | 20 dp on a 30 dp circle | the Talk sheet's mic | "Dictate" |
| `tag` / `wand.and.stars` / `xmark` / `chevron.up.chevron.down` / `plus` / `arrow.up` / `arrow.down` (Talk plan) | `sell` / `auto_fix_high` / `close` / `unfold_more` / `add` / `arrow_upward` / `arrow_downward` | 19 dp on a 36 dp tile / 16 dp / 12 dp in a 32 dp target / 12 dp / 16 dp / 22 dp in menus | a Talk plan's Name row, Change, a part's drop, the model and effort menus, "+ Step", Move up, Move down | "Say what to change", "Drop part N", "Add a step" |
| `clock` / `play.fill` / `xmark` (Run after menu) | `schedule` / `play_arrow` (fill) / `close` | 22 dp | an action's long-press "Run After…", "Wait for Something Else…", the waiting header, "Run Now", "Don't Run" | |
| `clock` (Run after chip, note) | `schedule` | 12 dp on the chip, 16 dp in the inputs sheet's note | a waiting action's "after CI" chip; "Runs once, after …" over its questions | |
| `sparkle` / `bolt` (Run After rows) | `auto_awesome` (fill) / `bolt` | 22 dp | the Run After sheet's agent and action rows (CI rows use `CiStateIcon`) | |
| `bell` / `bell.fill` (tell me when) | `notifications` / `notifications` (fill) | 22 dp in the menu, 20 dp on the run's sheet, 10 dp on the title | "Tell Me When It Finishes"; the title of a terminal it will tell of | "Tells you when it finishes" |
| `sparkle` (@ menu Agents) | `auto_awesome` (fill) | 17 dp | the composer's @ menu rows for the project's other agents | |
| `checklist` (To-dos) | `checklist` | 26 dp in the bottom bar, 22 dp | the To-dos tab, an empty To-dos list | |
| `square` / `checkmark.square.fill` / `square.inset.filled` (To-dos) | `check_box_outline_blank` / `check_box` (fill) / `select_check_box` | 22 dp | a to-do's box: waiting, done, waiting for review | "Mark Done", "Not Done" |
| `play.fill` / `plus` / `arrow.up.to.line` (To-dos) | `play_arrow` (fill) / `add` / `vertical_align_top` | 14 dp on a 32 dp circle / 24 dp / 22 dp | a to-do's Run, New To-do, Move to Top | "Run", "New To-do" |
| `rectangle.compress.vertical` | `density_small` | 22 dp | a prompt's menu in a conversation: Collapse All | |
| `brain.head.profile` (thought) | `psychology` | 12 dp | a thought's line in a conversation; a thought at the end of its step's line, before its time | |
| `arrow.down` / `bell.fill` (conversation) | `arrow_downward` / `notifications` (fill) | 16 dp | the conversation's jump back to the latest, and the same pill in amber while the agent needs you | "Scroll to Latest" |
| `checklist` / `checkmark` (plan) | `checklist` / `check` | 18 dp / 16 dp | a conversation's to-do list card: its header, a done to-do | |
| `cpu` (subagent) | `memory` | 18 dp | a subagent's card in a conversation | |
| `arrow.down.and.line.horizontal.and.arrow.up` | `compress` | 16 dp | "Context compacted." in a conversation | |
| `cpu` / `doc.text` / `magnifyingglass` / `pencil` / `terminal` / `ellipsis` (work line) | `memory` / `description` / `search` / `edit` / `terminal` / `more_horiz` | 1 em, inline | a finished turn's work line before "1 agent", "read 3", "searched 1", "edited 5", "ran 2", "2 more" | |
| `cpu` (agents card) | `memory` | 16 dp | the header of subagents sent off together, "3 agents · 2 running" | |
| `arrow.counterclockwise` (step mark) | `replay` | 16 dp | a conversation step's mark when a later run of the same step put its failure right, in the "Stopped" mark's grey | "Retried" |
| `person.2` (teammates) | `group` | 18 dp card, 16 dp header | a teammate's message card, in its color; the header of several, "3 teammate messages" | |
| `checkmark` / `xmark` (teammate tag) | `check` / `close` | 12 dp | a teammate's "Finished" and "Stopped" tags | |
| `doc.on.doc` / `checkmark` (teammate card) | `content_copy` / `check` | 16 dp | a teammate's card header: Copy, then "Copied"; an opened teammate line's Copy at 14 dp | "Copy" / "Copied" |
| `doc.text` / `doc.on.doc` / `checkmark` (diff header) | `description` / `content_copy` / `check` | 14 dp | an edit's diff header: "Open", Copy Path, then "Copied" | "Copy Path" / "Copied" |
| `clock` / `doc.text` (turn end) | `schedule` / `description` | 16 dp | a finished turn's "Worked …" and its changed files | |
| `chevron.down` (caption2) | `keyboard_arrow_down` | 17 dp in a 9 × 6 dp frame | after "Other Account" on a usage limit's error card in a conversation | |
| `arrow.up.left.and.arrow.down.right` | `open_in_full` | 16 dp | a step's "Show All N Lines" | |
| `doc.on.doc` / `doc.plaintext` / `text.quote` / `square.and.arrow.up` / `arrow.triangle.branch` / `plus.square.on.square` (answer) | `content_copy` / `article` / `format_quote` / `ios_share` / `fork_right` / `library_add` | 22 dp | an answer's long-press Copy, Copy as Markdown, Quote in Reply, Share, Fork Session, Fork into Copy | |
| `doc.on.doc` / `pencil` / `clock.arrow.circlepath` / `arrow.triangle.branch` (prompt) | `content_copy` / `edit` / `history` / `fork_right` | 22 dp | a prompt's long-press Copy, Edit and Resend, Rewind to Here, Fork Session | |
| `iphone` / `bolt` / `clock` / `mic` (prompt origin) | `smartphone` / `bolt` / `schedule` / `mic` | 13 dp | where a prompt came from, before its time: lpm Link, an automation, Send later, dictated | |
| `terminal` / `scroll` / `plusminus` / `smallcircle.filled.circle` / `arrow.triangle.pull` / `circle.circle` / `doc` / `folder` (prompt chip) | `terminal` / `receipt_long` / `exposure` / `adjust` / `merge` / `circle_circle` / `description` / `folder` | 14 dp on an 18 dp backing, 1 em inline | a sent prompt's captured blocks (terminal output, service logs, changes, a commit, a pull request, an issue) and its file and folder mentions | |
| `arrowshape.turn.up.left` (prompt quote) | `reply` | 13 dp | a sent prompt's quote, naming the reply it came from | |
| `chevron.down` / `chevron.up` (prompt) | `keyboard_arrow_down` / `keyboard_arrow_up` | 16 dp | a long prompt's "Show N More Lines" / "Show Less" | |
| `clock` / `exclamationmark.circle` / `arrow.clockwise` / `pencil` / `xmark` (sending prompt) | `schedule` / `error` / `refresh` / `edit` / `close` | 14 dp | a prompt on its way: "Sent · Claude reads it at its next step"; one that didn't reach the agent, its Retry, Edit and Dismiss | |
| `terminal` / `text.alignleft` / `link` / `doc.text` (step) | `terminal` / `format_align_left` / `link` / `description` | 22 dp | a step's long-press Copy Command, Copy Output, Copy Path, Open File, Copy Link | |
| `arrow.up.right` (step) | `arrow_outward` | 12 dp | a step's Open pill, after its chevron, opening the page it made (an artifact) | |
| `arrow.up.right` (lesson) | `arrow_outward` | 12 dp | the answer video sheet's "Lesson · 2:06", opening it on YouTube | "Watch the lesson, 2:06" |
| `checkmark.circle` / `exclamationmark.circle` (video quality) | `check_circle` / `error` | 16 dp | whether a video's on-screen text gets checked at the quality picked, in green or orange | |
| `photo` (prompt image) | `image` | 22 dp | a prompt's image that couldn't load | |
| `chevron.up` / `chevron.down` (find) | `keyboard_arrow_up` / `keyboard_arrow_down` | 24 dp | a step's output sheet: Previous Match, Next Match | "Previous Match", "Next Match" |
| `doc.on.doc` / `speaker.wave.2` / `arrowshape.turn.up.left` / `slider.horizontal.3` (reply More) | `content_copy` / `volume_up` / `reply` / `tune` | 22 dp | a reply's More: Copy, Read Aloud and Quote in Reply when the footer leaves them out of the row, Customize Footer… | |
| `lock.fill` (subheadline) | `lock` (fill) | 16 dp | Reply Footer's More row, "Always Shown" | |
| `info.circle` / `lightbulb` / `exclamationmark.bubble` / `exclamationmark.triangle` / `exclamationmark.octagon` (callout) | `info` / `lightbulb` / `feedback` / `warning` / `report` | 15 dp | a reply's Note, Tip, Important, Warning and Caution callouts, in the callout's color | |
| `arrow.up.circle.fill` (follow-up) | `arrow_circle_up` (fill) | 24 dp | a reply's closing next step: ask for it in the composer | "Ask: …" |
| `chevron.down` / `chevron.up` (code block) | `keyboard_arrow_down` / `keyboard_arrow_up` | 16 dp | a long code block's "Show All 40 Lines" / "Show Less" | |
| `stop.fill` / `checkmark.circle` / `pencil` / `arrow.right` (stop recap) | `stop` (fill) / `check_circle` / `edit` / `arrow_forward` | 16 dp | a stopped turn's recap: "You stopped …", "3 of 5 to-dos done", "Edited 2 files", "Next was …" | |
| `chevron.down` / `chevron.up` (reply files) | `keyboard_arrow_down` / `keyboard_arrow_up` | 13 dp | a reply line's "3 files", opening and closing them under the reply | |
| `square` / `checkmark.square` / `checkmark` (question form tabs) | `check_box_outline_blank` / `check_box` / `check` | 15 dp | a question form's tabs: not answered, answered, Submit | |
| `chevron.left` / `chevron.right` / `chevron.up` / `chevron.down` / `square.and.pencil` / `xmark` (question form keys) | `chevron_left` / `chevron_right` / `keyboard_arrow_up` / `keyboard_arrow_down` / `edit_square` / `close` | 15 dp | a question form's previous and next question, preview above and below, Note and Cancel | "Previous question", "Next question", "Preview the answer above", "Preview the answer below" |
| `arrow.turn.down.left` (ask option) / `xmark.circle.fill` (note) | `keyboard_return` / `cancel` (fill) | 16 dp / 18 dp | the answer Enter would pick in a conversation's question card; closing a question form's note | "Close the note" |
| `pencil.line` / `message` (ask option) | `edit` / `chat_bubble` | 18 dp | a question card's text box, written in the card, and its "Chat about this", on a Mac that writes answers | |
| `pencil.line` / `xmark` (answer in the message box) | `edit` / `close` | 15 dp | the strip over the message box while it writes the answer to the agent's question, and putting it away | "Don't answer here" |

## The watch app

`:wear` (lpm Link on Wear OS) keeps its own copies of the drawables it draws, in
`wear/src/main/res/drawable`, with the same names and the same mapping as above; copy one
from this module, or add it with `tools/add-icon.sh` and move it there. A Talk step's
symbol comes from the phone by its SF Symbol name and `stepIcon` maps it.

| SF Symbol | Material Symbol | Draw size | Where | iOS name |
|---|---|---|---|---|
| `hand.raised.fill` / `questionmark.circle` / `checkmark.circle` (watch kind) | `back_hand` (fill) / `help` / `check_circle` | 14 dp | a watch item's kind, in its color: Permission, Question, Finished | |
| `mic.fill` | `mic` (fill) | 24 dp | the list's Talk button | "Talk" |
| `mic` (watch) | `mic` | 18 dp | a button that takes words, and the words field | |
| `clock` (watch chip) | `schedule` | 14 dp | a suggestion said on this watch before | "Recent" |
| `checkmark.circle.fill` / `exclamationmark.triangle.fill` (watch outcome) | `check_circle` (fill) / `warning` | 44 dp | "Sent to Claude" / "Not sent" | |
| `chevron.right` (watch plan) | `chevron_right` | 18 dp | a plan's missing project or agent, which opens the pick list | |
| `questionmark.bubble` (watch Talk) | `contact_support` | 18 dp in Recent | a sentence the Mac answered, among Talk's recent sentences | |
| `clock` / `plus.square.on.square` / `sparkle` / `terminal` / `paperplane` / `play` / `stop` / `arrow.clockwise` / `bolt` (watch plan steps) | `schedule` / `library_add` / `auto_awesome` (fill) / `terminal` / `send` / `play_arrow` (fill) / `stop` (fill) / `refresh` / `bolt` | 16 dp in a plan, 18 dp in Recent | a Talk plan's rows and recent sentences | |
| `bubble.left.and.text.bubble.right` (replies) | `forum` | 22 dp, 48 dp | the projects "…" menu's Messages, and Messages with no replies | |
| `envelope.open` / `envelope.badge` (replies) | `drafts` / `mark_email_unread` | 22 dp | a reply's swipe and long-press Mark as Read / Mark as Unread | |
| `checkmark` (read mark) | `check` | 14 dp | Mark as Read on a finished session's last reply, and "Read" once it is | |
| `envelope.open` / `envelope.badge` (terminal) | `drafts` / `mark_email_unread` | 22 dp | a terminal's "…" menu: Mark as Read / Mark as Unread | |
| `person.crop.circle.badge.clock` | `pending_actions` | 22 dp | Git section and Git menu "Waiting for your review" | |
| `doc.text.magnifyingglass` | `find_in_page` | 22 dp | a pull request's "Files changed" row | |
| `text.bubble.fill` | `chat_bubble` (fill) | 13 dp | how many notes you left on a pull request's file | |
| `checklist` / `pencil` / `hand.raised` / `wand.and.stars` / `exclamationmark.shield` (chat mode) | `checklist` / `edit` / `back_hand` / `auto_fix_high` / `gpp_maybe` | 22 dp | a chat's Mode in the "…" menu and its choices: Plan First, Accept Edits, Ask First, Auto, any other | |
| `paragraphsign` | `format_paragraph` | 22 dp | a diff menu's Hide Whitespace, with `check` at its end while on | |
