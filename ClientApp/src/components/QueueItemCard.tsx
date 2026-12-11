import React from 'react';
import { QueueItem, QuestionStatus, formatDateTime, getStatusColor } from '../shared/Queue';
import { User } from '../services/UserService';
import TraineePhoto from './TraineePhoto';
import QueueItemStatusBadge from './QueueItemStatusBadge';
import QueueItemActions from './QueueItemActions';
import AnswerForm from './AnswerForm';

interface QueueItemCardProps {
  item: QueueItem;
  currentUser: User;
  editingQuestionId: string | null;
  editingAnswer: string;
  userAnswers: Record<string, string>;
  onStatusUpdate: (itemId: string, newStatus: QuestionStatus) => void;
  onStartQuestion: (itemId: string) => void;
  onSaveAnswer: (questionId: string) => void;
  onUpdateAnswer: (questionId: string) => void;
  onDelayQuestion: (questionId: string) => void;
  onDismissQuestion: (questionId: string, answer?: string) => void;
  onCancelEditing: () => void;
  onAnswerChange: (questionId: string, answer: string) => void;
  onStartEditing: (questionId: string, answer: string) => void;
  onTakeSpecificQuestion?: (questionId: string) => void;
  onTakeNextQuestion?: () => void;
  takingSpecificQuestion?: string | null;
}

const QueueItemCard: React.FC<QueueItemCardProps> = React.memo(
  ({
    item,
    currentUser,
    editingQuestionId,
    editingAnswer,
    userAnswers,
    onStatusUpdate,
    onStartQuestion,
    onSaveAnswer,
    onUpdateAnswer,
    onDelayQuestion,
    onDismissQuestion,
    onCancelEditing,
    onAnswerChange,
    onStartEditing,
    onTakeSpecificQuestion,
    onTakeNextQuestion,
    takingSpecificQuestion,
  }) => {
    const getCardBorderColor = (item: QueueItem, currentUserId: string): string => {
      // For in-progress questions, use green if assigned to current user, blue if assigned to another trainer
      if (item.status === QuestionStatus.inProgress) {
        return item.trainer === currentUserId ? '#28a745' : '#007bff'; // Green for you, blue for others
      }
      // For all other statuses, use the default status color
      return getStatusColor(item.status);
    };

    const getStatusInfo = (item: QueueItem) => {
      if (!QuestionStatus[item.status]) {
        return { name: 'Unknown', details: '' };
      }

      if (item.status === QuestionStatus.dismissed) {
        let details = '';
        if (item.trainer) {
          const trainerDisplayName =
            item.trainer === currentUser.id ? 'YOU' : item.trainerName || item.trainer;
          details = `by ${trainerDisplayName}`;
        }

        if (item.completedAt) {
          const date = new Date(item.completedAt);
          const completedDateTime = `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
          details = details ? `${details} - ${completedDateTime}` : completedDateTime;
        }

        return { name: 'Dismissed', details };
      }

      if (item.status === QuestionStatus.inProgress) {
        let trainerName = item.trainerName || item.trainer || 'a trainer';
        if (item.trainer === currentUser.id) {
          trainerName = 'YOU';
        }

        if (!item.startedAt) {
          return { name: 'In Progress', details: `assigned to ${trainerName}` };
        } else {
          return { name: 'In Progress', details: `being helped by ${trainerName}` };
        }
      }

      const statusName =
        QuestionStatus[item.status].charAt(0).toUpperCase() + QuestionStatus[item.status].slice(1);

      if (item.status === QuestionStatus.completed && item.completedAt) {
        const date = new Date(item.completedAt);
        const completedDateTime = `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        return { name: statusName, details: completedDateTime };
      }

      if (
        item.status === QuestionStatus.waiting &&
        item.positionInLine !== undefined &&
        item.positionInLine !== null
      ) {
        return { name: statusName, details: `position ${item.positionInLine}` };
      }

      return { name: statusName, details: '' };
    };

    const shouldShowAnswerForm =
      editingQuestionId === item.id ||
      (item.status === QuestionStatus.inProgress &&
        item.trainer === currentUser.id &&
        item.startedAt &&
        item.startedAt.trim() !== '');

    const shouldShowExistingAnswer =
      item.answer &&
      editingQuestionId !== item.id &&
      !(
        item.status === QuestionStatus.inProgress &&
        item.trainer === currentUser.id &&
        item.startedAt &&
        item.startedAt.trim() !== ''
      );

    const handleSaveAnswer = () => {
      onSaveAnswer(item.id);
    };

    const handleAnswerChange = (newValue: string) => {
      onAnswerChange(item.id, newValue);
    };

    const getAnswerValue = () => {
      if (editingQuestionId === item.id) {
        return editingAnswer;
      }
      return userAnswers[item.id] || item.answer || '';
    };

    // Check if the current user can edit this answer
    const canEditAnswer =
      (item.status === QuestionStatus.completed || item.status === QuestionStatus.dismissed) &&
      item.trainer === currentUser.id &&
      item.answer &&
      editingQuestionId !== item.id;

    const handleEditAnswer = () => {
      onStartEditing(item.id, item.answer || '');
    };

    const handleUpdateAnswer = () => {
      onUpdateAnswer(item.id);
    };

    return (
      <div
        className="card"
        style={{
          ...(item.status === QuestionStatus.inProgress && item.trainer === currentUser.id
            ? {
                borderTop: '2px solid #007bff',
                borderRight: '2px solid #007bff',
                borderBottom: '2px solid #007bff',
                borderLeft: '8px solid #007bff',
              }
            : {
                borderLeft: `4px solid ${getCardBorderColor(item, currentUser.id)}`,
              }),
          position: 'relative',
        }}
      >
        <div className="card-content">
          <div className="card-main-content">
            <div style={{ marginBottom: '15px' }}>
              <div className="card-header">
                <h4 className="card-title" style={{ margin: '0', whiteSpace: 'nowrap' }}>
                  {item.exercise}
                </h4>

                <div className="card-status-and-actions">
                  <QueueItemStatusBadge status={item.status} statusInfo={getStatusInfo(item)} />

                  <QueueItemActions
                    itemId={item.id}
                    status={item.status}
                    startedAt={item.startedAt}
                    trainer={item.trainer}
                    currentUserId={currentUser.id}
                    positionInLine={item.positionInLine}
                    onUpdateStatus={onStatusUpdate}
                    onStartQuestion={onStartQuestion}
                    onTakeSpecificQuestion={onTakeSpecificQuestion}
                    onTakeNextQuestion={onTakeNextQuestion}
                    takingSpecificQuestion={takingSpecificQuestion}
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="content-text">
                <strong>Requested:</strong> {formatDateTime(item.requestedAt)}
              </p>
              {item.summary && (
                <p className="content-text">
                  <strong>Question:</strong> {item.summary}
                </p>
              )}
              {item.troubleshootingSteps && (
                <p className="content-text">
                  <strong>Troubleshooting Steps:</strong> {item.troubleshootingSteps}
                </p>
              )}

              {/* Answer Form */}
              {shouldShowAnswerForm && (
                <AnswerForm
                  questionId={item.id}
                  traineeName={item.traineeName}
                  questionSummary={item.summary || ''}
                  answer={getAnswerValue()}
                  onAnswerChange={handleAnswerChange}
                  onSaveAnswer={
                    editingQuestionId === item.id ? handleUpdateAnswer : handleSaveAnswer
                  }
                  onDelayQuestion={() => onDelayQuestion(item.id)}
                  onDismissQuestion={answer => onDismissQuestion(item.id, answer)}
                  onCancel={editingQuestionId === item.id ? onCancelEditing : undefined}
                  isEditing={editingQuestionId === item.id}
                  isUpdating={
                    editingQuestionId === item.id &&
                    (item.status === QuestionStatus.completed ||
                      item.status === QuestionStatus.dismissed)
                  }
                />
              )}

              {/* Show existing answer */}
              {shouldShowExistingAnswer && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px',
                    backgroundColor:
                      item.status === QuestionStatus.dismissed ? '#f8f9fa' : '#d4edda',
                    borderRadius: '4px',
                    borderLeft: `4px solid ${item.status === QuestionStatus.dismissed ? '#6c757d' : '#28a745'}`,
                    position: 'relative',
                  }}
                >
                  <p
                    className="content-text"
                    style={{
                      margin: '0',
                      color: item.status === QuestionStatus.dismissed ? '#495057' : '#155724',
                      paddingRight: canEditAnswer ? '80px' : '0',
                    }}
                  >
                    <strong>
                      {item.status === QuestionStatus.dismissed ? 'Reason:' : 'Answer:'}
                    </strong>{' '}
                    {item.answer}
                  </p>
                  {canEditAnswer && (
                    <button
                      onClick={handleEditAnswer}
                      style={{
                        position: 'absolute',
                        top: '8px',
                        right: '8px',
                        padding: '4px 8px',
                        backgroundColor: '#007bff',
                        color: 'white',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 'bold',
                      }}
                      title="Edit this answer"
                    >
                      Edit
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Trainee photo */}
          {item.userId && <TraineePhoto userId={item.userId} traineeName={item.traineeName} />}
        </div>
      </div>
    );
  }
);

QueueItemCard.displayName = 'QueueItemCard';

export default QueueItemCard;
