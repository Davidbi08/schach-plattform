import type { LearningPath, LearningPathIsland, LearningPathLesson } from "@/lib/learning-paths";

export type SavedLearningLevelProgress = {
  level_id: string;
  attempts: number;
  completed_at: string | null;
};

export type LearningLessonStatus = {
  lesson: LearningPathLesson;
  unlocked: boolean;
  completed: boolean;
};

export type LearningIslandStatus = {
  island: LearningPathIsland;
  unlocked: boolean;
  completed: boolean;
  completedLessons: number;
  lessons: LearningLessonStatus[];
};

export type LearningPathStatus = {
  islands: LearningIslandStatus[];
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  currentLesson: LearningPathLesson | null;
  currentIsland: LearningPathIsland;
};

export function getLearningPathStatus(
  path: LearningPath,
  savedProgress: SavedLearningLevelProgress[],
): LearningPathStatus {
  const knownLessonIds = new Set(path.islands.flatMap((island) => island.lessons.map((lesson) => lesson.id)));
  const completedIds = new Set(
    savedProgress
      .filter((record) => record.completed_at && knownLessonIds.has(record.level_id))
      .map((record) => record.level_id),
  );
  const totalLessons = path.islands.reduce((total, island) => total + island.lessons.length, 0);
  const completedLessons = completedIds.size;
  let previousIslandCompleted = true;

  const islands = path.islands.map((island) => {
    const islandUnlocked = previousIslandCompleted;
    let previousLessonCompleted = true;
    let islandCompletedLessons = 0;
    const lessons = island.lessons.map((lesson) => {
      const completed = completedIds.has(lesson.id);
      if (completed) islandCompletedLessons++;
      const unlocked = islandUnlocked && (previousLessonCompleted || completed);
      previousLessonCompleted = previousLessonCompleted && completed;
      return { lesson, unlocked, completed };
    });
    const completed = islandCompletedLessons === island.lessons.length;
    previousIslandCompleted = islandUnlocked && completed;
    return {
      island,
      unlocked: islandUnlocked,
      completed,
      completedLessons: islandCompletedLessons,
      lessons,
    };
  });

  const currentIslandStatus = islands.find((island) => (
    island.lessons.some((item) => item.unlocked && !item.completed)
  )) ?? islands[islands.length - 1];
  const currentLesson = islands
    .flatMap((island) => island.lessons)
    .find((item) => item.unlocked && !item.completed)?.lesson ?? null;

  return {
    islands,
    completedLessons,
    totalLessons,
    progressPercent: totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0,
    currentLesson,
    currentIsland: currentIslandStatus.island,
  };
}
