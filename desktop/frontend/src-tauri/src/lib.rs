mod action_exec;
mod action_labels;
mod actions;
mod adopt;
mod agent_activity;
mod agent_activity_claude;
mod agent_activity_codex;
mod agent_caps;
mod agent_box;
mod agent_checkpoint;
mod agent_checkpoint_back;
mod agent_checkpoint_changed;
mod agent_checkpoint_file;
mod agent_checkpoint_git;
mod agent_checkpoint_held;
mod agent_checkpoint_lost;
mod agent_checkpoint_patch;
mod agent_checkpoint_restore;
mod agent_checkpoint_store;
mod agent_checkpoint_undo;
mod agent_checkpoint_whose;
mod agent_command_files;
mod agent_command_tail;
mod agent_conversation;
mod agent_conversation_answers;
mod agent_conversation_artifact;
mod agent_conversation_asked;
mod agent_conversation_background;
mod agent_conversation_claude;
mod agent_conversation_codex;
mod agent_conversation_codex_commands;
mod agent_conversation_codex_edits;
mod agent_conversation_codex_entries;
mod agent_conversation_codex_fork;
mod agent_conversation_codex_turns;
mod agent_conversation_commands;
mod agent_conversation_detail;
mod agent_conversation_extras;
mod agent_conversation_feed;
mod agent_conversation_fork;
mod agent_conversation_image;
mod agent_conversation_kept;
mod agent_conversation_media;
mod agent_conversation_opencode;
mod agent_conversation_opencode_agents;
mod agent_conversation_opencode_detail;
mod agent_conversation_opencode_rows;
mod agent_conversation_opencode_search;
mod agent_conversation_opencode_tools;
mod agent_conversation_outcome;
mod agent_conversation_pins;
mod agent_conversation_plan;
mod agent_conversation_proposal;
mod agent_conversation_ran;
mod agent_conversation_rewound;
mod agent_conversation_search;
mod agent_conversation_sidechain;
mod agent_conversation_source;
mod agent_conversation_subagent;
mod agent_conversation_teammate;
mod agent_conversation_thought;
mod agent_conversation_todos;
mod agent_conversation_tools;
mod agent_conversation_turn;
mod agent_conversation_usage;
mod agent_conversation_whole;
mod agent_conversation_workflow;
mod agent_dialog;
mod agent_env;
mod agent_handoff;
mod agent_handoff_doc;
mod agent_install;
mod agent_fork_title;
mod agent_last_answer;
mod agent_last_answer_codex;
mod agent_last_answer_opencode;
mod agent_launch_modes;
mod agent_limits;
mod agent_limits_codex;
mod agent_limits_login;
mod agent_limits_share;
mod agent_models;
mod agent_opencode_parts;
mod agent_opencode_store;
mod agent_rewind;
mod agent_screen_held;
mod agent_screen_mode;
mod agent_screen_tail;
mod agent_session_titles;
mod agent_sessions;
mod agent_sessions_claude;
mod agent_sessions_codex;
mod agent_sessions_cursor;
mod agent_sessions_fold;
mod agent_sessions_gemini;
mod agent_sessions_opencode;
mod agent_status_screen;
mod agent_usage;
mod agent_usage_claude;
mod agent_usage_claude_kept;
mod agent_usage_codex;
mod agent_usage_detail;
mod agent_usage_machines;
mod agent_usage_merge;
mod agent_usage_removed;
mod agent_usage_timeline;
mod agentany;
mod agentbatch;
mod agentapprove;
mod agentbrowser;
mod agentchildren;
mod agentcode;
mod agentcp;
mod agentdirs;
mod agentexec;
mod agentexit;
mod agentfiles;
mod agentkind;
mod agentmentions;
mod agentnest;
mod agentgrant;
mod agentmissed;
mod agentlook;
mod agentrace;
mod agentturn;
mod aigen;
mod aigen_agent_limit;
mod aigen_limit;
mod aigen_split;
mod applog;
mod answervideo;
mod appnap;
mod approvalgrace;
mod attention_badge;
mod audio_latency;
mod audio_length;
mod autorestart;
mod away;
mod autosync;
mod bannerclick;
mod bannertest;
mod bannerwithdraw;
mod bgtasks;
mod bounds;
mod branch_links;
mod browser;
mod browser_downloads;
mod browser_errors;
mod browser_failed;
mod browser_find;
mod browser_keys;
mod browser_loading;
mod browser_pick;
mod browser_snapshot;
mod cappedlog;
mod ci_checks;
mod ci_commits;
mod ci_durations;
mod ci_fix_loop;
mod ci_fix_loop_rules;
mod ci_prompt;
mod ci_watch;
mod claude_account_pin;
mod claude_account_removal;
mod claude_choice;
mod claude_dirs;
mod claude_fork_at;
mod claude_limit_hits;
mod claude_limit_reading;
mod claude_limit_stops;
mod claude_live_model;
mod claude_login_cmd;
mod claude_pool;
mod claude_pool_members;
mod claude_pool_pick;
mod claude_pool_store;
mod claude_runner;
mod claude_session_move;
mod claude_session_choices;
mod claude_session_state;
mod claude_statusline;
mod claude_transcripts;
mod claude_trust;
mod claude_turn;
mod claude_usage_read;
mod cli_install;
#[cfg(any(target_os = "linux", all(unix, test)))]
mod cli_install_linux;
#[cfg(any(windows, test))]
mod cli_install_windows;
mod clipboard;
mod cloneprogress;
mod clonerun;
mod cmd_inputs;
mod cmdmarks;
mod codex_accounts;
mod codex_choice;
mod codex_login;
mod codex_statusline;
mod codex_turn;
mod codexfeature;
mod codextrust;
mod command_run;
mod commands_real;
mod config;
mod config_cmds;
mod config_edit;
mod configclassify;
mod configwatch;
mod conptyhost;
#[cfg(any(windows, test))]
mod conptyreply;
mod control;
mod copy_committed;
#[cfg(not(windows))]
mod copy_discard;
mod copy_git;
mod copy_merge;
mod copy_only_here;
mod copy_prune;
mod copy_pull;
mod copy_reinstall;
mod copy_script_run;
mod copy_scripts;
mod copy_setup;
mod copy_space;
mod copy_steps;
mod copy_used;
mod copy_tasks;
mod copy_unsaved;
mod copy_worktrees;
mod copyports;
mod copyports_app;
mod crashreport;
#[cfg(all(target_os = "macos", feature = "desktop"))]
mod ctrl_return;
mod daemonize;
mod daemonlaunch;
mod dailyping;
mod deletable;
mod detached;
mod detect;
#[cfg(any(windows, test))]
mod dib_png;
#[cfg(target_os = "macos")]
mod dirclone;
#[cfg(any(windows, test))]
mod dirdelete;
mod disk;
mod diskspace;
mod diskusage;
mod foldersize;
mod dockmenu;
mod donehold;
mod duplicate_space;
mod envhand;
mod envref;
mod envsecret;
mod explaincast_dirs;
mod explaincast_update;
mod fdlimit;
mod file_browser;
mod file_download;
mod file_marks;
mod file_match;
mod file_ops;
mod file_replace;
mod file_search;
mod file_search_filter;
mod file_search_ssh;
mod fileput;
mod files;
mod firstlaunch;
mod fonts;
mod forge_signin;
mod fsatomic;
mod fslink;
mod fsname;
mod fsperm;
mod fwdspool;
mod gallery;
mod generate;
mod generated_commands;
mod git;
mod git_branch_base;
mod git_history;
mod git_branch_loss;
mod git_merge_trial;
mod git_halfway;
mod git_history_search;
mod git_mentions;
mod git_unreadable;
mod gitautopull;
mod gitbring;
mod gitbringapply;
mod gitbringhost;
mod gitbringrun;
mod gitconflict;
mod gitdiscards;
mod gitfirstsync;
mod gitfollow;
mod gitfollowrun;
mod gitfollowstore;
mod githook;
mod githook_text;
mod githost;
mod github_star;
mod gitignore;
mod gitkept;
mod gitlab_ci;
mod gitlab_issues;
mod gitlab_merge;
mod gitlab_mr;
mod gitlab_review;
mod gitlab_threads;
mod githeaddiff;
mod gitlines;
mod gitoutside;
mod gitimages;
mod gitparts;
mod gitpaths;
mod gitmoved;
mod gitorigin;
mod gitpush;
mod gitputback;
mod gitresolve;
mod gitresolve_run;
mod gitscratch;
mod gitsecrets;
mod gitstage;
mod gitsync;
mod gitsyncend;
mod gitundo;
mod gitwatch;
mod gitwatchhost;
mod gitworkstate;
mod handoff;
mod handoffhost;
mod handoffland;
mod handofftake;
#[cfg(feature = "headless")]
mod headless;
mod hookform;
mod hooks;
mod host_file;
mod hostautoupdate;
mod hostclaude;
mod hostfilesave;
mod hostfolders;
mod hostjobs;
mod hosttimezone;
mod htmlproto;
mod ignoredhost;
mod ignoredkeep;
mod ignoredpath;
mod ignoredrun;
mod ignoredscan;
mod ignoredset;
mod ignoredstep;
mod ignoredsync;
mod ignoredwrite;
mod image_share;
mod image_size;
#[cfg(windows)]
mod installchoices;
mod instruction_rules;
mod interface_size;
mod interval;
mod ignored_own;
mod inuse;
mod ipc;
mod ipc_gate;
mod issue_branch;
mod issue_watch;
mod issue_watch_github;
mod issue_watch_gitlab;
mod issue_watch_linear;
mod issue_watch_state;
mod issues;
mod jobcal;
mod jobcron;
mod jobcronline;
mod jobmemory;
mod jobopen;
mod jobs;
mod jobsocket;
mod jsonsplice;
mod keepawake;
mod keepawake_cmds;
mod keepawake_headsup;
mod keepawake_hold;
mod keepawake_lid;
mod keepawake_model;
mod keepawake_session;
mod keepawake_sharing;
mod kokoro_install;
mod kokoro_python;
#[cfg(unix)]
mod kokoro_venv;
mod label_git;
mod label_probes;
mod label_template;
mod label_watch;
mod last_turn;
mod lastprofile;
mod laststart;
mod launch_pick;
mod leftover_pages;
mod lesson;
mod lifecycle;
mod limit_reminders;
mod linear;
mod link_icons;
mod linkhelper;
mod linkhelper_agent;
mod linkwatch;
mod localday;
mod localnetwork;
mod log_streaming;
mod login_env;
mod loginitem;
mod logins;
mod loopbackhttp;
mod loopbackpeer;
mod lpm_commands;
mod lpm_commands_cmds;
mod lpm_commands_doc;
mod lpm_commands_expand;
mod lpm_commands_folds;
mod lpm_commands_git;
mod lpm_commands_import;
mod lpm_commands_inside;
mod lpm_commands_layout;
mod lpm_commands_leftovers;
mod lpm_commands_local;
mod lpm_commands_mark;
mod lpm_commands_migrate;
mod lpm_commands_names;
mod lpm_commands_ops;
mod lpm_commands_remote;
mod lpm_commands_shared;
mod lpm_commands_snapshot;
mod lpm_commands_usage;
mod lpm_skill_changes;
mod lpm_skill_sources;
mod lpm_skill_updates;
mod mail_accounts;
mod mail_imap;
mod mail_message;
mod mail_preview;
mod mail_stopped;
mod mail_watch;
mod mainwindow;
mod mcp_servers;
mod mdns;
mod mediacache;
mod mediahttp;
mod mediapeer;
mod mediaproto;
mod memroom;
mod menu;
mod message_history;
mod message_history_drafts;
mod message_history_folders;
mod message_history_machines;
mod message_history_original;
mod message_history_repeats;
mod message_history_search;
mod message_history_undo;
mod missedlist;
mod msysmounts;
mod netif;
mod nextask;
mod nextinline;
mod notes_blobs;
mod notes_cmds;
mod notes_plain;
mod notes_store;
mod notifychannels;
mod onepassword;
mod openin;
mod openlink;
mod originwatch;
mod osproc;
mod packages_back;
mod palette_chat_search;
mod page_holes;
mod page_messages;
mod pageserver;
mod paneexit;
mod panehook;
#[cfg(any(windows, test))]
mod panestop;
mod pausedturn;
mod peer;
mod peerclient;
mod peercopy;
mod peercopysync;
mod peerdiscovery;
mod peerfileput;
mod peerhealth;
mod peerlogwatch;
mod peermacupdate;
mod peeropen;
mod peerread;
mod peersettings;
mod peerssh;
mod peersshfetch;
mod peersshcheck;
mod peersshexplain;
mod peersshidentity;
mod peersshlogin;
mod peersshphase;
mod peersshrun;
mod peersshsetup;
mod peersshstop;
mod peersync;
mod peertls;
mod peertunnel;
mod peerupdate;
mod peeruploadhost;
mod peeruploadrun;
mod phonefile;
mod phonon;
mod popup_cache;
mod popup_content;
mod popup_page;
mod popup_run;
mod popup_view;
mod portforward;
mod portforwardstore;
mod portowners;
mod portpolicy;
mod ports;
mod portsall;
mod portsprobe;
#[cfg(any(windows, test))]
mod portsprobe_windows;
mod porttunnel;
mod pr_branch_update;
mod pr_duplicate;
mod pr_inbox;
mod pr_inbox_stacks;
mod pr_merge_rules;
mod pr_merge_watch;
mod pr_review_submit;
mod pr_watch;
mod pr_watch_github;
mod pr_watch_gitlab;
mod pr_watch_state;
mod pr_watch_text;
mod pr_worktree;
mod procinfo;
#[cfg(any(target_os = "macos", target_os = "linux"))]
mod procpath;
mod proctree;
mod procwin;
mod project_about;
mod project_archive;
mod project_folder;
mod project_labels;
mod project_paths;
mod project_size;
mod projectmarks;
mod projectnotify;
mod projectorder;
mod projects_crud;
mod prompt_origin;
mod pty;
mod ptyended;
mod ptyopening;
mod ptymodes;
mod ptyring;
mod pull_request;
mod pull_request_approval;
mod pull_request_about;
mod pull_request_changes;
mod pull_request_list;
mod pull_request_merge;
mod pull_request_review;
mod pull_stacks;
mod quickterm;
mod quicktermkeep;
mod quicktermwin;
mod quiethours;
mod readiness;
mod readyplan;
mod readyprobe;
mod readyspec;
mod rebuildable;
mod recent_folders;
mod releasenotes;
mod releases;
mod releasesite;
mod refusal;
mod remote;
mod remote_agents;
mod remote_answers;
mod remote_chat_search;
mod remote_ci;
mod remote_claude;
mod remote_codex;
mod remote_files;
mod remote_git_auto;
mod remote_history;
mod remote_lpm_commands;
mod remote_machines;
mod remote_mcp_servers;
mod remote_memory;
mod remote_notes;
mod remote_pins;
mod remote_popup;
mod remote_run_after;
mod remote_seen;
mod remote_service_logs;
mod remote_update;
mod remote_upload;
mod remotepresence;
mod remoteshell;
mod remotessh;
mod remotestore;
mod remotetls;
mod repo_setup;
mod repo_watch;
mod restartspec;
mod restorecmd;
mod review_threads;
mod rowstats;
mod rt;
mod run_after;
mod runcancel;
mod runfolder;
mod runguard;
mod runguard_starts;
mod runqueue;
mod runresults;
mod runroom;
mod runsetup;
#[cfg(windows)]
mod runjob;
mod runningcommands;
mod secrets;
mod secretscan;
mod send_later;
mod send_later_edit;
mod send_later_model;
mod send_later_queue;
mod sendto;
mod services;
mod servicesbuild;
mod session_memory;
mod session_memory_files;
mod session_memory_scope;
mod sessionclient;
mod sessiond;
mod sessionpane;
mod sessionproto;
mod sessions;
mod sharedsetup;
mod sharelink;
mod sharenoise;
mod sharerelay;
mod sharerelaydial;
mod shellgroup;
mod shellpath;
#[cfg(any(windows, test))]
mod shellprompt;
mod shells;
mod shellwrap;
mod ship_options;
mod signin;
mod shell_setup;
mod skill_install;
mod skill_install_remote;
mod skillsync;
mod skillsync_kept;
mod skillsync_shared;
mod sleepwatch;
mod sockdeliver;
mod socketsrv;
mod sound;
mod speech;
mod sshaskpass;
mod sshconfig;
mod sshexec;
mod sshfolderlist;
mod sshcheck;
mod sshfolders;
mod sshhostkey;
#[cfg(windows)]
mod sshjob;
mod sshjoin;
mod sshsignin;
mod sshkey;
mod sshprobe;
mod sshprogram;
mod sshstatuswarn;
mod sshsync;
mod start_installs;
mod start_without;
#[cfg(any(windows, test))]
mod sshsync_tar;
mod startcheck;
mod status;
mod statusask;
mod statusbanner;
mod statusfwd;
mod statusnotify;
#[cfg(any(windows, test))]
mod statusrelay;
mod statusroute;
mod support_attach;
mod support_finish;
mod support_fix;
mod support_fixed;
mod support_recording;
mod support_reports;
mod support_sandbox;
mod support_screenshot;
mod syncbatch;
mod synckeys;
mod syncpick;
mod syncstate;
mod syncsurface;
mod sys;
mod syspower;
mod tab_close;
mod tab_requests;
mod tab_when_done;
mod tabsend;
mod tabshare;
mod tailnet;
mod tailnet_cmds;
mod tailnet_dial;
mod talkplan;
mod telegram;
mod telegram_trouble;
mod telegramanswer;
mod telegramask;
mod telegramasks;
mod telegramfmt;
mod telegramlink;
mod telegrampoll;
mod telegramsync;
mod tell_when;
mod templates;
mod termclient;
mod termenv;
mod termgrid;
mod termhost;
mod termhosted;
mod termhostterm;
mod terminal_move;
mod terminalreveal;
mod termfolder;
mod termkeep;
mod termlook;
mod termproto;
mod termrun;
mod termvt;
mod termwidth;
mod testreport;
mod textinput;
mod tmuxmigrate;
mod todo_run_files;
mod todos;
mod todos_asking;
mod todos_day;
mod todos_images;
mod todos_model;
mod todos_socket;
mod transfer;
mod trash;
#[cfg(any(windows, test))]
mod treecopy;
mod ttl_cache;
mod tts;
mod typinghere;
mod uninstall;
mod untrusted;
mod updatebusy;
#[cfg(target_os = "macos")]
mod updatebundle;
mod updatechannel;
mod updateidle;
mod updateimpact;
mod updatejob;
mod updatenote;
#[cfg(any(not(target_os = "macos"), test))]
mod updatenotice;
mod updateproof;
mod updates;
mod updates_windows;
mod updatesocket;
mod upload;
mod vault;
mod vault_backup;
mod vault_cmds;
#[cfg(windows)]
mod vaultcred;
#[cfg(target_os = "macos")]
mod vaultkeychain;
mod vaultkeyfile;
mod video_keys;
mod video_settings;
mod video_setup;
mod video_voice_sample;
mod videomaking;
mod voicetotext;
#[cfg(target_os = "macos")]
mod voicetotext_api;
mod wakeonlan;
mod walltimer;
mod watchfilter;
mod webengine;
#[cfg(any(target_os = "linux", test))]
mod webprocess;
mod weekly_recap;
mod weekly_recap_git;
#[cfg(windows)]
mod wincred;
#[cfg(all(feature = "desktop", any(target_os = "linux", windows, test)))]
mod windowcheck;
mod windowready;
#[cfg(windows)]
mod winfocus;
#[cfg(windows)]
mod winhandoff;
#[cfg(any(windows, test))]
mod winopen;
#[cfg(windows)]
mod winpath;
mod workchoice;
mod workoutput;
mod workruns;
mod worksaved;
mod worktotals;
mod worksharing;
mod workwaits;
mod worktree_files;
mod worktree_start;
mod wsl;
mod wslimit;
mod wslprompt;
mod wslstatus;
#[cfg(windows)]
mod wslterm;
mod yamlsplice;
mod zone_layers;
mod zones;

// Bring every command fn into scope so the generated `all_command_handlers!`
// macro (which lists them unqualified) resolves the hand-written real
// commands and the generated stubs.
use actions::*;
use adopt::free_project_name;
use agent_caps::{
    create_agent_skill, delete_agent_skill, generate_agent_skill, list_agent_capabilities,
    preview_agent_skill_delete, read_agent_capability, update_agent_skill, write_agent_capability,
};
use agent_checkpoint_file::{agent_checkpoint_file_plan, agent_checkpoint_file_restore};
use agent_checkpoint_restore::{
    agent_checkpoint_plan, agent_checkpoint_restore, agent_checkpoints,
};
use agent_conversation_commands::*;
use agent_conversation_search::agent_conversation_search;
use agent_handoff::write_handoff_memory;
use agent_fork_title::*;
use agent_last_answer::*;
use agent_limits::*;
use agent_models::agent_models;
use agent_session_titles::*;
use agent_sessions::*;
use agent_usage::*;
use agent_usage_machines::agent_usage_machines;
use agentapprove::{peer_agent_answer, peer_agent_requests};
use agentmissed::{peer_agent_missed, peer_agent_missed_close};
use agentmentions::agent_mention_computers;
use worksaved::work_history;
use worksharing::{
    set_work_sharing, set_work_sparing, stop_work, work_output, work_sharing, work_sharing_use,
};
use aigen::*;
use aigen_limit::use_ai_account;
use aigen_split::generate_commit_split;
use attention_badge::set_attention_badge;
use audio_latency::audio_output_latency;
use autorestart::stop_restarting_service;
use branch_links::{branch_links, branch_pulls};
use browser::*;
use browser_errors::*;
use browser_find::*;
use browser_loading::*;
use browser_pick::*;
use ci_checks::*;
use ci_commits::recent_commit_checks;
use ci_durations::usual_check_times;
use ci_fix_loop::armed::arm_ci_fix_loop;
use ci_fix_loop::{cancel_ci_fix_loop, ci_fix_loop_state, start_ci_fix_loop};
use claude_account_pin::*;
use claude_account_removal::*;
use claude_limit_stops::{claude_limit_stop, dismiss_claude_limit_stop};
use claude_pool::{
    accept_claude_pool_pick, claude_pool_state, resume_claude_pool, set_claude_pool,
};
use claude_session_move::*;
use claude_session_choices::*;
use claude_session_state::*;
use claude_statusline::*;
use claude_transcripts::*;
use claude_usage_read::*;
use cli_install::*;
use clipboard::*;
use clonerun::cancel_clone;
use codex_statusline::*;
use command_run::*;
use codex_accounts::*;
use codex_choice::*;
use commands_real::*;
use config_cmds::*;
use control::*;
use copy_merge::{copy_merge_into_original, copy_merge_preview};
use copy_only_here::copy_only_here;
use copy_space::{copy_space, free_copy_space};
use disk::auto::asked::disk_auto_now;
use disk::auto::disk_auto;
use disk::auto::room::disk_low;
use disk::folders::{disk_add_folder, disk_forget_folder};
use disk::history::{disk_history, disk_note};
use disk::keep::disk_keep;
use disk::largest::disk_largest;
use copy_used::copy_used;
use disk::simulator_apps::disk_simulator_apps;
use disk::worktrees::disk_open_worktree;
use disk::others::{disk_other_parts, disk_other_size, disk_others};
use disk::outlook::disk_outlook;
use disk::picks::{disk_pick, disk_pick_age, disk_picks, disk_reset_picks};
use disk::reset::disk_reset;
use disk::sizes::disk_checked;
use disk::waiting::{disk_wait, disk_waiting};
use disk::{disk_clean, disk_clean_unused, disk_in_use_size, disk_look, disk_places};
use copy_scripts::{allow_copy_scripts, copy_scripts, set_copy_scripts};
use copy_setup::{copy_setup_output, stop_copy_setup};
use copyports_app::set_copy_ports;
use crashreport::{crash_report_config, crash_reports_allowed};
use dailyping::{adding_project, daily_ping_available};
use detached::*;
use diskspace::machine_disk_space;
use duplicate_space::duplicate_space;
use envsecret::{
    env_secret_states, env_secret_stores, one_password_fields, one_password_items, save_env_secret,
};
use file_browser::*;
use file_download::*;
use file_marks::git_file_marks;
use file_ops::*;
use file_replace::*;
use file_search::*;
use files::*;
use fonts::*;
use answervideo::{answer_video_remake, answer_video_remove, answer_video_start};
use gallery::{gallery_media, gallery_trash, note_video_request};
use videomaking::videos_making;
use forge_signin::forge_problem;
use generate::approval::{generate_answer, generate_requests};
use generate::commands::{
    clear_generate_key, generate_allowed_projects, generate_forget_projects, generate_key_status,
    generate_options, generate_usage, generated_file_record, set_generate_key,
};
#[allow(unused_imports)]
use generated_commands::*;
use git::*;
use git_branch_base::git_branch_base;
use git_history::{git_commit_file_patch, git_commit_files, git_history};
use git_branch_loss::branch_loss;
use git_merge_trial::merge_trial;
use git_history_search::git_history_search;
use git_mentions::{git_recent_commits, git_show_commit};
use gitautopull::{git_auto_pull, git_auto_pull_last, git_auto_pull_undo, set_auto_pull};
use gitdiscards::{git_discarded, git_restore_discarded};
use gitimages::git_image_version;
use gitfollow::{follow_list, follow_pause, follow_resume, follow_stop};
use gitputback::follow_put_back;
use githook::{git_commit_checked, git_commit_parts};
use githost::git_host_info;
use github_star::{github_set_star, github_starred};
use gitlines::{git_diff_stat, git_file_line_counts};
use gitorigin::git_origin_status;
use gitparts::git_file_parts;
use gitpush::git_push_rebasing;
use gitresolve::{
    git_continue_merge, git_mark_conflict_resolved, git_merge_state, git_take_conflict_side,
};
use gitresolve_run::git_stop_conflict_ai;
use gitsecrets::git_scan_secrets;
use gitsync::{sync_project_cancel, sync_project_start};
use gitundo::{git_amend_commit, git_redo_commit, git_undo_commit};
use gitwatch::{start_watching_project, stop_watching_project};
use handoff::handoff_send;
use handofftake::handoff_take;
use hooks::*;
use host_file::read_host_file;
use htmlproto::html_preview_root;
use ignoredset::ignored_sync_set;
use ignoredsync::{
    ignored_sync_cancel, ignored_sync_forget, ignored_sync_list, ignored_sync_read,
    ignored_sync_save, ignored_sync_saved, ignored_sync_start, ignored_sync_undo,
};
use image_share::{copy_png_image, save_png_image, share_png_image};
use instruction_rules::{read_repo_rules, set_use_global_instructions};
use interface_size::set_interface_size;
use issue_branch::branch_issue;
use issues::{issue_labels, open_issues, read_issue};
use jobs::ask::*;
use jobs::pause::{pause_jobs, resume_jobs};
use jobs::skip_next::{skip_job_run, unskip_job_run};
use jobs::*;
use keepawake_cmds::{keep_awake_lock, keep_awake_set, keep_awake_set_prefs, keep_awake_state};
use keepawake_lid::keep_awake_lid;
use label_probes::refresh_action_label;
use last_turn::git_last_turn;
use leftover_pages::*;
use lesson::*;
use lifecycle::{quit_app, quit_request_heard};
use limit_reminders::*;
use linear::{linear_connect, linear_disconnect, linear_status};
use link_icons::link_icon;
use linkhelper_agent::remote_set_open_from_phone;
use log_streaming::*;
use loginitem::{login_item_set, login_item_state};
use logins::chrome_import::{chrome_import_pick, chrome_import_save, chrome_password_settings};
use logins::commands::{
    agent_browser_act, login_add, login_check, login_code, login_edit, login_remove, signins_stop_everything,
    site_remove, site_sign_in, site_sign_out, site_signed_in, sites_check, sites_page,
};
use logins::never::site_ask_again;
use logins::vaulted::{login_vault_item, login_vault_items};
use lpm_commands_cmds::{
    convert_skill, create_lpm_command_folder, delete_lpm_command, delete_lpm_command_folder,
    expand_lpm_command, import_lpm_commands, list_lpm_commands, load_skill_folds, move_other_skill,
    record_slash_command, rename_lpm_command_folder, save_lpm_command, set_skill_fold,
};
use lpm_skill_changes::skill_changes;
use lpm_skill_updates::{share_other_skill, skill_updates, update_skills};
use mail_accounts::*;
use mail_preview::*;
use mail_stopped::{mail_stopped, mail_stopped_close};
use mcp_servers::{
    get_mcp_server, list_mcp_servers, remove_mcp_server, save_mcp_server, set_mcp_server_enabled,
};
use mediahttp::media_http_base;
use message_history::*;
use message_history_folders::*;
use message_history_undo::*;
use msysmounts::get_msys_mounts;
use nextask::agent_asks;
use notes_cmds::drafts::*;
use notes_cmds::mentions::*;
use notes_cmds::others::*;
use notes_cmds::*;
use openin::*;
use openlink::take_open_link;
use originwatch::watch_origin_refs;
use page_holes::*;
use pageserver::*;
use palette_chat_search::palette_chat_search;
use pausedturn::finish_paused_agent;
use peer::{
    peer_dispatch_reply, peer_host_cancel_pairing, peer_host_respond_pairing,
    peer_host_revoke_device, peer_host_set_agent_files, peer_host_set_config,
    peer_host_start_pairing, peer_state,
};
use peerclient::{
    peer_add, peer_add_ssh_host, peer_agent_files_set, peer_check_ssh_address, peer_invoke,
    peer_joined_shares, peer_pair_cancel, peer_pair_request, peer_reconnect, peer_remote_pair,
    peer_remove, peer_set_alias, peer_set_auto_sync, peer_set_enabled, peer_set_ssh_address,
    peer_share_ask_type, peer_share_join, peer_share_join_cancel, peer_share_leave, peer_sync_run,
    peer_sync_status, peer_term_attach, peer_term_detach, peer_uninstall_host, peer_update_host,
    peer_wake, take_peer_removals,
};
use localnetwork::{local_network_blocked, open_local_network_settings};
use peerdiscovery::{peer_discovery_start, peer_discovery_stop};
use peermacupdate::{
    peer_cancel_mac_update, peer_mac_update_impact, peer_schedule_mac_update,
    peer_unschedule_mac_update, peer_update_mac,
};
use peersettings::{peer_settings_get, peer_settings_set};
use peerfileput::peer_put_file;
use peeruploadrun::peer_upload_file;
use phonon::{check_phonon_installed, install_phonon, uninstall_phonon};
use popup_content::{action_app, action_popup};
use popup_view::{
    popup_view_close, popup_view_open, popup_view_place, popup_view_push, popup_view_reply,
};
use portforward::*;
use ports::*;
use portsall::{kill_port_holder, list_ports_overview};
use porttunnel::peer_port_forward;
use pr_branch_update::update_pull_request_branch;
use pr_duplicate::{duplicate_onto_pull_request, start_duplicate_onto_pull_request};
use pr_merge_watch::{
    cancel_pull_request_merge, merge_pull_request_when_ready, pull_request_merge_watch,
};
use pr_worktree::{check_out_pull_request, start_check_out_pull_request};
use project_about::set_project_about;
use project_folder::project_folder_gone;
use project_archive::{
    archive_preview, archive_project, list_archived_projects, unarchive_project,
};
use project_paths::{files_exist, list_folder, locate_path};
use project_size::{free_project_space, project_disk_size, project_size_breakdown};
use projects_crud::*;
use prompt_origin::note_prompt_origin;
use pty::*;
use pull_request::*;
use pr_review_submit::submit_pull_request_review;
use pull_request_about::pull_request_about;
use pull_request_changes::pull_request_changes;
use pull_request_list::project_pull_requests;
use pull_request_merge::{merge_pull_request, pull_request_merge_offer};
use pull_request_review::pull_request_discussion;
use quicktermkeep::keep_quick_terminal;
use runningcommands::running_commands;
use quickterm::{
    hide_quick_terminal, quick_terminal_cwd, quick_terminal_project, quick_terminal_status,
    set_quick_terminal,
};
use recent_folders::recent_folders;
use releasenotes::release_notes;
use remote::check_log::check_failed_log;
use remote::tabs::{remote_take_restore_requests, terminal_tab_op};
use remote::*;
use remote_agents::remote_set_agent_options;
use repo_setup::{add_repo_setup, repo_setup_offer};
use review_threads::{pull_request_threads, reply_to_review_thread, resolve_review_thread};
use rowstats::project_row_stats;
use run_after::{
    background_action_runs, run_after_arm, run_after_list, run_after_take, run_after_update,
};
use send_later::*;
use send_later_edit::*;
use send_later_queue::*;
use services::*;
use servicesbuild::{restart_services, services_build};
use session_memory_files::{
    delete_memory_session, read_memory_sessions, rename_memory_session, write_memory_session,
};
use sharelink::take_share_join_link;
use shells::list_shells;
use ship_options::ship_options;
use signin::approval::{signin_answer, signin_requests};
use signin::missed::{signin_missed, signin_missed_close};
use signin::my_chrome::signin_my_chrome;
use signin::offer::{signin_dismiss, signin_offers, signin_save};
use skill_install::*;
use sound::*;
use speech::commands::{speech_models, speech_sample, speech_speak, speech_stop, speech_voices};
use sshconfig::*;
use sshcheck::check_ssh_project;
use sshfolders::{cancel_ssh_list_folders, ssh_list_folders};
use start_without::start_without;
use tell_when::desktop::{set_tell_when, tell_when_waiting};
use startcheck::{check_start, fix_start_item};
use status::seen::*;
use status::unread::mark_tab_unread;
use status::*;
use bannertest::{banners_kept_off, open_notification_settings, test_banner};
use statusnotify::notify_unattended;
use support_attach::{pick_support_file, save_support_attachment};
use support_finish::{delete_support_copy, support_copy_size, support_pull};
use support_fix::{support_fix, support_github_account, support_github_status};
use support_recording::{
    start_support_recording, stop_support_recording, support_recording_available,
    support_recording_frame,
};
use support_reports::search_support_reports;
use support_sandbox::prepare_support_sandbox;
use support_screenshot::take_support_screenshot;
use applog::{read_app_log, read_log_file};
use tab_close::terminal_unsent_text;
use tab_requests::answer_tab_request;
use tabshare::{
    peer_share_decline_ask, peer_share_qr, peer_share_remove_guest, peer_share_respond,
    peer_share_set_can_type, peer_share_set_guest_can_type, peer_share_start, peer_share_stop,
    peer_share_take_keyboards, peer_shares,
};
use tailnet_cmds::{tailnet_set_enabled, tailnet_sign_in, tailnet_sign_out, tailnet_state};
use talkplan::talk_plan;
use tauri::Manager;
use telegram::*;
use templates::*;
use terminal_move::*;
use ptyended::terminal_ending;
use termfolder::terminal_folder;
use termkeep::{adopt_terminal, show_terminal, terminals_survive_quit, unclaimed_terminals};
use termlook::list_terminal_looks;
use todo_run_files::todo_run_files;
use todos::*;
use transfer::locate::*;
use transfer::preview::*;
use transfer::*;
use tts::*;
use uninstall::*;
use updateidle::{cancel_scheduled_update, schedule_update, scheduled_update};
use updateimpact::update_impact;
use updatenote::take_update_note;
use updates::*;
use upload::*;
use vault_cmds::*;
use video_settings::*;
use video_setup::*;
use video_voice_sample::*;
use voicetotext::*;
use weekly_recap::{push_weekly_recap, weekly_recap};
use worktree_files::{set_worktree_files, worktree_files};
use wsl::{wsl_distros, wsl_home};

/// The argument that turns this binary into the session daemon (sessiond.rs)
/// rather than the app. main.rs checks for it before anything else starts.
pub use crate::sessiond::DAEMON_ARG;

/// When ssh started this binary to ask for a password (sshaskpass.rs), answer
/// and exit. main.rs calls it before anything else.
pub use crate::sshaskpass::answer_if_asked as answer_askpass_if_asked;

/// Raise this process's open-file limit. main.rs calls it before choosing a
/// mode: the session daemon holds service terminals just as the app holds tabs.
pub use crate::fdlimit::raise as raise_open_file_limit;

/// Become the session daemon and never return. See sessiond.rs for why the
/// daemon is this binary re-exec'd rather than a separate one.
pub fn run_session_daemon() -> ! {
    sessiond::run()
}

/// The argument that turns this binary into lpm Link's login helper
/// (linkhelper.rs), which opens lpm for a paired phone while it's closed.
pub use crate::linkhelper::HELPER_ARG as LINK_HELPER_ARG;

/// The argument that turns this binary into the terminal host (termhost.rs),
/// which keeps terminal tabs running while lpm quits, restarts or updates.
pub use crate::termhost::HOST_ARG as TERMINAL_HOST_ARG;

/// Become the terminal host and never return.
pub fn run_terminal_host() -> ! {
    termhost::run()
}

/// Become the login helper and never return.
pub fn run_link_helper() -> ! {
    linkhelper::run()
}

/// The argument that stops every service and retires the daemon. For uninstall,
/// which is the one moment lpm is supposed to end the work it started.
pub const STOP_SESSIONS_ARG: &str = "--stop-sessions";

/// Stop every service and every terminal lpm kept running on this machine, and
/// exit. Prints nothing on success so it composes in a shell script; a real
/// failure goes to stderr with status 1.
pub fn stop_sessions_and_exit() -> ! {
    stop_terminal_host();
    match sessions::shutdown_daemon() {
        Ok(()) => std::process::exit(0),
        Err(error) => {
            eprintln!("lpm: could not stop services: {error}");
            std::process::exit(1)
        }
    }
}

/// The argument the Windows uninstaller runs before deleting the app: the hooks
/// lpm wrote call the CLI beside the app by absolute path, so they have to go
/// with it rather than fail in every agent session afterwards.
#[cfg(windows)]
pub const REMOVE_AGENT_HOOKS_ARG: &str = "--remove-agent-hooks";

/// Run by the Windows uninstaller when an installer upgrades lpm: take out only
/// the agent hook entries that point at the exe about to be deleted. Services,
/// the CLI copy and skills stay; the newer lpm puts the hooks back on its first
/// start.
#[cfg(windows)]
pub fn remove_agent_hooks_and_exit() -> ! {
    hooks::remove_agent_hook_entries();
    let _ = session_memory::remove_for_uninstall();
    std::process::exit(0)
}

/// The argument the Windows uninstaller runs instead when lpm is being removed
/// rather than upgraded.
#[cfg(windows)]
pub const UNINSTALL_ARG: &str = "--uninstall";

/// Stop every service, then take out what Settings > Remove app would: hooks,
/// skills, and the CLI copy with its Path entry.
#[cfg(windows)]
pub fn uninstall_and_exit() -> ! {
    stop_terminal_host();
    let stopped = sessions::shutdown_daemon();
    uninstall::remove_footprint();
    std::process::exit(i32::from(stopped.is_err()))
}

/// End the terminals the terminal host kept and let it exit. None running is
/// nothing to stop.
fn stop_terminal_host() {
    let _ = termclient::query(&termproto::Request::StopAll);
}

// The attribute belongs to `run` — it is the app's entry point. Anything added
// above must stay above this line.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
/// The variables a terminal tab exports to say which tab it is (pty.rs).
const TAB_IDENTITY_VARS: [&str; 5] = [
    "LPM_PANE_ID",
    "LPM_PROJECT_NAME",
    "LPM_SOCKET_PATH",
    "LPM_MEMORY_DIR",
    "LPM_BROWSER",
];

/// This process is no terminal tab, but it can be started from one — a dev
/// build, the binary run by hand — and would then hand that tab's identity to
/// its session daemon, service panes and jobs, whose agents reported on a tab
/// that never ran them. Terminals set their own. Called first thing in `main`,
/// while the process is still single-threaded.
pub fn forget_inherited_tab() {
    for var in TAB_IDENTITY_VARS {
        std::env::remove_var(var);
    }
    if codex_accounts::inherited() {
        std::env::remove_var(codex_accounts::CODEX_HOME_ENV);
    }
}

pub fn run() {
    #[cfg(windows)]
    installchoices::apply();
    let _crash_reports = crashreport::init("app");

    #[cfg(target_os = "linux")]
    webengine::prepare_linux_env();

    // Finder-launched apps have a minimal PATH; restore Homebrew locations so
    // ssh/git/gh lookups work (matches the Go app's tmux.init()).
    sys::ensure_path();
    #[cfg(windows)]
    sys::drop_unusable_std_handles();
    applog::start();
    #[cfg(windows)]
    sys::keep_std_handles_from_children();
    #[cfg(windows)]
    video_setup::keep_own_node_first();

    // Turn off macOS smart substitutions before any webview is created so the
    // composer never rewrites typed text (e.g. double space -> ". ").
    textinput::disable_smart_substitutions();

    // Both peer roles share one ~/.lpm/peer.json behind a single in-memory lock:
    // the host device list (peer.rs) and the client peer list (peerclient.rs).
    let peer_hub = peer::PeerHub::default();
    let peer_client_hub = peerclient::PeerClientHub::new(peer_hub.config_arc());

    #[cfg(all(any(target_os = "linux", windows), feature = "desktop"))]
    windowcheck::require_window_system();

    let context = tauri::generate_context!();
    #[cfg(windows)]
    let context = winopen::leave_to_lpm(context);

    let builder = tauri::Builder::<rt::Rt>::new();
    #[cfg(not(target_os = "macos"))]
    let builder = lifecycle::with_single_instance(builder);

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .register_asynchronous_uri_scheme_protocol(mediaproto::SCHEME, mediaproto::handle)
        .register_asynchronous_uri_scheme_protocol(htmlproto::SCHEME, htmlproto::handle)
        .register_asynchronous_uri_scheme_protocol(popup_page::SCHEME, popup_page::handle)
        .manage(pty::PtyState::default())
        .manage(services::ServiceState::default())
        .manage(log_streaming::LogState::default())
        .manage(gitwatch::WatchState::default())
        .manage(detached::DetachedState::default())
        .manage(control::ControlState::default())
        .manage(notes_cmds::NotesState::default())
        .manage(message_history::MessageHistoryState::default())
        .manage(std::sync::Arc::new(status::StatusStore::new()))
        .manage(std::sync::Arc::new(agent_limits::AgentLimitsStore::new()))
        .manage(std::sync::Arc::new(send_later::SendLaterStore::default()))
        .manage(todos::TodoStore::default())
        .manage(updates::UpdateState::default())
        .manage(tts::TtsState::default())
        .manage(portforward::PortFwdState::default())
        .manage(statusfwd::StatusFwdState::default())
        .manage(sshsync::SyncState::default())
        .manage(browser::BrowserState::default())
        .manage(htmlproto::PreviewRoots::default())
        .manage(popup_view::PopupPages::default())
        .manage(remote::RemoteHub::default())
        .manage(lesson::LessonState::default())
        .manage(peer_hub.clone())
        .manage(peer_client_hub)
        .on_menu_event(menu::handle_event)
        .on_page_load(leftover_pages::clear_on_reload)
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Focused(focused) = event {
                statusroute::used_here();
                quiethours::recheck();
                if *focused {
                    dailyping::used();
                }
            }
            // Closing the main window hides it instead of quitting, so terminals,
            // port forwards, sync watchers and the status socket keep running
            // (matches the Wails app). Detached project windows close normally.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    mainwindow::persist_now(window.app_handle());
                    api.prevent_close();
                    #[cfg(not(target_os = "macos"))]
                    if lifecycle::close_quits() {
                        lifecycle::request_quit(window.app_handle());
                        return;
                    }
                    let _ = window.hide();
                    #[cfg(not(target_os = "macos"))]
                    lifecycle::explain_hidden_once(window.app_handle());
                }
            }
        })
        .setup(|app| {
            #[cfg(windows)]
            winopen::open(app)?;
            firstlaunch::seed_defaults();
            // A narrator picked before explaincast read its settings file.
            video_settings::sync_narrator(&config::load_settings());
            let handle = app.handle().clone();
            lesson::start(handle.clone());
            sharelink::init(&handle);
            #[cfg(target_os = "macos")]
            if let Err(e) = menu::build_and_set(&handle) {
                eprintln!("warning: failed to set app menu: {e}");
            }
            dockmenu::install(&handle);
            // Restore the saved main-window bounds, then persist on move/resize.
            if let Some(win) = handle.get_webview_window("main") {
                webengine::harden(&win);
                mainwindow::restore(&win);
                mainwindow::attach(&win);
            }
            // Reopen any windows that were detached when the app last closed.
            let state = app.state::<detached::DetachedState>();
            detached::restore_impl(&handle, &state);
            quickterm::init(&handle);

            // Status socket server (agents in panes report status here) + the
            // dead-PID sweep. Both run on background threads.
            let store = app
                .state::<std::sync::Arc<status::StatusStore>>()
                .inner()
                .clone();
            status::saved::start(&handle);
            socketsrv::start(config::socket_path(), store.clone(), handle.clone(), false);
            // Second, restricted socket that SSH hosts reach over `ssh -R` — status
            // verbs only, so a remote host can never control the Mac.
            socketsrv::start(
                config::remote_socket_path(),
                store.clone(),
                handle.clone(),
                true,
            );
            agentturn::start_sweep(handle.clone());
            status::seen::start_sweep(handle.clone());
            bannerwithdraw::start(&handle);
            bannerclick::start(&handle);
            quiethours::start(&handle);
            // Keep each SSH host's `ssh -R` status forward alive for as long as it
            // has a live pane — without it a dropped forward silently ends remote
            // agent status (and its sound) for the rest of the session.
            statusfwd::start_watchdog(handle.clone());

            // Watch ~/.lpm so config edits by another lpm instance or an external
            // editor re-emit projects-changed / templates-changed here.
            configwatch::start(handle.clone());
            // Dynamic action labels: runs label commands and watches the git
            // facts and ages labels show, re-emitting projects-changed on a move.
            label_probes::start(handle.clone());
            paneexit::start(handle.clone());

            // Live usage-limit meters: scan Codex's newest rollout and watch
            // ~/.codex/sessions; Claude limits arrive via the statusline
            // forwarder over the status socket once the user opts in.
            gitmoved::init(&handle);
            agent_limits::start(handle.clone());
            agent_limits_share::start(&handle);
            claude_pool::init(&handle);
            claude_limit_stops::init(&handle);

            // Built-in Tailscale node, when it is switched on: the mobile and
            // peer servers below point their ports at it as they start.
            tailnet::start(&handle);

            // Mobile remote-control server (the phone app connects here). Reads
            // its own ~/.lpm/remote.json; a no-op until enabled + paired.
            let hub = app.state::<remote::RemoteHub>().inner().clone();
            remote::start(hub.clone(), handle.clone());
            sleepwatch::start(move || remote::farewell(&hub, "sleep"));
            // Keep awake while agents work, for a set time, or until turned off.
            keepawake_session::start(&handle);
            // Following each push from this computer until its CI finishes.
            ci_watch::start(handle.clone());
            // Pull requests being opened or reviewed, for the automations that react.
            pr_watch::start(handle.clone());
            // Email arriving in the mail accounts those automations listen to.
            mail_watch::start(handle.clone());
            // Issues getting a label or being assigned, for the automations that react.
            issue_watch::start(handle.clone());

            // Peer host + client servers (Mac-to-Mac control). Load the shared
            // ~/.lpm/peer.json once into the lock both roles hold, then start the
            // host listener and open a connection for every enabled peer.
            let peer_hub = app.state::<peer::PeerHub>().inner().clone();
            *peer_hub.config_arc().lock().unwrap() = peer::load_config();
            peer::start(peer_hub, handle.clone());
            // After the phone and peer servers, whose records of each terminal's
            // output it starts with what the host kept.
            termkeep::start(&handle);
            let peer_client_hub = app.state::<peerclient::PeerClientHub>().inner().clone();
            hostautoupdate::start(peer_client_hub.clone());
            peerclient::start(peer_client_hub.clone(), handle.clone());
            worksharing::watch_computers(&handle);
            // Per-peer auto-sync engine: drives the same sync path unattended when
            // a peer has auto-sync on. Managed so the config watcher and the peer
            // client can nudge it; runs on its own scheduler + anti-entropy threads.
            let autosync = autosync::Engine::new(std::sync::Arc::new(peer_client_hub.clone()));
            autosync.start();
            app.manage(autosync);
            // Followed projects: polls each one's Mac for a cheap working-state
            // fingerprint and lands a transfer only when it changed.
            let follow = gitfollow::Engine::new(handle.clone(), peer_client_hub.clone());
            follow.start();
            app.manage(follow);
            // Files a project remembers to keep in step with another computer.
            let kept = ignoredkeep::Engine::new(handle.clone(), peer_client_hub);
            kept.start();
            app.manage(kept);

            // A lesson recording runs on a throwaway data directory and has to
            // leave the rest of the machine alone: nothing below that writes into
            // the user's own Claude/Codex setup, CLI symlink or tmux runs there.
            let chores = !lesson::active();

            // Install agent status hooks (Claude Code / Codex) so they report to
            // the socket, then silently refresh what the user already opted into
            // installing: stale agent skills and active status-line presets get
            // re-written, and a stale CLI symlink gets repointed. Foreign installs
            // stay alone. On a headless host the skills are installed here
            // outright — there is no pane to opt in from; see refresh_at_startup.
            // One background thread, in this order: the hooks and the status line
            // both rewrite ~/.claude/settings.json, and two writers racing left
            // whichever wrote last holding a copy without the other's change.
            std::thread::spawn(move || {
                if chores {
                    hooks::install_agent_hooks();
                    skill_install::refresh_at_startup();
                    cli_install::repair_symlink_quietly();
                    claude_statusline::reapply_claude_limits_if_enabled();
                    claude_statusline::refresh_active_claude_statusline_template();
                }
                session_memory::cleanup_at_startup();
                session_memory_scope::adopt_duplicate_memory_at_startup();
            });

            // Check for updates on startup, then every 24h while the app runs
            // (the window may be hidden). The Sidebar also pulls on mount, so the
            // launch notification never depends on the startup emit's timing.
            // A lesson recording must not surface an update banner mid-video.
            if chores {
                updates::start_auto_check(handle.clone());
                updateidle::start(handle.clone());
                dailyping::start(handle.clone());
                disk::auto::start(handle.clone());
                explaincast_update::start(handle.clone());
            }

            // Scheduled-jobs runner: a wall-clock tick that fires per-project
            // jobs on their schedule. Same sleep-survival model as the updater.
            jobs::start_scheduler(handle.clone());

            // Videos of answers an earlier start left being made.
            answervideo::resume(&handle);

            // Answers to automation questions from Telegram: reads the bot
            // while a question posted there is open.
            telegrampoll::init(&handle);

            // Prompts scheduled to send later: owns the list and the clock that
            // marks each one due or missed; the main window does the sending.
            send_later::start(handle.clone());

            // Reminders that a usage limit has reset: fired from here to this
            // machine's banner and every paired phone.
            limit_reminders::start(handle.clone());

            // Backgrounded startup chores: reap stale clipboard image temp files,
            // drop sync caches for deleted projects, and resume port pollers for
            // remote projects whose session is still alive. All touch the
            // filesystem or the session daemon, so off the main thread.
            let h2 = handle.clone();
            std::thread::spawn(move || {
                // Before anything else on this thread: services left running by
                // the tmux-era build are invisible to this one, and a start
                // would collide with the ports they still hold.
                if chores {
                    tmuxmigrate::run_once();
                }
                clipboard::reap_stale_clipboard_images();
                sshsync::prune_orphan_sync_dirs(&config::project_names().into_iter().collect());
                portforward::resume_port_pollers(&h2);
                agentbrowser::resume(); // be there for the lpm extension in My Chrome mode
                logins::resume();
                logins::health::start(&h2);
            });
            Ok(())
        })
        .invoke_handler(ipc_gate::only_app_webviews(crate::all_command_handlers!()))
        .build(context)
        .expect("error while building tauri application")
        .run(|app, event| match event {
            tauri::RunEvent::Exit => lifecycle::teardown(app, true),
            // Dock-icon click with no visible window restores the hidden main
            // window — otherwise it would stay hidden after the close button.
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen {
                has_visible_windows,
                ..
            } => {
                if !has_visible_windows {
                    if let Some(win) = app.get_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
            }
            _ => {}
        });
}
