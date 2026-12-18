export type ConfigLayer = {
  name: string;
  tab: string;
  path: string;
  holds: string;
  scope: string;
};

export const CONFIG_LAYERS: ConfigLayer[] = [
  {
    name: "Your project file",
    tab: "This project",
    path: "~/.lpm/projects/<name>.yml",
    holds: "Everything: root or ssh, services, actions, terminals, zones, profiles",
    scope: "Personal — stays outside the repo",
  },
  {
    name: "Repo config",
    tab: "Shared",
    path: "<project root>/.lpm.yml",
    holds: "Services, actions, terminals, zones, profiles",
    scope: "Shared — commit it with the code",
  },
  {
    name: "Global config",
    tab: "All projects",
    path: "~/.lpm/global.yml",
    holds: "Actions, terminals, and zones",
    scope: "Every project on this computer",
  },
];
