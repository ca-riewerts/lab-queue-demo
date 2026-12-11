import React from 'react';
import { QuestionStatus } from '../shared/Queue';

interface QueueItemActionsProps {
  itemId: string;
  status: QuestionStatus;
  startedAt?: string;
  trainer?: string;
  currentUserId: string;
  positionInLine?: number;
  onUpdateStatus: (itemId: string, newStatus: QuestionStatus) => void;
  onStartQuestion: (itemId: string) => void;
  onTakeSpecificQuestion?: (itemId: string) => void;
  onTakeNextQuestion?: () => void;
  takingSpecificQuestion?: string | null;
}

const QueueItemActions: React.FC<QueueItemActionsProps> = React.memo(
  ({
    itemId,
    status,
    startedAt,
    trainer,
    currentUserId,
    positionInLine,
    onUpdateStatus,
    onStartQuestion,
    onTakeSpecificQuestion,
    onTakeNextQuestion,
    takingSpecificQuestion,
  }) => {
    // Show "Take Question" button for waiting questions
    if (status === QuestionStatus.waiting && onTakeSpecificQuestion) {
      const isLoading = takingSpecificQuestion === itemId;
      const isPosition1 = positionInLine === 1;

      const handleTakeClick = () => {
        if (isPosition1 && onTakeNextQuestion) {
          // For position 1, use take next question (no confirmation needed)
          onTakeNextQuestion();
        } else {
          // For other positions, use take specific question (with confirmation)
          onTakeSpecificQuestion(itemId);
        }
      };

      return (
        <button
          onClick={handleTakeClick}
          className="btn-small primary"
          style={{
            flexShrink: 0,
            cursor: isLoading ? 'not-allowed' : 'pointer',
            opacity: isLoading ? 0.6 : 1,
          }}
          disabled={isLoading}
        >
          {isLoading ? 'Taking...' : 'Take Question'}
        </button>
      );
    }

    // Only show the "Chat with Trainee" button if:
    // 1. The question is in progress
    // 2. It hasn't been started yet (no startedAt timestamp)
    // 3. The current user is the assigned trainer for this question
    if (status === QuestionStatus.inProgress && !startedAt && trainer === currentUserId) {
      return (
        <button
          onClick={() => onStartQuestion(itemId)}
          className="btn-small success"
          style={{ flexShrink: 0 }}
        >
          Chat with Trainee
        </button>
      );
    }

    return null;
  }
);

QueueItemActions.displayName = 'QueueItemActions';

export default QueueItemActions;
