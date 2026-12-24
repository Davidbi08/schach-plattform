import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Chess } from "chess.js";
import {
  getLearningPath,
  LEARNING_SKILL_LEVELS,
  learningPaths,
  resolveLearningTask,
  toLearningSkillLevel,
} from "../lib/learning-paths.ts";
import { getLearningPathStatus } from "../lib/learning-path-progress.ts";

const migration = await readFile(new URL("../supabase/migrations/20261224000000_individual_learning_paths.sql", import.meta.url), "utf8");
const levelIds = new Set();
const puzzleIds = new Set();
const islandTitlesByLevel = new Map();
const exerciseData = JSON.parse(await readFile(new URL("../lib/learning-path-exercises.json", import.meta.url), "utf8"));
let totalLessons = 0;

assert.equal(LEARNING_SKILL_LEVELS.length, 5, "All five skill levels must have a learning path.");
assert.equal(exerciseData.length, 29, "The new learning path should use only its compact curated exercise set.");
assert.deepEqual(
  ["beginner", "casual", "intermediate", "advanced", "expert"].map(toLearningSkillLevel),
  ["beginner", "advanced_beginner", "intermediate", "advanced", "expert"],
  "Existing rating placement values must map to the intended learning stages.",
);

for (const skillLevel of LEARNING_SKILL_LEVELS) {
  const path = getLearningPath(skillLevel);
  assert.equal(path.islands.length, 3, `${skillLevel} must have exactly three main islands.`);
  islandTitlesByLevel.set(skillLevel, path.islands.map((island) => island.title).join("|"));

  for (const [islandIndex, island] of path.islands.entries()) {
    assert.equal(island.lessons.length, 3, `${skillLevel}/${island.id} must have three levels.`);
    for (const lesson of island.lessons) {
      assert.ok(!levelIds.has(lesson.id), `Duplicate level ID: ${lesson.id}`);
      levelIds.add(lesson.id);
      totalLessons++;
      assert.ok(lesson.introduction && lesson.example && lesson.taskPrompt && lesson.explanation, `Incomplete lesson: ${lesson.id}`);
      assert.ok(migration.includes(`'${lesson.id}'`), `Database progression is missing ${lesson.id}.`);
      if (lesson.task.kind === "puzzle") puzzleIds.add(lesson.task.puzzleId);

      const task = resolveLearningTask(lesson);
      const game = new Chess(task.fen);
      assert.ok(game.moves().length > 0, `No legal moves in ${lesson.id}.`);
      assert.ok(task.moves.length > 0, `Missing solution in ${lesson.id}.`);
      for (const uci of task.moves) {
        const match = uci.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
        assert.ok(match, `Invalid UCI move ${uci} in ${lesson.id}.`);
        assert.doesNotThrow(() => game.move({
          from: match[1],
          to: match[2],
          ...(match[3] ? { promotion: match[3] } : {}),
        }), `Illegal solution move ${uci} in ${lesson.id}.`);
      }

      if (islandIndex === 0) assert.equal(lesson.task.kind, "custom", `${lesson.id} should teach opening or strategic ideas directly.`);
      if (islandIndex === 1) assert.equal(task.source, "tactics", `${lesson.id} should be a curated tactics exercise.`);
      if (islandIndex === 2 && lesson.task.kind === "puzzle") {
        assert.equal(task.source, "endgame", `${lesson.id} should be a curated endgame exercise.`);
      }
    }
  }

  const firstLessonId = path.islands[0].lessons[0].id;
  const initialStatus = getLearningPathStatus(path, []);
  assert.equal(initialStatus.currentLesson?.id, firstLessonId);
  assert.deepEqual(initialStatus.islands[0].lessons.map((lesson) => lesson.unlocked), [true, false, false]);
  const afterFirst = getLearningPathStatus(path, [{ level_id: firstLessonId, attempts: 1, completed_at: "2026-12-24T00:00:00Z" }]);
  assert.deepEqual(afterFirst.islands[0].lessons.map((lesson) => lesson.unlocked), [true, true, false]);
  const firstIslandComplete = path.islands[0].lessons.map((lesson) => ({
    level_id: lesson.id,
    attempts: 1,
    completed_at: "2026-12-24T00:00:00Z",
  }));
  const afterIsland = getLearningPathStatus(path, firstIslandComplete);
  assert.equal(afterIsland.islands[1].unlocked, true, `${skillLevel} should unlock its second island after completing the first.`);
  assert.equal(afterIsland.progressPercent, 33);
}

assert.equal(totalLessons, 45, "Five paths with three islands and three levels each should contain 45 lessons.");
assert.equal(new Set(islandTitlesByLevel.values()).size, LEARNING_SKILL_LEVELS.length, "Each skill level should have its own island content.");
assert.deepEqual([...puzzleIds].sort(), exerciseData.map((exercise) => exercise.id).sort(), "Every curated exercise should be used, with no dangling references.");
assert.deepEqual(Object.keys(learningPaths), [...LEARNING_SKILL_LEVELS]);
console.log(`Validated ${LEARNING_SKILL_LEVELS.length} distinct paths, ${totalLessons} lessons, progression locks, and every legal solution line.`);
