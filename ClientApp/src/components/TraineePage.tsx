import React, { useState, useEffect, useRef } from 'react';
import { User } from '../services/UserService';
import {
  QuestionStatus,
  QueueItem,
  formatDateTime,
  getStatusColor,
  MyQueueItemsResponse,
  QuestionsEnabledResponse,
  QueuePositionUpdate,
} from '../shared/Queue';
import { getApiUrl } from '../shared/apiUtils';
import { ToastContainer } from './Toast';
import { useToast } from '../hooks/useToast';
import { useSignalR } from '../hooks/useSignalR';
import RobotCalendarIcon from './RobotCalendarIcon';
import CharacterCounter from './CharacterCounter';
import RubberDuck from './RubberDuck';
import './shared.css';

// Centralized exercise options used throughout the component
const exerciseOptions = [
  'C Exercise',
  'C Debug',
  'Hyperspace Configuration',
  'HSWeb Programming',
  'M Lab (H/I/J/K)',
] as const;

interface TraineePageProps {
  currentUser: User;
}

interface QuickSelectButtonsProps {
  options: readonly string[];
  selectedValue: string;
  onSelect: (value: string) => void;
  includeOther?: boolean;
}

const QuickSelectButtons: React.FC<QuickSelectButtonsProps> = ({
  options,
  selectedValue,
  onSelect,
  includeOther = false,
}) => {
  // Check if "Other" should be selected (when includeOther is true and selectedValue doesn't match any option)
  const isOtherSelected = includeOther && selectedValue !== '' && !options.includes(selectedValue);

  return (
    <div style={{ marginBottom: '12px' }}>
      <p style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#666' }}>Quick select:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {options.map(option => (
          <button
            key={option}
            type="button"
            onClick={() => onSelect(option)}
            style={{
              padding: '6px 12px',
              fontSize: '13px',
              border: '1px solid #ccc',
              borderRadius: '4px',
              backgroundColor: selectedValue === option ? '#007bff' : '#f8f9fa',
              color: selectedValue === option ? 'white' : '#333',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={e => {
              if (selectedValue !== option) {
                e.currentTarget.style.backgroundColor = '#e9ecef';
              }
            }}
            onMouseLeave={e => {
              if (selectedValue !== option) {
                e.currentTarget.style.backgroundColor = '#f8f9fa';
              }
            }}
          >
            {option}
          </button>
        ))}
        {includeOther && (
          <button
            key="Other"
            type="button"
            onClick={() => onSelect('')}
            style={{
              padding: '6px 12px',
              fontSize: '13px',
              border: '1px solid #ccc',
              borderRadius: '4px',
              backgroundColor: isOtherSelected ? '#007bff' : '#f8f9fa',
              color: isOtherSelected ? 'white' : '#333',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={e => {
              if (!isOtherSelected) {
                e.currentTarget.style.backgroundColor = '#e9ecef';
              }
            }}
            onMouseLeave={e => {
              if (!isOtherSelected) {
                e.currentTarget.style.backgroundColor = '#f8f9fa';
              }
            }}
          >
            Other
          </button>
        )}
      </div>
    </div>
  );
};

interface EditableQuestionCardProps {
  item: QueueItem;
  onUpdate: (updatedItem: QueueItem) => void;
  onCancel: () => void;
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
  getStatusText: (item: QueueItem) => string;
}

const EditableQuestionCard: React.FC<EditableQuestionCardProps> = ({
  item,
  onUpdate,
  onCancel,
  showSuccess,
  showError,
  getStatusText,
}) => {
  const [editData, setEditData] = useState({
    exercise: item.exercise,
    summary: item.summary || '',
    troubleshootingSteps: item.troubleshootingSteps || '',
  });
  const [isUpdating, setIsUpdating] = useState(false);

  const handleSave = async () => {
    if (!editData.exercise.trim()) {
      showError('Please enter an exercise name');
      return;
    }
    if (!editData.summary.trim()) {
      showError('Please enter a summary');
      return;
    }
    if (!editData.troubleshootingSteps.trim()) {
      showError('Please enter troubleshooting steps');
      return;
    }

    setIsUpdating(true);
    try {
      const response = await fetch(getApiUrl('/api/queue/update'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editData),
      });
      const updatedQueueItem = (await response.json()) as QueueItem;

      onUpdate(updatedQueueItem);
      showSuccess('Question updated successfully!');
    } catch (error) {
      console.error('Failed to update question:', error);
      showError('Failed to update question. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div
      className="card"
      style={{
        borderLeft: '4px solid #007bff',
        backgroundColor: '#f8f9fa',
        borderTop: '2px solid #007bff',
        borderRight: '2px solid #007bff',
        borderBottom: '2px solid #007bff',
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'relative',
        }}
      >
        <div className="card-content">
          <div className="card-main-content">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: '15px',
              }}
            >
              <div>
                <h4 style={{ margin: '0', fontSize: '18px', color: '#333' }}>
                  Editing Question
                  <span
                    style={{
                      marginLeft: '10px',
                      fontSize: '12px',
                      background: '#ffc107',
                      color: '#000',
                      padding: '2px 8px',
                      borderRadius: '12px',
                    }}
                  >
                    {getStatusText(item).toUpperCase()}
                  </span>
                </h4>
              </div>
            </div>

            {/* Form content */}
            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>
                Exercise *
              </label>
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                }}
              >
                What are you working on?
              </p>
              <QuickSelectButtons
                options={exerciseOptions}
                selectedValue={editData.exercise}
                onSelect={value => setEditData(prev => ({ ...prev, exercise: value }))}
                includeOther
              />
              <input
                type="text"
                value={editData.exercise}
                onChange={e =>
                  setEditData(prev => ({ ...prev, exercise: e.target.value.slice(0, 100) }))
                }
                readOnly={exerciseOptions.includes(editData.exercise as any)}
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  fontSize: '14px',
                  backgroundColor: exerciseOptions.includes(editData.exercise as any)
                    ? '#f5f5f5'
                    : 'white',
                  cursor: exerciseOptions.includes(editData.exercise as any)
                    ? 'not-allowed'
                    : 'text',
                }}
                placeholder="Select from the options above, or enter a custom exercise name"
              />
              {!exerciseOptions.includes(editData.exercise as any) && (
                <CharacterCounter currentLength={editData.exercise.length} maxLength={100} />
              )}
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>
                Summary *
              </label>
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                }}
              >
                Describe the problem you're facing
              </p>
              <textarea
                value={editData.summary}
                onChange={e =>
                  setEditData(prev => ({ ...prev, summary: e.target.value.slice(0, 300) }))
                }
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  fontSize: '14px',
                  minHeight: '80px',
                  resize: 'vertical',
                }}
                placeholder="Describe the problem you're facing..."
              />
              <CharacterCounter currentLength={editData.summary.length} maxLength={300} />
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>
                Troubleshooting Steps *
              </label>
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <RubberDuck size={24} />
                List what you've tried to do to solve the problem so far
              </p>
              <textarea
                value={editData.troubleshootingSteps}
                onChange={e =>
                  setEditData(prev => ({
                    ...prev,
                    troubleshootingSteps: e.target.value.slice(0, 600),
                  }))
                }
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  fontSize: '14px',
                  minHeight: '100px',
                  resize: 'vertical',
                }}
                placeholder="List any troubleshooting steps you've already tried..."
              />
              <CharacterCounter
                currentLength={editData.troubleshootingSteps.length}
                maxLength={600}
              />
            </div>

            {item.answer && (
              <div
                style={{
                  margin: '15px 0',
                  padding: '10px',
                  backgroundColor: item.status === QuestionStatus.dismissed ? '#f8f9fa' : '#e8f5e8',
                  borderRadius: '5px',
                  border: `1px solid ${item.status === QuestionStatus.dismissed ? '#6c757d' : '#28a745'}`,
                  maxWidth: '100%',
                  wordWrap: 'break-word',
                  overflow: 'hidden',
                }}
              >
                <strong
                  style={{
                    color: item.status === QuestionStatus.dismissed ? '#495057' : '#28a745',
                  }}
                >
                  {item.status === QuestionStatus.dismissed ? 'Reason Dismissed:' : 'Answer:'}
                </strong>
                <p
                  className="content-text"
                  style={{
                    margin: '5px 0',
                    color: '#333',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {item.answer}
                </p>
              </div>
            )}

            <div style={{ margin: '15px 0', paddingTop: '10px' }}>
              <p style={{ margin: '5px 0', color: '#666', fontSize: '14px' }}>
                Requested: {new Date(item.requestedAt).toLocaleString()}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
              <button
                onClick={handleSave}
                disabled={isUpdating}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#28a745',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: isUpdating ? 'not-allowed' : 'pointer',
                  opacity: isUpdating ? 0.6 : 1,
                }}
              >
                {isUpdating ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={onCancel}
                disabled={isUpdating}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: isUpdating ? 'not-allowed' : 'pointer',
                  opacity: isUpdating ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Trainer photo */}
          {item.trainer && (
            <div className="photo-container">
              <span className="photo-label">Assigned Trainer</span>
              {item.trainer === 'OLD QUESTION CLEANUP' ? (
                <RobotCalendarIcon
                  size={120}
                  className="photo-image"
                  style={{ backgroundColor: '#f8f9fa' }}
                />
              ) : (
                <img
                  src={`https://guru/Shared/Images/StaffPhoto/id/${item.trainer}`}
                  alt={`Trainer ${item.trainerName || item.trainer} photo`}
                  className="photo-image"
                  onError={e => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const initials = target.nextElementSibling as HTMLElement;
                    if (initials) initials.style.display = 'flex';
                  }}
                />
              )}
              {item.trainer !== 'OLD QUESTION CLEANUP' && (
                <div className="photo-initials trainer">
                  {item.trainerName
                    ? item.trainerName.includes(' ')
                      ? item.trainerName
                          .split(' ')
                          .map(n => n[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)
                      : item.trainerName.slice(0, 2).toUpperCase()
                    : item.trainer.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="photo-name trainer">{item.trainerName || item.trainer}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TraineePage: React.FC<TraineePageProps> = ({ currentUser }) => {
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [newRequest, setNewRequest] = useState({
    exercise: '',
    summary: '',
    troubleshootingSteps: '',
  });
  const [loading, setLoading] = useState(true);
  const [editingActiveQuestion, setEditingActiveQuestion] = useState(false);
  const [canAskNextQuestionAt, setCanAskNextQuestionAt] = useState<string | null>(null);
  const [nextQuestionTimeoutId, setNextQuestionTimeoutId] = useState<NodeJS.Timeout | null>(null);
  const [previousActiveQuestion, setPreviousActiveQuestion] = useState<QueueItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [questionsEnabled, setQuestionsEnabled] = useState<boolean>(true);
  const { toasts, removeToast, showSuccess, showError, showInfo } = useToast();
  const {
    subscribeToQuestionsEnabled,
    subscribeToQuestionUpdates,
    subscribeToPositionUpdates,
    isConnected,
  } = useSignalR();

  // Track recent events to prevent duplicate notifications when user is both trainer and trainee
  const recentEventsRef = useRef<Set<string>>(new Set());

  // Helper function to check and prevent duplicate event processing
  const isDuplicateEvent = (eventType: string, question: QueueItem): boolean => {
    // Create a unique key based on event type, question ID, and current status
    const eventKey = `${eventType}-${question.id}-${question.status}`;

    if (recentEventsRef.current.has(eventKey)) {
      return true;
    }

    // Add to recent events and clean up old entries after 1 second
    recentEventsRef.current.add(eventKey);
    setTimeout(() => {
      recentEventsRef.current.delete(eventKey);
    }, 1000);

    return false;
  };

  // Helper function to scroll to a specific question
  const scrollToQuestion = (questionId: string) => {
    const element = document.getElementById(`question-${questionId}`);
    if (element) {
      element.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      // Add a brief highlight effect
      element.style.backgroundColor = '#e3f2fd';
      element.style.transition = 'background-color 0.3s ease';
      setTimeout(() => {
        element.style.backgroundColor = '';
      }, 2000);
    }
  };

  // Status helper functions
  const getStatusInfo = (item: QueueItem) => {
    if (!QuestionStatus[item.status]) {
      return { name: 'Unknown', details: '' };
    }

    if (item.status === QuestionStatus.dismissed) {
      let details = '';
      if (item.trainer) {
        if (item.trainer === currentUser.id) {
          details = 'by you';
        } else {
          details = `by ${item.trainerName || item.trainer}`;
        }
      }

      // Add completion timestamp if available
      if (item.completedAt) {
        const date = new Date(item.completedAt);
        const completedDateTime = `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        details = details ? `${details} - ${completedDateTime}` : completedDateTime;
      }

      return { name: 'Dismissed', details };
    }

    if (item.status === QuestionStatus.inProgress) {
      const trainerFirstName = item.trainerName
        ? item.trainerName.split(' ')[0]
        : item.trainer || 'your trainer';

      if (!item.startedAt) {
        return {
          name: 'In Progress',
          details: `${trainerFirstName} is reading your question now. Wait until your name is called.`,
        };
      } else {
        return {
          name: 'In Progress',
          details: `${trainerFirstName} is ready to chat about your question.`,
        };
      }
    }

    if (QuestionStatus[item.status] === 'inProgress') {
      return { name: 'In Progress', details: '' };
    }

    const statusName =
      QuestionStatus[item.status].charAt(0).toUpperCase() + QuestionStatus[item.status].slice(1);

    // Add completion timestamp for completed questions
    if (item.status === QuestionStatus.completed && item.completedAt) {
      const date = new Date(item.completedAt);
      const completedDateTime = `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      return { name: statusName, details: completedDateTime };
    }

    // Add position in line for active questions with waiting status
    if (
      item.isActive &&
      item.status === QuestionStatus.waiting &&
      item.positionInLine !== undefined &&
      item.positionInLine !== null
    ) {
      return { name: statusName, details: `position ${item.positionInLine}` };
    }

    return { name: statusName, details: '' };
  };

  const getStatusText = (item: QueueItem) => {
    const statusInfo = getStatusInfo(item);
    return statusInfo.details ? `${statusInfo.name} - ${statusInfo.details}` : statusInfo.name;
  };

  // Check if there's an active question
  const activeQuestion = queueItems.find(item => item.isActive);
  const hasActiveQuestion = !!activeQuestion;

  // Check if there's a waiting question that can be edited
  const waitingQuestion = queueItems.find(item => item.status === QuestionStatus.waiting);
  const hasWaitingQuestion = !!waitingQuestion;

  // Check if user can ask a new question (not restricted by time)
  const canAskNewQuestion = !canAskNextQuestionAt || new Date() >= new Date(canAskNextQuestionAt);

  // Debug logging
  console.log('canAskNextQuestionAt:', canAskNextQuestionAt);
  console.log('Current time:', new Date().toISOString());
  console.log('canAskNewQuestion:', canAskNewQuestion);

  // Check for dismissed active question and show toast
  useEffect(() => {
    if (previousActiveQuestion && !hasActiveQuestion) {
      // Look for the previously active question in the current items
      const dismissedQuestion = queueItems.find(
        item => item.id === previousActiveQuestion.id && item.status === QuestionStatus.dismissed
      );

      if (dismissedQuestion) {
        // Only show toast if someone other than the current user dismissed it
        if (dismissedQuestion.trainer && dismissedQuestion.trainer !== currentUser.id) {
          let dismissedByMessage;

          if (dismissedQuestion.trainerName) {
            dismissedByMessage = `Your question was dismissed by ${dismissedQuestion.trainerName}`;
          } else {
            dismissedByMessage = `Your question was dismissed by ${dismissedQuestion.trainer}`;
          }

          showInfo(dismissedByMessage);
        }
      }
    }

    // Note: Trainer ready notifications are now handled by SignalR onQuestionStarted event
    // to avoid duplicate messages when user is both trainer and trainee

    // Update the previous active question reference
    setPreviousActiveQuestion(activeQuestion || null);
  }, [
    activeQuestion,
    hasActiveQuestion,
    queueItems,
    previousActiveQuestion,
    currentUser.id,
    showInfo,
  ]);

  useEffect(() => {
    fetchQueueItems();
  }, []);

  // Subscribe to questions enabled changes via SignalR
  useEffect(() => {
    const unsubscribe = subscribeToQuestionsEnabled(enabled => {
      setQuestionsEnabled(enabled);
    });

    return unsubscribe;
  }, [subscribeToQuestionsEnabled]);

  // Fetch initial questions enabled status
  useEffect(() => {
    const fetchInitialQuestionsEnabled = async () => {
      try {
        const response = await fetch(getApiUrl('/api/queue/questions-enabled'));
        if (response.ok) {
          const data = (await response.json()) as QuestionsEnabledResponse;
          setQuestionsEnabled(data.enabled);
        }
      } catch (error) {
        console.error('Failed to fetch initial questions enabled status:', error);
        // On error, keep questions enabled to avoid disrupting user experience
      }
    };

    fetchInitialQuestionsEnabled();
  }, []);

  // Subscribe to question status updates
  useEffect(() => {
    const unsubscribeQuestions = subscribeToQuestionUpdates({
      onQuestionSubmitted: () => {
        // Trainees don't need to handle new question submissions from other trainees
        // This handler prevents warnings when trainee is also in trainers group during testing
      },

      onQuestionTaken: updatedQuestion => {
        if (
          updatedQuestion.userId === currentUser.id &&
          !isDuplicateEvent('taken', updatedQuestion)
        ) {
          // Update our question in the queue
          setQueueItems(prev => prev.map(q => (q.id === updatedQuestion.id ? updatedQuestion : q)));
          showSuccess(
            <span>
              Your question has been taken by{' '}
              <strong>
                {updatedQuestion.trainerName || updatedQuestion.trainer || 'a trainer'}
              </strong>
              !
            </span>
          );
        }
      },

      onQuestionStarted: updatedQuestion => {
        if (
          updatedQuestion.userId === currentUser.id &&
          !isDuplicateEvent('started', updatedQuestion)
        ) {
          // Update our question in the queue
          setQueueItems(prev => prev.map(q => (q.id === updatedQuestion.id ? updatedQuestion : q)));
          showSuccess(
            <span>
              Your trainer <strong>{updatedQuestion.trainerName || 'someone'}</strong> has started
              helping you!
            </span>
          );
        }
      },

      onQuestionCompleted: response => {
        if (
          response.question.userId === currentUser.id &&
          !isDuplicateEvent('completed', response.question)
        ) {
          console.log('Received onQuestionCompleted:', response);
          // Update our question in the queue
          setQueueItems(prev =>
            prev.map(q => (q.id === response.question.id ? response.question : q))
          );

          // Set cooldown information
          console.log('Setting canAskNextQuestionAt to:', response.canAskNextQuestionAt);
          setCanAskNextQuestionAt(response.canAskNextQuestionAt || null);

          showSuccess(
            <span>
              Your question has been <strong>completed</strong>!
            </span>
          );
        }
      },

      onQuestionDismissed: dismissedQuestion => {
        if (
          dismissedQuestion.userId === currentUser.id &&
          !isDuplicateEvent('dismissed', dismissedQuestion)
        ) {
          // Update the question in our queue with dismissed status
          setQueueItems(prev =>
            prev.map(q => (q.id === dismissedQuestion.id ? dismissedQuestion : q))
          );

          // Show appropriate message based on who dismissed it
          if (dismissedQuestion.trainer && dismissedQuestion.trainer !== currentUser.id) {
            const dismissedByName = dismissedQuestion.trainerName || dismissedQuestion.trainer;
            showInfo(`Your question was dismissed by ${dismissedByName}.`);
          } else {
            // Show a general message when dismissed by self or no trainer info
            showInfo('Your question has been dismissed.');
          }
        }
      },

      onQuestionUpdated: updatedQuestion => {
        if (
          updatedQuestion.userId === currentUser.id &&
          !isDuplicateEvent('updated', updatedQuestion)
        ) {
          // Update the question in our queue with the updated answer
          setQueueItems(prev => prev.map(q => (q.id === updatedQuestion.id ? updatedQuestion : q)));

          // Show notification that the answer was updated
          const trainerName = updatedQuestion.trainerName || updatedQuestion.trainer || 'A trainer';
          const questionText = updatedQuestion.summary
            ? `"${updatedQuestion.summary}"`
            : `your ${updatedQuestion.exercise} question`;

          showInfo(
            <span>
              <strong>{trainerName}</strong> updated the answer to {questionText}.{' '}
              <button
                onClick={() => scrollToQuestion(updatedQuestion.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#007bff',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontSize: 'inherit',
                  padding: 0,
                }}
              >
                View question
              </button>
            </span>,
            8000 // 8 seconds duration instead of default
          );
        }
      },

      onQuestionDelayed: delayNotification => {
        console.log('TraineePage - Received question delayed notification:', delayNotification);
        console.log('TraineePage - Current user ID:', currentUser.id);

        // Update our question by clearing the startedAt property - do this for any question that matches the ID
        setQueueItems(prev => {
          const newItems = [...prev];
          const questionIndex = newItems.findIndex(q => q.id == delayNotification.questionId);

          console.log('TraineePage - Question index found:', questionIndex);

          if (questionIndex !== -1) {
            const question = newItems[questionIndex];
            console.log('TraineePage - Found question:', question);

            newItems[questionIndex] = {
              ...question,
              startedAt: undefined,
            };
            console.log('TraineePage - Updated question startedAt to undefined');

            // Show toast if this is our question and not a duplicate
            if (question.userId === currentUser.id) {
              const shouldShowToast = !isDuplicateEvent('delayed', question);
              console.log('TraineePage - Should show toast:', shouldShowToast);

              if (shouldShowToast) {
                console.log(
                  'TraineePage - Showing toast for delayed question (our question, not duplicate)'
                );
                showInfo(
                  'Your question was delayed because you were not present when called upon by the trainer.'
                );
              } else {
                console.log('TraineePage - Not showing toast - duplicate event');
              }
            } else {
              console.log('TraineePage - Not showing toast - not our question');
            }
          }

          return newItems;
        });
      },
    });

    return unsubscribeQuestions;
  }, [subscribeToQuestionUpdates, currentUser.id, showSuccess, showInfo]);

  // Subscribe to position updates from other questions being taken/dismissed
  useEffect(() => {
    const unsubscribePositionUpdates = subscribeToPositionUpdates((update: QueuePositionUpdate) => {
      // Only update positions if we have an active waiting question
      setQueueItems(prev => {
        const activeWaitingQuestion = prev.find(
          q => q.status === QuestionStatus.waiting && q.isActive
        );

        if (!activeWaitingQuestion || !activeWaitingQuestion.positionInLine) {
          return prev; // No active waiting question or no position info
        }

        // Check if the updated question was requested before our active question
        const updateTime = new Date(update.requestedAt).getTime();
        const ourQuestionTime = new Date(activeWaitingQuestion.requestedAt).getTime();

        if (updateTime < ourQuestionTime) {
          // A question that was ahead of us was taken/dismissed, so we move up one position
          return prev.map(q =>
            q.id === activeWaitingQuestion.id
              ? { ...q, positionInLine: Math.max(1, (q.positionInLine || 1) - 1) }
              : q
          );
        }

        return prev; // No position change needed
      });
    });

    return unsubscribePositionUpdates;
  }, [subscribeToPositionUpdates]);

  // Set timeout to enable form when canAskNextQuestionAt time is reached
  useEffect(() => {
    // Clear existing timeout if any
    if (nextQuestionTimeoutId) {
      clearTimeout(nextQuestionTimeoutId);
      setNextQuestionTimeoutId(null);
    }

    // Set new timeout if we have a restriction time
    if (canAskNextQuestionAt) {
      const timeUntilCanAsk = new Date(canAskNextQuestionAt).getTime() - new Date().getTime();

      // Only set timeout if the time is in the future
      if (timeUntilCanAsk > 0) {
        const timeoutId = setTimeout(() => {
          // Force a re-render by updating a state that affects canAskNewQuestion
          setCanAskNextQuestionAt(null);
          setNextQuestionTimeoutId(null);
        }, timeUntilCanAsk);

        setNextQuestionTimeoutId(timeoutId);
      }
    }

    // Cleanup function
    return () => {
      if (nextQuestionTimeoutId) {
        clearTimeout(nextQuestionTimeoutId);
      }
    };
  }, [canAskNextQuestionAt]); // Remove nextQuestionTimeoutId from dependencies to prevent infinite loop

  // Load active question data into form when it exists
  useEffect(() => {
    if (hasActiveQuestion && activeQuestion) {
      setNewRequest({
        exercise: activeQuestion.exercise,
        summary: activeQuestion.summary || '',
        troubleshootingSteps: activeQuestion.troubleshootingSteps || '',
      });
    } else {
      setNewRequest({
        exercise: '',
        summary: '',
        troubleshootingSteps: '',
      });
      // Reset editing state if there's no active question
      setEditingActiveQuestion(false);
    }
  }, [hasActiveQuestion, activeQuestion]);

  const fetchQueueItems = async () => {
    try {
      setLoading(true);
      const response = await fetch(getApiUrl('/api/queue/my-requests'));
      const data = (await response.json()) as MyQueueItemsResponse;

      // Extract questions from the response
      setQueueItems(data.questions || []);

      // Handle canAskNextQuestionAt restriction
      setCanAskNextQuestionAt(data.canAskNextQuestionAt || null);
    } catch (error) {
      console.error('Failed to fetch queue items:', error);
    } finally {
      setLoading(false);
    }
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent double submission
    if (isSubmitting) {
      return;
    }

    if (!newRequest.exercise.trim()) {
      showError('Please enter an exercise name');
      return;
    }

    if (!newRequest.summary.trim()) {
      showError('Please enter a summary');
      return;
    }

    if (!newRequest.troubleshootingSteps.trim()) {
      showError('Please enter troubleshooting steps');
      return;
    }

    // Set submitting state immediately to prevent double submission
    setIsSubmitting(true);

    try {
      // Only create new requests - updates are handled inline
      const response = await fetch(getApiUrl('/api/queue/request'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRequest),
      });
      const newQueueItem = (await response.json()) as QueueItem;

      setQueueItems(prev => [newQueueItem, ...prev]);
      setNewRequest({ exercise: '', summary: '', troubleshootingSteps: '' });
      showSuccess('Question submitted successfully!');
    } catch (error) {
      console.error('Failed to submit request:', error);
      showError('Failed to submit question. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateActiveQuestion = (updatedItem: QueueItem) => {
    setQueueItems(prev => prev.map(item => (item.id === updatedItem.id ? updatedItem : item)));
    setEditingActiveQuestion(false);
  };

  const dismissQuestion = async (questionId: string) => {
    try {
      const response = await fetch(getApiUrl(`/api/queue/dismiss/${questionId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        const dismissedQuestion = (await response.json()) as QueueItem;
        setQueueItems(prev =>
          prev.map(item => (item.id === dismissedQuestion.id ? dismissedQuestion : item))
        );
        setEditingActiveQuestion(false);
        // Toast notification will be shown by SignalR handler instead
      } else {
        showError('Failed to dismiss question. Please try again.');
      }
    } catch (error) {
      console.error('Failed to dismiss question:', error);
      showError('Failed to dismiss question. Please try again.');
    }
  };

  if (loading) {
    return <div className="loading">Loading your questions...</div>;
  }

  return (
    <div style={{ padding: '20px' }}>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <h2 className="page-title">Trainee Dashboard</h2>

      {/* Only show the form if there's no active question, user can ask a new question, and questions are enabled */}
      {!hasActiveQuestion && canAskNewQuestion && questionsEnabled && (
        <div className="card">
          <h3>Submit New Exercise Question</h3>
          <form onSubmit={submitRequest}>
            <div className="form-group">
              <label htmlFor="exercise">Exercise *</label>
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                }}
              >
                What are you working on?
              </p>
              <QuickSelectButtons
                options={exerciseOptions}
                selectedValue={newRequest.exercise}
                onSelect={value => setNewRequest(prev => ({ ...prev, exercise: value }))}
                includeOther
              />
              <input
                type="text"
                id="exercise"
                value={newRequest.exercise}
                onChange={e =>
                  setNewRequest(prev => ({ ...prev, exercise: e.target.value.slice(0, 100) }))
                }
                readOnly={exerciseOptions.includes(newRequest.exercise as any)}
                style={{
                  backgroundColor: exerciseOptions.includes(newRequest.exercise as any)
                    ? '#f5f5f5'
                    : 'white',
                  cursor: exerciseOptions.includes(newRequest.exercise as any)
                    ? 'not-allowed'
                    : 'text',
                }}
                placeholder="Select from the options above, or enter a custom exercise name"
                required
              />
              {!exerciseOptions.includes(newRequest.exercise as any) && (
                <CharacterCounter currentLength={newRequest.exercise.length} maxLength={100} />
              )}
            </div>

            <div className="form-group">
              <label htmlFor="summary">Question *</label>
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                }}
              >
                Write the question you would like to ask the trainer.
              </p>
              <textarea
                id="summary"
                value={newRequest.summary}
                onChange={e =>
                  setNewRequest(prev => ({ ...prev, summary: e.target.value.slice(0, 300) }))
                }
                placeholder="How do I ...?"
                rows={3}
                required
              />
              <CharacterCounter currentLength={newRequest.summary.length} maxLength={300} />
            </div>

            <div className="form-group">
              <label htmlFor="troubleshootingSteps">Troubleshooting Steps *</label>
              <RubberDuck size={200} />
              <p
                style={{
                  margin: '0 0 8px 0',
                  fontSize: '14px',
                  color: '#666',
                  fontStyle: 'italic',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                How have you tried to solve the problem so far?
              </p>
              <textarea
                id="troubleshootingSteps"
                value={newRequest.troubleshootingSteps}
                onChange={e =>
                  setNewRequest(prev => ({
                    ...prev,
                    troubleshootingSteps: e.target.value.slice(0, 600),
                  }))
                }
                placeholder="Well, I tried to <A> and expected <B> to happen, but instead it was <C>..."
                rows={4}
                required
              />
              <CharacterCounter
                currentLength={newRequest.troubleshootingSteps.length}
                maxLength={600}
              />
            </div>

            <button
              type="submit"
              className="btn btn-success"
              disabled={isSubmitting}
              style={{
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.6 : 1,
              }}
            >
              {isSubmitting ? 'Submitting...' : 'Submit Question'}
            </button>
          </form>
        </div>
      )}

      {/* Show waiting message if user cannot ask a new question yet (but only if questions are enabled) */}
      {!hasActiveQuestion && !canAskNewQuestion && canAskNextQuestionAt && questionsEnabled && (
        <div className="card" style={{ backgroundColor: '#fff3cd', border: '1px solid #ffeaa7' }}>
          <h3 style={{ color: '#856404' }}>Please Work Independently</h3>
          <p style={{ color: '#856404', fontSize: '16px' }}>
            You should work independently before asking another question. You can ask another
            question at{' '}
            <strong>
              {(() => {
                const date = new Date(canAskNextQuestionAt);
                // Round up to the next minute if there are any seconds
                if (date.getSeconds() > 0) {
                  date.setMinutes(date.getMinutes() + 1, 0, 0);
                }
                return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              })()}
            </strong>
            .
          </p>
        </div>
      )}

      {/* Show message when questions are disabled (takes priority over time restrictions) */}
      {!hasActiveQuestion && !questionsEnabled && (
        <div className="card" style={{ backgroundColor: '#f8d7da', border: '1px solid #f5c6cb' }}>
          <h3 style={{ color: '#721c24' }}>New Questions Disabled</h3>
          <p style={{ color: '#721c24', fontSize: '16px' }}>
            New in-person questions are currently disabled. To get help from a trainer, use
            the&nbsp;
            <a href="https://teams.microsoft.com/l/channel/19%3A961e3e345aab42fd971470842529f92a%40thread.tacv2/!%20Start%20Here?groupId=98946c34-bd25-45e6-8922-9911c15d5224&tenantId=d8d598e0-2fb2-4605-8514-1967b50e2bd6">
              Tech Camp Study Hall Teams Channel
            </a>
            .
          </p>
        </div>
      )}

      <div className="card">
        <h3>My Questions</h3>
        {queueItems.length === 0 ? (
          <p>No questions found. {!hasActiveQuestion && 'Submit your first question above!'}</p>
        ) : (
          <div>
            {queueItems.map(item => {
              const isWaiting = item.status === QuestionStatus.waiting;
              const isActive = item.isActive;

              // Show editable version for waiting question when editing
              if (isWaiting && editingActiveQuestion && item.id === waitingQuestion?.id) {
                return (
                  <EditableQuestionCard
                    key={item.id}
                    item={item}
                    onUpdate={updateActiveQuestion}
                    onCancel={() => setEditingActiveQuestion(false)}
                    showSuccess={showSuccess}
                    showError={showError}
                    getStatusText={getStatusText}
                  />
                );
              }

              return (
                <div
                  key={item.id}
                  id={`question-${item.id}`}
                  className="card"
                  style={{
                    borderLeft: `4px solid ${getStatusColor(item.status)}`,
                    backgroundColor: isActive ? '#f8f9fa' : 'white',
                    border: isActive ? '2px solid #007bff' : '1px solid #dee2e6',
                    position: 'relative',
                  }}
                >
                  <div className="card-content">
                    <div className="card-main-content">
                      <div className="card-header">
                        <h4 className="card-title" style={{ margin: '0', whiteSpace: 'nowrap' }}>
                          {item.exercise}
                        </h4>

                        <div className="card-status-and-actions">
                          <span
                            style={{
                              fontSize: '12px',
                              background: getStatusColor(item.status),
                              color: item.status === QuestionStatus.waiting ? '#000' : 'white',
                              padding: '4px 8px',
                              borderRadius: '12px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <span style={{ fontWeight: 'bold', fontSize: '12px' }}>
                              {getStatusInfo(item).name.toUpperCase()}
                            </span>
                            {getStatusInfo(item).details && (
                              <>
                                <span style={{ fontSize: '12px', fontWeight: 'bold' }}>-</span>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    opacity: 0.9,
                                    fontWeight: 'normal',
                                  }}
                                >
                                  {getStatusInfo(item).details}
                                </span>
                              </>
                            )}
                          </span>

                          {isWaiting && !editingActiveQuestion && (
                            <>
                              <button
                                onClick={() => setEditingActiveQuestion(true)}
                                className="btn-small success"
                                style={{ flexShrink: 0 }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => dismissQuestion(item.id)}
                                className="btn-small danger"
                                style={{ flexShrink: 0 }}
                              >
                                Dismiss
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {item.summary && (
                        <div className="question-content" style={{ margin: '10px 0' }}>
                          <strong style={{ color: '#333' }}>Question:</strong>
                          <p className="question-text">{item.summary}</p>
                        </div>
                      )}

                      {item.troubleshootingSteps && (
                        <div className="question-content" style={{ margin: '10px 0' }}>
                          <strong style={{ color: '#333' }}>Troubleshooting Steps:</strong>
                          <p className="question-text">{item.troubleshootingSteps}</p>
                        </div>
                      )}

                      {item.answer && (
                        <div
                          style={{
                            margin: '10px 0',
                            padding: '10px',
                            backgroundColor:
                              item.status === QuestionStatus.dismissed ? '#f8f9fa' : '#e8f5e8',
                            borderRadius: '5px',
                            border: `1px solid ${item.status === QuestionStatus.dismissed ? '#6c757d' : '#28a745'}`,
                            maxWidth: '100%',
                            wordWrap: 'break-word',
                            overflow: 'hidden',
                          }}
                        >
                          <strong
                            style={{
                              color:
                                item.status === QuestionStatus.dismissed ? '#495057' : '#28a745',
                            }}
                          >
                            {item.status === QuestionStatus.dismissed
                              ? 'Reason Dismissed:'
                              : 'Answer:'}
                          </strong>
                          <p
                            className="content-text"
                            style={{
                              margin: '5px 0',
                              color: '#333',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {item.answer}
                          </p>
                        </div>
                      )}

                      <div style={{ margin: '10px 0', paddingTop: '10px' }}>
                        <p style={{ margin: '5px 0', color: '#666', fontSize: '14px' }}>
                          Requested: {formatDateTime(item.requestedAt)}
                        </p>
                      </div>
                    </div>

                    {/* Trainer photo */}
                    {item.trainer &&
                      !(
                        item.status === QuestionStatus.dismissed && item.trainer === currentUser.id
                      ) && (
                        <div className="photo-container">
                          <span className="photo-label">Assigned Trainer</span>
                          {item.trainer === 'OLD QUESTION CLEANUP' ? (
                            <RobotCalendarIcon
                              size={120}
                              className="photo-image"
                              style={{ backgroundColor: '#f8f9fa' }}
                            />
                          ) : (
                            <img
                              src={`https://guru/Shared/Images/StaffPhoto/id/${item.trainer}`}
                              alt={`Trainer ${item.trainerName || item.trainer} photo`}
                              className="photo-image"
                              onError={e => {
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                                const initials = target.nextElementSibling as HTMLElement;
                                if (initials) initials.style.display = 'flex';
                              }}
                            />
                          )}
                          {item.trainer !== 'OLD QUESTION CLEANUP' && (
                            <div className="photo-initials trainer">
                              {item.trainerName
                                ? item.trainerName.includes(' ')
                                  ? item.trainerName
                                      .split(' ')
                                      .map(n => n[0])
                                      .join('')
                                      .toUpperCase()
                                      .slice(0, 2)
                                  : item.trainerName.slice(0, 2).toUpperCase()
                                : item.trainer.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="photo-name trainer">
                            {item.trainerName || item.trainer}
                          </span>
                        </div>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TraineePage;
