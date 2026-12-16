import { vsPath } from "@/lib/links";
import {
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  EMDASH_CLASSIC_FACTS,
  NIMBALYST_FACTS,
  ORCA_FACTS,
  PARADEV_FACTS,
  SOLO_FACTS,
} from "@/lib/rival-facts";
import type { ComparisonColumn, ComparisonRow } from "./comparison-table";

type WorkspaceKey =
  | "lpm"
  | "orca"
  | "paradev"
  | "solo"
  | "conductor"
  | "cmux"
  | "nimbalyst"
  | "emdash";

// The table is only as fresh as the tool read longest ago.
export const WORKSPACES_CHECKED = [
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  EMDASH_CLASSIC_FACTS,
  NIMBALYST_FACTS,
  ORCA_FACTS,
  PARADEV_FACTS,
  SOLO_FACTS,
]
  .map((facts) => facts.checked)
  .sort()[0];

// Conductor's and cmux's are listed on their own comparison pages.
export const WORKSPACE_SOURCES = [
  ...ORCA_FACTS.sources,
  ...PARADEV_FACTS.sources,
  ...SOLO_FACTS.sources,
  ...NIMBALYST_FACTS.sources,
  ...EMDASH_CLASSIC_FACTS.sources,
];

export const WORKSPACE_COLUMNS: ComparisonColumn<WorkspaceKey>[] = [
  { key: "lpm", label: "lpm" },
  { key: "orca", label: "Orca" },
  { key: "paradev", label: "Paradev" },
  { key: "solo", label: "Solo" },
  { key: "conductor", label: "Conductor", href: vsPath("conductor") },
  { key: "cmux", label: "cmux", href: vsPath("cmux") },
  { key: "nimbalyst", label: "Nimbalyst" },
  { key: "emdash", label: "Emdash Classic" },
];

// Where a tool's own site says nothing, the cell says that instead of "no".
export const WORKSPACE_ROWS: ComparisonRow<WorkspaceKey>[] = [
  {
    label: "Runs on",
    lpm: "macOS; Windows 11 and x64 Linux in beta",
    orca: ORCA_FACTS.platforms,
    paradev: PARADEV_FACTS.platforms,
    solo: SOLO_FACTS.platforms,
    conductor: CONDUCTOR_FACTS.platforms,
    cmux: CMUX_FACTS.platforms,
    nimbalyst: NIMBALYST_FACTS.platforms,
    emdash: EMDASH_CLASSIC_FACTS.platforms,
  },
  {
    label: "Price for one person",
    lpm: "$0",
    orca: ORCA_FACTS.price,
    paradev: PARADEV_FACTS.price,
    solo: SOLO_FACTS.price,
    conductor: CONDUCTOR_FACTS.price,
    cmux: CMUX_FACTS.price,
    nimbalyst: NIMBALYST_FACTS.price,
    emdash: EMDASH_CLASSIC_FACTS.price,
  },
  {
    label: "Phone app",
    lpm: "free, iPhone, iPad and Android",
    orca: ORCA_FACTS.phoneApp,
    paradev: PARADEV_FACTS.phoneApp,
    solo: "none listed",
    conductor: "iPhone",
    cmux: `iPhone, in beta, with the ${CMUX_FACTS.phonePlan} plan`,
    nimbalyst: NIMBALYST_FACTS.phoneApp,
    emdash: "none listed",
  },
  {
    label: "Starts your dev servers as a group",
    lpm: "finds them when you add the folder",
    orca: ORCA_FACTS.devServers,
    paradev: PARADEV_FACTS.devServers,
    solo: SOLO_FACTS.devServers,
    conductor: CONDUCTOR_FACTS.devServers,
    cmux: CMUX_FACTS.devServers,
    nimbalyst: "not documented",
    emdash: EMDASH_CLASSIC_FACTS.devServers,
  },
  {
    label: "Cloud machines it hosts for you",
    lpm: false,
    orca: false,
    paradev: PARADEV_FACTS.cloud,
    solo: "none; it runs on your computer",
    conductor: CONDUCTOR_FACTS.cloud,
    cmux: CMUX_FACTS.cloud,
    nimbalyst: "none listed",
    emdash: "none; you connect your own",
  },
  {
    label: "Source code",
    lpm: "MIT",
    orca: ORCA_FACTS.license,
    paradev: PARADEV_FACTS.license,
    solo: "none listed",
    conductor: "no public source",
    cmux: "GPL-3.0-or-later",
    nimbalyst: NIMBALYST_FACTS.license,
    emdash: EMDASH_CLASSIC_FACTS.license,
  },
];
