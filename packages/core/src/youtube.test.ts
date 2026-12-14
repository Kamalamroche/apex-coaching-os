import { describe, expect, it } from "vitest";
import { exerciseNameFromTitle, parseOembed, youtubeEmbedUrl, youtubeId, youtubeStart } from "./youtube";

describe("youtubeId", () => {
  it("reads every usual link", () => {
    for (const l of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
      "youtube.com/shorts/dQw4w9WgXcQ",
      "https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://www.youtube.com/live/dQw4w9WgXcQ?t=3",
      "dQw4w9WgXcQ",
    ]) expect(youtubeId(l)).toBe("dQw4w9WgXcQ");
  });
  it("refuses other sites and broken links", () => {
    expect(youtubeId("https://vimeo.com/123")).toBeNull();
    expect(youtubeId("https://youtube.com/watch?v=short")).toBeNull();
    expect(youtubeId("not a link at all")).toBeNull();
    expect(youtubeId("")).toBeNull();
  });
});

describe("youtube helpers", () => {
  it("reads a start time", () => {
    expect(youtubeStart("https://youtu.be/dQw4w9WgXcQ?t=90")).toBe(90);
    expect(youtubeStart("https://youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s")).toBe(90);
    expect(youtubeStart("https://youtu.be/dQw4w9WgXcQ")).toBeNull();
  });
  it("embeds with the privacy-enhanced player", () => {
    expect(youtubeEmbedUrl("dQw4w9WgXcQ", 12)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1&modestbranding=1&start=12");
  });
  it("parses oEmbed and tidies titles into names", () => {
    expect(parseOembed({ title: "How to do a Bulgarian Split Squat | Tips", author_name: "Coach" })).toEqual({ title: "How to do a Bulgarian Split Squat | Tips", channel: "Coach" });
    expect(parseOembed({ error: 1 })).toBeNull();
    expect(exerciseNameFromTitle("How to do a Bulgarian split squat | Tips")).toBe("Bulgarian Split Squat");
    expect(exerciseNameFromTitle("Cable Lateral Raise (Proper Form) #shorts")).toBe("Cable Lateral Raise");
  });
});
