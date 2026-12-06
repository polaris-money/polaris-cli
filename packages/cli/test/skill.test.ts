import { describe, expect, it } from "vitest";
import { skillDir, skillMarkdown } from "../src/skill";

describe("skill", () => {
  it("has the frontmatter agents need", () => {
    const md = skillMarkdown();
    expect(md).toMatch(/^---\nname: polaris\ndescription: .+\n---\n/);
  });

  it("installs where Claude Code and Codex look", () => {
    expect(skillDir("claude", {}, "/home/a")).toBe(
      "/home/a/.claude/skills/polaris",
    );
    expect(skillDir("claude", { CLAUDE_CONFIG_DIR: "/cfg" }, "/home/a")).toBe(
      "/cfg/skills/polaris",
    );
    expect(skillDir("codex", {}, "/home/a")).toBe(
      "/home/a/.agents/skills/polaris",
    );
  });
});
