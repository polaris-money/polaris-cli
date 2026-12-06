import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * The agent skill (SKILL.md) that teaches Claude Code, Codex and other agents
 * to use this CLI. It ships in the package next to `dist/` (and `src/`), so
 * the same relative path works from the built CLI and from tests.
 */
export function skillMarkdown(): string {
  return readFileSync(
    new URL("../skills/polaris/SKILL.md", import.meta.url),
    "utf8",
  );
}

export type SkillAgent = "claude" | "codex";
export const SKILL_AGENTS: SkillAgent[] = ["claude", "codex"];

/** Where each agent looks for personal skills. */
export function skillDir(
  agent: SkillAgent,
  env: NodeJS.ProcessEnv = process.env,
  home = homedir(),
): string {
  switch (agent) {
    case "claude":
      return join(
        env.CLAUDE_CONFIG_DIR || join(home, ".claude"),
        "skills",
        "polaris",
      );
    case "codex":
      // Codex reads personal skills from ~/.agents/skills.
      return join(home, ".agents", "skills", "polaris");
  }
}

/** Writes SKILL.md for each agent, replacing an older copy. Returns the paths. */
export function installSkill(agents: SkillAgent[]): string[] {
  const markdown = skillMarkdown();
  return agents.map((agent) => {
    const dir = skillDir(agent);
    mkdirSync(dir, { recursive: true });
    const path = join(dir, "SKILL.md");
    writeFileSync(path, markdown);
    return path;
  });
}
