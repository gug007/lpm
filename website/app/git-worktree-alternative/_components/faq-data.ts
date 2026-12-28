export const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "What is the difference between git worktree and git clone?",
    answer:
      "A worktree is another working directory attached to the same repository. It shares the object store, branches, stash, config and hooks, and by default Git won't check out one branch in two worktrees. A clone is a separate repository with its own refs and config, so it can sit on any branch. Cloning from a local path hardlinks the object files when it can, so the history takes little extra disk. Neither brings ignored files such as .env or node_modules.",
  },
  {
    question: "What is the difference between a git worktree and a branch?",
    answer:
      "A branch is a name that points at a commit and moves forward as you commit; a worktree is a folder where a branch, or any commit, is checked out. A repository starts with one working folder, so you switch branches in place. Each git worktree add gives you another folder, usually on its own branch, so two branches can be open side by side. Every worktree sees the same branches, and by default Git checks out each branch in only one worktree at a time.",
  },
  {
    question: "Should I use git worktrees or separate clones?",
    answer:
      "Use worktrees when you want one shared history and little extra disk: a commit or fetch in one is visible in all of them, and git worktree remove cleans one up. Use separate clones when you need the same branch twice, fully separate config and hooks, or a repository that keeps working if the original folder moves or goes away. Neither brings .env files, node_modules or uncommitted edits; a copy of the whole project folder does.",
  },
  {
    question: "What are the limitations of git worktree?",
    answer:
      "A new worktree checks out tracked files from a commit, so .env files, node_modules and uncommitted edits stay behind. By default Git refuses a branch that another worktree already has checked out. All worktrees share one repository's config, hooks and stash, and by default they link to it by absolute path, so moving the main folder breaks them until you run git worktree repair. Ports and local database servers stay shared, as they do with clones and copies.",
  },
  {
    question: "Can I copy a Git repository folder instead of using a worktree?",
    answer:
      "Yes. A copy of the whole folder, .git included, is an independent repository with the same history, branch and remotes, plus every uncommitted and ignored file. Copy the main checkout, not a linked worktree: a worktree's .git is only a pointer file, so its copy would share the original worktree's HEAD and index. On APFS, cp -c -R makes a fast copy-on-write clone. Then delete the copy's inherited .git/worktrees and drop build caches such as .next. lpm Duplicate does both for you.",
  },
  {
    question: "How can two agents work on the same branch at once?",
    answer:
      "Give each agent its own repository. By default, Git won't check out a branch that another worktree already has, but a clone or a full copy has its own refs, so every copy can sit on the same branch. Let each agent attempt the task, keep the result you want, and push only that one. Copies made with lpm Duplicate stay on the original's branch and, by default, carry your uncommitted edits, so every agent starts from your work in progress, not from the last commit.",
  },
  {
    question: "What can I use instead of claude --worktree?",
    answer:
      "Claude Code runs in any folder, such as a clone or a copy. By default, claude --worktree branches from your repository's default branch and checks out tracked files only. A .worktreeinclude file copies selected ignored files such as .env, and a WorktreeCreate hook replaces git worktree with your own script. lpm Duplicate makes up to 50 copies of the project as it is on disk and can start Claude Code or Codex with a prompt, or any other command, in each.",
  },
  {
    question:
      "Does lpm Duplicate copy uncommitted changes, .env files and node_modules?",
    answer:
      "Yes, by default. A copy starts as the project on disk, so uncommitted edits, untracked files, ignored files such as .env, and installed node_modules all come along. Folders named like build output or caches, such as .next, dist, build, out and target, are left behind at any depth, unless Git tracks files in them or a dist, build, out or target folder holds new files Git doesn't ignore. Committed work only resets tracked changes and removes untracked files, but keeps ignored ones. Reinstall dependencies leaves node_modules behind and runs a fresh install in Node projects. Pull latest changes, on by default, tries to fast-forward the copy's branch, and lpm says why when it can't.",
  },
  {
    question: "How much disk space does a project copy use?",
    answer:
      "On APFS (macOS), lpm makes a copy-on-write clone, so the copy shares its unchanged file blocks with the original instead of storing them twice. Space grows as files in the copy change, as builds write new caches, and when Reinstall dependencies writes a fresh node_modules. Build caches such as .next are skipped rather than cloned. On Linux, btrfs and XFS can share blocks the same way. Everywhere else, including ext4 and NTFS, the copy is a full copy.",
  },
  {
    question: "How do I get changes from a copy back into my main project?",
    answer:
      "A copy is its own repository with the same remotes, so commit on a branch there and push it, then merge or open a pull request as usual. You can also fetch straight from its folder, for example git fetch ../shop-k3Fq9Z my-branch, and merge the result. In lpm, the copy's Review changes tab shows its diff, and its Git menu can commit, push, create a pull request, or merge its commits into the original without a push. Deleting a copy is permanent, so push first.",
  },
  {
    question: "Is lpm Duplicate based on git worktree?",
    answer:
      "No. Duplicate copies the project folder, as a copy-on-write clone on APFS. When the folder is the repository root, the copy gets its own .git with the same history, branch and remotes, not a link back to the original, and lpm removes the worktree entries it inherited from the original. New worktree, the menu item next to Duplicate, is the one that runs git worktree add.",
  },
  {
    question: "Can lpm create real Git worktrees too?",
    answer:
      "Yes. Right-click a project and choose New worktree. lpm runs git worktree add on a fresh lpm/<name> branch from the commit you're on, with the same count, label and task options as Duplicate and an optional dependency install. Unlike plain Git, it copies in your .env files, .local overrides and keys, and you can pick other ignored files; uncommitted work stays behind. Removing an lpm worktree deletes its folder and its branch, even if the branch isn't merged, so push or merge first.",
  },
  {
    question: "Can every project be duplicated?",
    answer:
      "Local projects can, and so can projects on a connected Linux server or another connected computer. Folders that aren't Git repositories work too; the Git options are skipped. SSH projects can't be duplicated, and a project that is itself a linked Git worktree has to use New worktree instead. New worktree needs the project folder to be the root of a Git repository with at least one commit.",
  },
];
