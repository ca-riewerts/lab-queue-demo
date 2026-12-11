import React, { useState, useEffect, useCallback, useRef } from 'react';
import { User } from '../services/UserService';
import {
  QuestionStatus,
  QueueItem,
  QuestionsEnabledResponse,
  recalculateQueuePositions,
} from '../shared/Queue';
import { getApiUrl } from '../shared/apiUtils';
import QueueStatusSummary from './QueueStatusSummary';
import QueueControls from './QueueControls';
import QueueItemCard from './QueueItemCard';
import { ToastContainer } from './Toast';
import ConfirmationDialog from './ConfirmationDialog';
import { useToast } from '../hooks/useToast';
import { useSignalR } from '../hooks/useSignalR';
import './shared.css';

interface TrainerPageProps {
  currentUser: User;
}

const TrainerPage: React.FC<TrainerPageProps> = ({ currentUser }) => {
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editingAnswer, setEditingAnswer] = useState<string>('');
  const [takingNextQuestion, setTakingNextQuestion] = useState(false);
  const [takingSpecificQuestion, setTakingSpecificQuestion] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [questionToTake, setQuestionToTake] = useState<string | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [questionsEnabled, setQuestionsEnabled] = useState<boolean>(true);
  const [updatingQuestionsEnabled, setUpdatingQuestionsEnabled] = useState(false);
  const { toasts, removeToast, showSuccess, showError } = useToast();
  const {
    subscribeToQuestionsEnabled,
    subscribeToQuestionUpdates,
    joinTrainersGroup,
    isConnected,
  } = useSignalR();

  // Use refs to avoid recreating the fetch function
  const userAnswersRef = useRef(userAnswers);
  const currentUserRef = useRef(currentUser);

  // Update refs when values change
  useEffect(() => {
    userAnswersRef.current = userAnswers;
  }, [userAnswers]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Subscribe to questions enabled changes via SignalR
  useEffect(() => {
    const unsubscribe = subscribeToQuestionsEnabled(enabled => {
      setQuestionsEnabled(enabled);
      showSuccess(
        <span>
          Questions are now <strong>{enabled ? 'enabled' : 'disabled'}</strong>
        </span>
      );
    });

    return unsubscribe;
  }, [subscribeToQuestionsEnabled, showSuccess]);

  // Fetch initial questions enabled status
  useEffect(() => {
    const fetchInitialQuestionsEnabled = async () => {
      try {
        const response = await fetch(getApiUrl('/api/queue/questions-enabled'));
        if (response.ok) {
          const data: QuestionsEnabledResponse = await response.json();
          setQuestionsEnabled(data.enabled);
        }
      } catch (error) {
        console.error('Failed to fetch initial questions enabled status:', error);
      }
    };

    fetchInitialQuestionsEnabled();
  }, []);

  // Join trainers group and subscribe to question updates
  useEffect(() => {
    if (isConnected) {
      joinTrainersGroup();
    }
  }, [isConnected, joinTrainersGroup]);

  // Helper function to properly sort questions like the backend does
  const sortQuestions = (questions: QueueItem[]): QueueItem[] => {
    return questions
      .slice() // Create a copy to avoid mutating the original array
      .sort((a, b) => {
        // Group by priority:
        // 0 = Active questions (Waiting/InProgress)
        // 1 = Completed questions
        // 2 = Dismissed questions
        const getPriority = (item: QueueItem) => {
          if (item.status === QuestionStatus.waiting || item.status === QuestionStatus.inProgress) {
            return 0;
          }
          if (item.status === QuestionStatus.completed) {
            return 1;
          }
          return 2;
        };

        const priorityA = getPriority(a);
        const priorityB = getPriority(b);

        if (priorityA !== priorityB) {
          return priorityA - priorityB;
        }

        // Within the same priority group, sort by time
        if (priorityA === 0) {
          // Active questions: ascending by RequestedAt (oldest first)
          return new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
        } else {
          // Completed/Dismissed: descending by CompletedAt (newest first)
          const aTime = a.completedAt ? new Date(a.completedAt).getTime() : 0;
          const bTime = b.completedAt ? new Date(b.completedAt).getTime() : 0;
          return bTime - aTime;
        }
      });
  };

  useEffect(() => {
    const unsubscribeQuestions = subscribeToQuestionUpdates({
      onQuestionSubmitted: newQuestion => {
        setQueueItems(prev => {
          // Add the new question and sort properly
          const updatedQuestions = [...prev, newQuestion];
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
        showSuccess(
          <span>
            New question submitted by{' '}
            <strong>{newQuestion.traineeName || newQuestion.userId}</strong>
          </span>
        );
      },

      onQuestionTaken: updatedQuestion => {
        setQueueItems(prev => {
          const updatedQuestions = prev.map(q =>
            q.id === updatedQuestion.id ? updatedQuestion : q
          );
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
      },

      onQuestionStarted: updatedQuestion => {
        setQueueItems(prev => {
          const updatedQuestions = prev.map(q =>
            q.id === updatedQuestion.id ? updatedQuestion : q
          );
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
      },

      onQuestionCompleted: response => {
        setQueueItems(prev => {
          const updatedQuestions = prev.map(q =>
            q.id === response.question.id ? response.question : q
          );
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
      },

      onQuestionUpdated: updatedQuestion => {
        setQueueItems(prev => {
          const updatedQuestions = prev.map(q =>
            q.id === updatedQuestion.id ? updatedQuestion : q
          );
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
      },

      onQuestionDismissed: dismissedQuestion => {
        setQueueItems(prev => {
          const updatedQuestions = prev.map(q => {
            if (q.id === dismissedQuestion.id) {
              const updatedQuestion = { ...dismissedQuestion };

              // If the server cleared the trainer info but we had set it locally (meaning current user dismissed it),
              // restore the trainer information for proper "dismissed by YOU" display
              if (!updatedQuestion.trainer && q.trainer === currentUser.id) {
                updatedQuestion.trainer = currentUser.id;
                updatedQuestion.trainerName = currentUser.fullName;
              }

              return updatedQuestion;
            }
            return q;
          });
          const sortedQuestions = sortQuestions(updatedQuestions);
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(sortedQuestions);
        });
      },

      onQuestionDelayed: delayNotification => {
        console.log('TrainerPage - Received question delayed notification:', delayNotification);

        // Force a state update that React will definitely detect
        setQueueItems(currentItems => {
          console.log(
            'TrainerPage - Current queue items:',
            currentItems.map(q => ({ id: q.id, idType: typeof q.id, startedAt: q.startedAt }))
          );
          console.log(
            'TrainerPage - Looking for question ID:',
            delayNotification.questionId,
            'type:',
            typeof delayNotification.questionId
          );

          const questionIndex = currentItems.findIndex(q => {
            const match = q.id == delayNotification.questionId;
            console.log(
              'TrainerPage - Comparing:',
              q.id,
              '(',
              typeof q.id,
              ') == ',
              delayNotification.questionId,
              '(',
              typeof delayNotification.questionId,
              ') = ',
              match
            );
            return match;
          });
          console.log('TrainerPage - Question index found:', questionIndex);

          if (questionIndex === -1) {
            console.log('TrainerPage - Question not found in current items');
            return currentItems; // Return same reference if no change needed
          }

          const questionToUpdate = currentItems[questionIndex];
          console.log('TrainerPage - Question to update:', questionToUpdate);
          console.log(
            'TrainerPage - Clearing startedAt for question:',
            questionToUpdate.id,
            'was:',
            questionToUpdate.startedAt
          );

          // Create completely new array and objects
          const updatedItems = currentItems.map((item, index) => {
            if (index === questionIndex) {
              return {
                ...item,
                startedAt: undefined,
              };
            }
            return item;
          });

          console.log('TrainerPage - Updated question:', updatedItems[questionIndex]);
          console.log(
            'TrainerPage - All updated questions:',
            updatedItems.map(q => ({ id: q.id, startedAt: q.startedAt }))
          );

          const sortedQuestions = sortQuestions(updatedItems);
          return recalculateQueuePositions(sortedQuestions);
        });
      },
    });

    return unsubscribeQuestions;
  }, [subscribeToQuestionUpdates, showSuccess]);

  // Memoized status counts to prevent unnecessary recalculations
  const statusCounts = React.useMemo(
    () => ({
      all: queueItems.length,
      waiting: queueItems.filter(item => item.status === QuestionStatus.waiting).length,
      inProgress: queueItems.filter(item => item.status === QuestionStatus.inProgress).length,
      completed: queueItems.filter(item => item.status === QuestionStatus.completed).length,
      dismissed: queueItems.filter(item => item.status === QuestionStatus.dismissed).length,
    }),
    [queueItems]
  );

  // Memoized filtered items to prevent unnecessary recalculations
  const filteredItems = React.useMemo(() => {
    if (selectedStatus === 'all') {
      return queueItems;
    }
    return queueItems.filter(item => {
      switch (selectedStatus) {
        case 'waiting':
          return item.status === QuestionStatus.waiting;
        case 'inProgress':
          return item.status === QuestionStatus.inProgress;
        case 'completed':
          return item.status === QuestionStatus.completed;
        case 'dismissed':
          return item.status === QuestionStatus.dismissed;
        default:
          return true;
      }
    });
  }, [queueItems, selectedStatus]);

  // Callback handlers to prevent unnecessary re-renders
  const handleStatusFilterChange = useCallback((status: string) => {
    setSelectedStatus(status);
  }, []);

  const handleStartEditing = useCallback((questionId: string, answer: string) => {
    setEditingQuestionId(questionId);
    setEditingAnswer(answer);
  }, []);

  const handleAnswerChange = useCallback(
    (questionId: string, answer: string) => {
      if (editingQuestionId === questionId) {
        setEditingAnswer(answer);
      } else {
        // For in-progress questions, store in userAnswers to preserve during refresh
        setUserAnswers(prev => ({ ...prev, [questionId]: answer }));
        // Also update the question directly for immediate UI feedback
        setQueueItems(prev =>
          prev.map(qItem => (qItem.id === questionId ? { ...qItem, answer: answer } : qItem))
        );
      }
    },
    [editingQuestionId]
  );

  const handleCancelEditing = useCallback(() => {
    if (editingQuestionId) {
      // Clear from userAnswers when canceling
      setUserAnswers(prev => {
        const { [editingQuestionId]: removed, ...rest } = prev;
        return rest;
      });
    }
    setEditingQuestionId(null);
    setEditingAnswer('');
  }, [editingQuestionId]);

  const fetchQueueItems = useCallback(async (isInitialLoad = false) => {
    try {
      // Only show loading on initial load, not on refresh
      if (isInitialLoad) {
        setLoading(true);
      }

      // Fetch queue items (questions enabled status comes via SignalR)
      const queueResponse = await fetch(getApiUrl('/api/queue/today-questions'));

      if (!queueResponse.ok) {
        throw new Error(`Failed to fetch today's questions: ${queueResponse.status}`);
      }

      const data: QueueItem[] = await queueResponse.json();

      // Use functional update to avoid dependency on queueItems
      setQueueItems(prevItems => {
        // Check if data has actually changed to prevent unnecessary re-renders
        const newItemsWithAnswers = data.map(newItem => {
          // Preserve user-typed answers for in-progress questions assigned to current user
          const hasUserAnswer = userAnswersRef.current[newItem.id];
          const isInProgressAssignedToMe =
            newItem.status === QuestionStatus.inProgress &&
            newItem.trainer === currentUserRef.current.id &&
            newItem.startedAt;

          if (hasUserAnswer && isInProgressAssignedToMe) {
            return { ...newItem, answer: userAnswersRef.current[newItem.id] };
          }

          return newItem;
        });

        // Check if data has actually changed to prevent unnecessary re-renders
        if (JSON.stringify(prevItems) === JSON.stringify(newItemsWithAnswers)) {
          return prevItems; // No change, return same reference
        }

        return newItemsWithAnswers;
      });
    } catch (error) {
      console.error('Failed to fetch queue items:', error);
      // Show user-friendly error message only on initial load
      if (isInitialLoad) {
        alert("Failed to load today's questions. Please refresh the page and try again.");
      }
    } finally {
      if (isInitialLoad) {
        setLoading(false);
      }
    }
  }, []); // No dependencies - use refs instead

  useEffect(() => {
    fetchQueueItems(true); // Initial load only - SignalR handles real-time updates
  }, []); // Empty dependency array - only run once

  const updateQueueItemStatus = useCallback(async (itemId: string, newStatus: QuestionStatus) => {
    try {
      // TODO: Replace with actual API call
      // Mock implementation - replace with actual API call
      setQueueItems(prev =>
        prev.map(item => (item.id === itemId ? { ...item, status: newStatus } : item))
      );

      console.log(`Updated item ${itemId} status to ${newStatus}`);
    } catch (error) {
      console.error('Failed to update queue item status:', error);
      alert('Failed to update status. Please try again.');
    }
  }, []);

  const takeNextQuestion = useCallback(async () => {
    try {
      setTakingNextQuestion(true);
      const response = await fetch(getApiUrl('/api/queue/next-question'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        if (response.status === 404) {
          showError('No questions available in the queue.');
          return;
        }
        throw new Error(`Failed to take next question: ${response.status}`);
      }

      const takenQuestion: QueueItem = await response.json();

      // Update the specific question that was actually taken by the server
      setQueueItems(prev => {
        const updatedItems = prev.map(item =>
          item.id === takenQuestion.id ? takenQuestion : item
        );
        // Recalculate positions for all waiting questions
        return recalculateQueuePositions(updatedItems);
      });

      // Do a gentle background refresh to sync other changes (like position updates for remaining questions)
      setTimeout(() => {
        fetchQueueItems(false);
      }, 500);

      console.log(`Took next question: ${takenQuestion.id}`);
    } catch (error) {
      console.error('Failed to take next question:', error);
      showError('Failed to take next question. Please try again.');
    } finally {
      setTakingNextQuestion(false);
    }
  }, [fetchQueueItems]);

  const takeSpecificQuestion = useCallback(async (questionId: string) => {
    // Show confirmation dialog
    setQuestionToTake(questionId);
    setShowConfirmDialog(true);
  }, []);

  const handleConfirmTakeQuestion = useCallback(async () => {
    if (!questionToTake) return;

    try {
      setShowConfirmDialog(false);
      setTakingSpecificQuestion(questionToTake);

      const response = await fetch(getApiUrl(`/api/queue/take-question/${questionToTake}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        if (response.status === 404) {
          showError('Question not found or not available to take.');
          return;
        }
        throw new Error(`Failed to take specific question: ${response.status}`);
      }

      const takenQuestion: QueueItem = await response.json();

      // Update the specific question that was actually taken by the server
      setQueueItems(prev => {
        const updatedItems = prev.map(item =>
          item.id === takenQuestion.id ? takenQuestion : item
        );
        // Recalculate positions for all waiting questions
        return recalculateQueuePositions(updatedItems);
      });

      // Do a gentle background refresh to sync other changes (like position updates for remaining questions)
      setTimeout(() => {
        fetchQueueItems(false);
      }, 500);

      console.log(`Took specific question: ${takenQuestion.id}`);
    } catch (error) {
      console.error('Failed to take specific question:', error);
      showError('Failed to take specific question. Please try again.');
    } finally {
      setTakingSpecificQuestion(null);
      setQuestionToTake(null);
    }
  }, [questionToTake, fetchQueueItems, showError]);

  const handleCancelTakeQuestion = useCallback(() => {
    setShowConfirmDialog(false);
    setQuestionToTake(null);
  }, []);

  const toggleQuestionsEnabled = useCallback(async () => {
    try {
      setUpdatingQuestionsEnabled(true);
      const newEnabledStatus = !questionsEnabled;

      const response = await fetch(getApiUrl('/api/queue/questions-enabled'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEnabledStatus),
      });

      if (!response.ok) {
        throw new Error(`Failed to update questions enabled status: ${response.status}`);
      }

      // Don't update local state or show success message here - SignalR will handle both
    } catch (error) {
      console.error('Failed to update questions enabled status:', error);
      showError('Failed to update questions enabled status. Please try again.');
    } finally {
      setUpdatingQuestionsEnabled(false);
    }
  }, [questionsEnabled, showError, showSuccess]);

  const saveAnswer = useCallback(
    async (questionId: string) => {
      try {
        // Get the answer from the appropriate source
        const answerToSave =
          editingQuestionId === questionId ? editingAnswer : userAnswers[questionId] || '';

        const response = await fetch(getApiUrl(`/api/queue/answer-question/${questionId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(answerToSave),
        });

        if (!response.ok) {
          throw new Error(`Failed to save answer: ${response.status}`);
        }

        const startedAt: string = await response.json();

        // Update the specific question locally first for immediate feedback
        setQueueItems(prev => {
          const updatedItems = prev.map(item =>
            item.id === questionId
              ? {
                  ...item,
                  answer: answerToSave,
                  status: QuestionStatus.completed,
                  completedAt: new Date().toISOString(),
                }
              : item
          );
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(updatedItems);
        });

        // Clear editing state
        setEditingQuestionId(null);
        setEditingAnswer('');

        // Clear from userAnswers if it exists
        setUserAnswers(prev => {
          const { [questionId]: removed, ...rest } = prev;
          return rest;
        });

        // Do a gentle refresh in the background to sync any other changes
        setTimeout(() => {
          fetchQueueItems(false);
        }, 500);

        console.log(`Saved answer for question ${questionId} at ${startedAt}`);
        showSuccess('Answer saved successfully!');
      } catch (error) {
        console.error('Failed to save answer:', error);
        showError('Failed to save answer. Please try again.');
      }
    },
    [editingAnswer, editingQuestionId, userAnswers, fetchQueueItems]
  );

  const updateAnswer = useCallback(
    async (questionId: string) => {
      try {
        // Get the answer from the editing state
        const answerToSave = editingAnswer;

        const response = await fetch(getApiUrl(`/api/queue/update-answer/${questionId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(answerToSave),
        });

        if (!response.ok) {
          if (response.status === 403) {
            showError(
              'You can only update answers for questions you originally answered or dismissed.'
            );
            return;
          }
          if (response.status === 400) {
            showError('Can only update answers for completed or dismissed questions.');
            return;
          }
          throw new Error(`Failed to update answer: ${response.status}`);
        }

        const updatedQuestion: QueueItem = await response.json();

        // Update the specific question locally first for immediate feedback
        setQueueItems(prev => {
          const updatedItems = prev.map(item => (item.id === questionId ? updatedQuestion : item));
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(updatedItems);
        });

        // Clear editing state
        setEditingQuestionId(null);
        setEditingAnswer('');

        // Clear from userAnswers if it exists
        setUserAnswers(prev => {
          const { [questionId]: removed, ...rest } = prev;
          return rest;
        });

        console.log(`Updated answer for question ${questionId}`);
        showSuccess('Answer updated successfully!');
      } catch (error) {
        console.error('Failed to update answer:', error);
        showError('Failed to update answer. Please try again.');
      }
    },
    [editingAnswer, showError, showSuccess]
  );

  const dismissQuestion = useCallback(
    async (questionId: string, answer?: string) => {
      try {
        // Immediate UI feedback
        setQueueItems(prev => {
          const updatedItems = prev.map(item =>
            item.id === questionId
              ? {
                  ...item,
                  status: QuestionStatus.dismissed,
                  completedAt: new Date().toISOString(),
                  trainer: currentUser.id,
                  answer: answer || item.answer, // Use provided answer or keep existing one
                }
              : item
          );
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(updatedItems);
        });

        // Clear editing state if this question was being edited
        if (editingQuestionId === questionId) {
          setEditingQuestionId(null);
          setEditingAnswer('');
        }

        // Clear from userAnswers
        setUserAnswers(prev => {
          const { [questionId]: removed, ...rest } = prev;
          return rest;
        });

        const response = await fetch(getApiUrl(`/api/queue/dismiss/${questionId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: answer ? JSON.stringify(answer) : undefined,
        });

        if (!response.ok) {
          throw new Error(`Failed to dismiss question: ${response.status}`);
        }

        const dismissedQuestion: QueueItem = await response.json();

        // Update with server response
        setQueueItems(prev => {
          const updatedItems = prev.map(item =>
            item.id === questionId ? dismissedQuestion : item
          );
          // Recalculate positions for all waiting questions
          return recalculateQueuePositions(updatedItems);
        });

        console.log(`Dismissed question: ${questionId}`);
        if (answer) {
          console.log(`With answer: ${answer}`);
        }
      } catch (error) {
        console.error('Failed to dismiss question:', error);
        showError('Failed to dismiss question. Please try again.');
        // Refresh to restore correct state on error
        fetchQueueItems(false);
      }
    },
    [editingQuestionId, showError, fetchQueueItems, currentUser.id]
  );

  const delayQuestion = useCallback(
    async (questionId: string) => {
      try {
        const response = await fetch(getApiUrl(`/api/queue/delay/${questionId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
          throw new Error(`Failed to delay question: ${response.status}`);
        }

        const isDelayed: boolean = await response.json();

        if (isDelayed) {
          console.log(`Delayed question: ${questionId}`);
          showSuccess('Question has been delayed because the trainee was not present.');
        } else {
          showError('Failed to delay question. Please try again.');
        }
      } catch (error) {
        console.error('Failed to delay question:', error);
        showError('Failed to delay question. Please try again.');
      }
    },
    [showError, showSuccess]
  );

  const startQuestion = useCallback(
    async (questionId: string) => {
      try {
        // Immediate UI feedback
        const immediateStartTime = new Date().toISOString();
        setQueueItems(prev => {
          const updatedItems = prev.map(item =>
            item.id === questionId ? { ...item, startedAt: immediateStartTime } : item
          );
          // Recalculate positions for all waiting questions (in case of edge cases)
          return recalculateQueuePositions(updatedItems);
        });

        const response = await fetch(getApiUrl(`/api/queue/start/${questionId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
          throw new Error(`Failed to start question: ${response.status}`);
        }

        const startedAt: string = await response.json();

        // Update with the actual server timestamp
        setQueueItems(prev => {
          const updatedItems = prev.map(item =>
            item.id === questionId ? { ...item, startedAt: startedAt } : item
          );
          // Recalculate positions for all waiting questions (in case of edge cases)
          return recalculateQueuePositions(updatedItems);
        });

        console.log(`Started question: ${questionId} at ${startedAt}`);
      } catch (error) {
        console.error('Failed to start question:', error);
        showError('Failed to start question. Please try again.');
        // Refresh to restore correct state on error
        fetchQueueItems(false);
      }
    },
    [showError, fetchQueueItems]
  );

  if (loading) {
    return <div className="loading">Loading queue items...</div>;
  }

  return (
    <div style={{ padding: '20px' }}>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <h2 className="page-title">Trainer Dashboard</h2>

      {/* Questions Enabled Control */}
      <div
        className="card"
        style={{
          marginBottom: '20px',
          backgroundColor: questionsEnabled ? '#d4edda' : '#f8d7da',
          borderColor: questionsEnabled ? '#c3e6cb' : '#f5c6cb',
          padding: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0',
          }}
        >
          <div>
            <p
              style={{
                margin: '0',
                fontSize: '16px',
                color: questionsEnabled ? '#155724' : '#721c24',
                fontWeight: 'bold',
              }}
            >
              {questionsEnabled
                ? '✅ Trainees can submit new questions'
                : '❌ New questions are disabled for trainees'}
            </p>
          </div>
          <button
            onClick={toggleQuestionsEnabled}
            disabled={updatingQuestionsEnabled}
            style={{
              padding: '8px 16px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: updatingQuestionsEnabled ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: 'bold',
              opacity: updatingQuestionsEnabled ? 0.6 : 1,
              minWidth: '160px',
            }}
          >
            {updatingQuestionsEnabled
              ? 'Updating...'
              : questionsEnabled
                ? 'Disable Questions'
                : 'Enable Questions'}
          </button>
        </div>
      </div>

      <QueueStatusSummary
        statusCounts={statusCounts}
        queueItems={queueItems}
        onStatusFilterChange={handleStatusFilterChange}
      />

      <div className="card">
        <QueueControls
          statusCounts={statusCounts}
          selectedStatus={selectedStatus}
          takingNextQuestion={takingNextQuestion}
          onTakeNextQuestion={takeNextQuestion}
          onStatusFilterChange={handleStatusFilterChange}
        />

        {filteredItems.length === 0 ? (
          <p>No items found for the selected filter.</p>
        ) : (
          <div>
            {filteredItems.map(item => (
              <QueueItemCard
                key={item.id}
                item={item}
                currentUser={currentUser}
                editingQuestionId={editingQuestionId}
                editingAnswer={editingAnswer}
                userAnswers={userAnswers}
                onStatusUpdate={updateQueueItemStatus}
                onStartQuestion={startQuestion}
                onSaveAnswer={saveAnswer}
                onUpdateAnswer={updateAnswer}
                onDelayQuestion={delayQuestion}
                onDismissQuestion={dismissQuestion}
                onCancelEditing={handleCancelEditing}
                onAnswerChange={handleAnswerChange}
                onStartEditing={handleStartEditing}
                onTakeSpecificQuestion={takeSpecificQuestion}
                onTakeNextQuestion={takeNextQuestion}
                takingSpecificQuestion={takingSpecificQuestion}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmationDialog
        isOpen={showConfirmDialog}
        title="Take Specific Question"
        message={
          <div>
            <p>
              <strong>Trainees know their place in line. </strong> To be fair to trainees at the
              start of the line, you should avoid taking specific questions unless one of the
              following is true:
            </p>
            <ul style={{ marginLeft: '20px', marginBottom: '16px' }}>
              <li>
                The queue is very deep, you are helping remotely, and the question is simple enough
                that you don't need to be in person.
              </li>
              <li>
                You are able to answer this type of question and the other trainer is not. You
                should still look for such questions starting from the front of the line.
              </li>
            </ul>
            <p>Are you sure you want to take this specific question?</p>
          </div>
        }
        confirmText="Yes, Take Question"
        cancelText="Cancel"
        onConfirm={handleConfirmTakeQuestion}
        onCancel={handleCancelTakeQuestion}
      />
    </div>
  );
};

export default TrainerPage;
