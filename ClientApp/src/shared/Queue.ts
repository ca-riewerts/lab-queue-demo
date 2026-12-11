// Queue Types and Utilities
export enum QuestionStatus {
  waiting = 0,
  inProgress = 1,
  completed = 2,
  dismissed = 3,
}

export interface QueueItem {
  id: string;
  traineeName: string;
  exercise: string;
  summary?: string;
  troubleshootingSteps?: string;
  answer?: string;
  trainer?: string;
  trainerName?: string;
  requestedAt: string;
  startedAt?: string;
  status: QuestionStatus;
  isActive: boolean;
  positionInLine?: number;
  completedAt?: string;
  userId?: string;
}

// New response types for updated APIs
export interface MyQueueItemsResponse {
  questions: QueueItem[];
  canAskNextQuestionAt?: string;
}

export interface GetQuestionResponse {
  question: QueueItem;
  canAskNextQuestionAt?: string;
}

export interface QuestionsEnabledResponse {
  enabled: boolean;
}

export interface QueuePositionUpdate {
  requestedAt: string;
  updateType: 'taken' | 'dismissed';
}

// Utility Functions
export const formatDateTime = (dateString: string): string => {
  return new Date(dateString).toLocaleString([], {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getStatusColor = (status: QuestionStatus): string => {
  switch (status) {
    case QuestionStatus.waiting:
      return '#ffc107';
    case QuestionStatus.inProgress:
      return '#007bff';
    case QuestionStatus.completed:
      return '#28a745';
    case QuestionStatus.dismissed:
      return '#6c757d';
    default:
      return '#6c757d';
  }
};

export const getStatusCssClass = (status: QuestionStatus): string => {
  switch (status) {
    case QuestionStatus.waiting:
      return 'waiting';
    case QuestionStatus.inProgress:
      return 'in-progress';
    case QuestionStatus.completed:
      return 'completed';
    case QuestionStatus.dismissed:
      return 'dismissed';
    default:
      return 'dismissed';
  }
};

/**
 * Recalculates position in line for all waiting questions based on their requestedAt timestamp.
 * Waiting questions are sorted by requestedAt (earliest first) and assigned positions 1, 2, 3, etc.
 * Non-waiting questions have their positionInLine set to undefined.
 */
export const recalculateQueuePositions = (queueItems: QueueItem[]): QueueItem[] => {
  // Get all waiting questions and sort by requestedAt (earliest first)
  const waitingQuestions = queueItems
    .filter(item => item.status === QuestionStatus.waiting)
    .sort((a, b) => new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime());

  // Create a map of question ID to position for waiting questions
  const positionMap = new Map<string, number>();
  waitingQuestions.forEach((item, index) => {
    positionMap.set(item.id, index + 1);
  });

  // Update all queue items with new positions
  return queueItems.map(item => ({
    ...item,
    positionInLine: item.status === QuestionStatus.waiting ? positionMap.get(item.id) : undefined,
  }));
};
