export type LessonNodeProgress = {
  completedStepCount: number;
  totalStepCount: number;
  label: string;
};

export type NodeCompletionResult = {
  nodeId: string;
  moduleId: string;
  score: number;
  correctAnswers: number;
  totalQuestions: number;
  xpEarned: number;
  completedAt: number;
};

export type PendingNodeCompletion = NodeCompletionResult & {
  nodeTitle: string;
  moduleTitle: string;
  moduleNumber: number;
  nextNodeId: string | null;
  courseComplete: boolean;
};
