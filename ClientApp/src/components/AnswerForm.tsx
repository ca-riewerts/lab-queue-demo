import React, { useState } from 'react';
import DismissQuestionModal from './DismissQuestionModal';

interface AnswerFormProps {
  questionId: string;
  traineeName: string;
  questionSummary: string;
  answer: string;
  onAnswerChange: (answer: string) => void;
  onSaveAnswer: () => void;
  onDelayQuestion: () => void;
  onDismissQuestion: (answer?: string) => void;
  onCancel?: () => void;
  isEditing: boolean;
  isUpdating?: boolean;
}

const AnswerForm: React.FC<AnswerFormProps> = React.memo(
  ({
    questionId,
    traineeName,
    questionSummary,
    answer,
    onAnswerChange,
    onSaveAnswer,
    onDelayQuestion,
    onDismissQuestion,
    onCancel,
    isEditing,
    isUpdating = false,
  }) => {
    const [showDismissModal, setShowDismissModal] = useState(false);

    const handleDismissClick = () => {
      setShowDismissModal(true);
    };

    const handleDismissConfirm = (answerText?: string) => {
      setShowDismissModal(false);
      onDismissQuestion(answerText);
    };

    const handleDismissCancel = () => {
      setShowDismissModal(false);
    };
    return (
      <div
        style={{
          marginTop: '20px',
          padding: '15px',
          backgroundColor: '#f8f9fa',
          borderRadius: '6px',
          border: '2px solid #007bff',
        }}
      >
        <h5 style={{ margin: '0 0 10px 0', color: '#007bff' }}>
          {isUpdating ? 'Update Answer' : 'Provide Answer (Optional)'}
        </h5>
        <textarea
          value={answer}
          onChange={e => onAnswerChange(e.target.value)}
          placeholder={
            isUpdating
              ? 'Update the answer or reason for this question.'
              : 'List any details you want the trainee to have in writing here.'
          }
          style={{
            width: '100%',
            minHeight: '100px',
            padding: '10px',
            border: '1px solid #ced4da',
            borderRadius: '4px',
            resize: 'vertical',
            fontFamily: 'inherit',
            marginBottom: '10px',
            boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={onSaveAnswer}
            title={
              isUpdating
                ? 'Update the answer for this question'
                : 'Mark question as answered - the trainee must work independently for a cooldown period before asking a new question.'
            }
            style={{
              padding: '8px 16px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            {isUpdating ? 'Update Answer' : 'Complete'}
          </button>
          {!isUpdating && (
            <>
              <button
                onClick={onDelayQuestion}
                title="Put this question on hold until the trainee is back in the room - you can answer a different question while you wait."
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#ffc107',
                  color: '#212529',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                Delay
              </button>
              <button
                onClick={handleDismissClick}
                title="Close this question and optionally provide guidance - the trainee can ask a new question immediately."
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                Dismiss
              </button>
            </>
          )}
          {isEditing && onCancel && (
            <button
              onClick={onCancel}
              style={{
                padding: '8px 16px',
                backgroundColor: 'transparent',
                color: '#6c757d',
                border: '1px solid #6c757d',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          )}
        </div>

        <DismissQuestionModal
          isOpen={showDismissModal}
          questionId={questionId}
          traineeName={traineeName}
          questionSummary={questionSummary}
          initialAnswer={answer}
          onConfirm={handleDismissConfirm}
          onCancel={handleDismissCancel}
        />
      </div>
    );
  }
);

AnswerForm.displayName = 'AnswerForm';

export default AnswerForm;
