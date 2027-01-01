import { expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { keepServicesText, runningServices, stopServicesText } from "./quitServices";
import type { ProjectInfo } from "./types";

const at = (name: string, ...services: string[]) => ({ name, services });

it("names up to three services, and counts more", () => {
  expect(stopServicesText([at("shop", "web")])).toBe("Stop web in shop too");
  expect(stopServicesText([at("shop", "web", "api", "db")])).toBe("Stop web, api and db in shop too");
  expect(stopServicesText([at("shop", "web"), at("auth", "api")])).toBe("Stop web in shop and api in auth too");
  expect(stopServicesText([at("shop", "web", "api"), at("auth", "db")])).toBe(
    "Stop web and api in shop, and db in auth too",
  );
  expect(stopServicesText([at("shop", "a", "b", "c", "d")])).toBe("Stop 4 services in shop too");
  expect(stopServicesText([at("shop", "a", "b"), at("auth", "c", "d")])).toBe("Stop 4 services in 2 projects too");
});

it("says what becomes of them", () => {
  expect(keepServicesText([at("shop", "web")], false)).toBe("It keeps running with lpm closed");
  expect(keepServicesText([at("shop", "web", "api")], true)).toBe("Otherwise they keep running with lpm closed");
});

it("leaves out what has ended, and projects that aren't running", () => {
  const project = (name: string, running: boolean, services: object[]) =>
    ({ name, running, services }) as unknown as ProjectInfo;
  const ended = { name: "job", exited: true, exitCode: 0 };
  const again = { name: "api", exited: true, exitCode: 1, restarting: true };
  expect(
    runningServices([
      project("shop", true, [{ name: "web" }, ended, again]),
      project("auth", false, [{ name: "web" }]),
      project("done", true, [ended]),
    ]),
  ).toEqual([at("shop", "web", "api")]);
});
