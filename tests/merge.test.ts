import { describe, expect, it } from "vitest";
import { stateForServer, mergeAppState } from "../src/lib/merge";
import { defaultState, emptyDay } from "../src/lib/storage";

describe("account merge", () => {
  it("unions days, keeps the further progress, and leaves the Lichess token on this device", () => {
    const local = defaultState();
    local.settings.lichessToken = "secret";
    local.settings.username = "bigbobiss";
    local.days["2026-12-08"] = { ...emptyDay(), puzzles: ["a"], rushPlays: 1, manual: { games: true } };
    local.rushBest = 4;
    const remote = defaultState();
    remote.settings.username = "other";
    remote.settings.lichessToken = "nope";
    remote.days["2026-12-08"] = { ...emptyDay(), puzzles: ["b"], rushBestToday: 3 };
    remote.days["2026-12-07"] = { ...emptyDay(), lessonId: "fork" };
    remote.rushBest = 9;
    const merged = mergeAppState(local, remote);
    expect(merged.days["2026-12-08"].puzzles.slice().sort()).toEqual(["a", "b"]);
    expect(merged.days["2026-12-08"].rushPlays).toBe(1);
    expect(merged.days["2026-12-08"].rushBestToday).toBe(3);
    expect(merged.days["2026-12-08"].manual.games).toBe(true);
    expect(merged.days["2026-12-07"].lessonId).toBe("fork");
    expect(merged.rushBest).toBe(9);
    expect(merged.settings.username).toBe("bigbobiss");
    expect(merged.settings.lichessToken).toBe("secret");
    expect(stateForServer(merged).settings.lichessToken).toBe("");
  });

  it("does not let an untouched device wipe saved settings", () => {
    const local = defaultState();
    local.settings.pieceSet = "chessnut";
    const remote = defaultState();
    remote.settings.appearance = "light";
    remote.settings.sound = false;
    remote.settings.targets = { ...remote.settings.targets, games: 1 };
    remote.settings.puzzleRating = 900;
    const merged = mergeAppState(local, remote);
    expect(merged.settings.pieceSet).toBe("chessnut");
    expect(merged.settings.appearance).toBe("light");
    expect(merged.settings.sound).toBe(false);
    expect(merged.settings.targets.games).toBe(1);
    expect(merged.settings.puzzleRating).toBe(900);
  });

  it("keeps a saved username when this device has none", () => {
    const local = defaultState();
    const remote = defaultState();
    remote.settings.username = "bigbobiss";
    remote.settings.lichessUsername = "egor";
    const merged = mergeAppState(local, remote);
    expect(merged.settings.username).toBe("bigbobiss");
    expect(merged.settings.lichessUsername).toBe("egor");
  });
});
