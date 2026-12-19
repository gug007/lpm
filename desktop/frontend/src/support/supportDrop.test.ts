import { describe, expect, it } from "vitest";
import { droppedKind } from "./supportDrop";

describe("droppedKind", () => {
  it("sorts a dropped file into what it is", () => {
    expect(droppedKind("/Users/sam/Desktop/Screen Shot 2026-12-18.PNG")).toBe("picture");
    expect(droppedKind("/tmp/crash.log")).toBe("log");
    expect(droppedKind("/Users/sam/Projects/shop/.lpm.yml")).toBe("config");
    expect(droppedKind("/Users/sam/.lpm/projects/shop.yaml")).toBe("config");
    expect(droppedKind("C:\\Users\\sam\\.lpm\\projects\\shop.yml")).toBe("config");
    expect(droppedKind("/Users/sam/Projects/shop/docker-compose.yml")).toBe("file");
    expect(droppedKind("/Users/sam/notes.txt")).toBe("file");
  });
});
