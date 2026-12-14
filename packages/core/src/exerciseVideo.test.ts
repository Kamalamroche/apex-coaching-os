import { describe, expect, it } from "vitest";
import { formatBytes, formatSeconds, quotaShare, videoBytesUsed, clipPaths, clipProblem, videoTypeOf, VIDEO_QUOTA_BYTES } from "./exerciseVideo";
import { EXERCISES } from "./data/exercises";

const MB = 1024 * 1024;

describe("clipProblem", () => {
  it("accepts a normal phone clip", () => {
    expect(clipProblem({ type: "video/quicktime", bytes: 24 * MB, seconds: 32 })).toBeNull();
    expect(clipProblem({ type: "", bytes: 5 * MB, seconds: 10 }, 0, VIDEO_QUOTA_BYTES, "squat.MOV")).toBeNull();
  });
  it("refuses the wrong file, too big, too long or over the quota", () => {
    expect(clipProblem({ type: "image/png", bytes: 1, seconds: 1 })).toMatch(/Choose a video/);
    expect(clipProblem({ type: "video/mp4", bytes: 150 * MB, seconds: 30 })).toMatch(/150 MB/);
    expect(clipProblem({ type: "video/mp4", bytes: MB, seconds: 200 })).toMatch(/3:20/);
    expect(clipProblem({ type: "video/mp4", bytes: MB, seconds: Number.NaN })).toMatch(/can't be read/);
    expect(clipProblem({ type: "video/mp4", bytes: 10 * MB, seconds: 20 }, VIDEO_QUOTA_BYTES - MB)).toMatch(/5 GB/);
  });
});

describe("video helpers", () => {
  it("formats sizes and times", () => {
    expect(formatBytes(820 * 1024)).toBe("820 KB");
    expect(formatBytes(3.25 * MB)).toBe("3.3 MB");
    expect(formatBytes(1.3 * 1024 ** 3)).toBe("1.3 GB");
    expect(formatSeconds(42)).toBe("42 s");
    expect(formatSeconds(95)).toBe("1:35");
  });
  it("adds up storage and keeps files in the trainer's folder", () => {
    const own = [{ ...EXERCISES[0]!, upload: { path: "a", posterPath: null, seconds: 10, bytes: 2 * MB } }, EXERCISES[1]!];
    expect(videoBytesUsed(own)).toBe(2 * MB);
    expect(quotaShare(VIDEO_QUOTA_BYTES * 2)).toBe(1);
    expect(clipPaths("coach-1", "abc", "video/quicktime")).toEqual({ video: "coach-1/abc.mov", poster: "coach-1/abc.jpg" });
    expect(videoTypeOf({ type: "", name: "x.webm" })).toBe("video/webm");
  });
});
