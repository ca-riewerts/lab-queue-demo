import React, { useState, useEffect } from 'react';

interface DismissQuestionModalProps {
  isOpen: boolean;
  questionId: string;
  traineeName: string;
  questionSummary: string;
  initialAnswer?: string;
  onConfirm: (answer?: string) => void;
  onCancel: () => void;
}

const DismissQuestionModal: React.FC<DismissQuestionModalProps> = ({
  isOpen,
  questionId,
  traineeName,
  questionSummary,
  initialAnswer,
  onConfirm,
  onCancel,
}) => {
  const [answer, setAnswer] = useState('');

  // Initialize the modal state when it opens
  useEffect(() => {
    if (isOpen) {
      setAnswer(initialAnswer?.trim() || '');
    }
  }, [isOpen, initialAnswer]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm(answer.trim() || undefined);
    setAnswer('');
  };

  const handleCancel = () => {
    onCancel();
    setAnswer('');
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '8px',
          padding: '24px',
          minWidth: '400px',
          maxWidth: '600px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        }}
      >
        <h3 style={{ margin: '0 0 16px 0', color: '#333' }}>Dismiss Question for {traineeName}</h3>

        <div
          style={{
            margin: '0 0 16px 0',
            padding: '12px',
            backgroundColor: '#f8f9fa',
            borderRadius: '4px',
            border: '1px solid #dee2e6',
          }}
        >
          <strong style={{ color: '#495057', fontSize: '14px' }}>Question:</strong>
          <p
            style={{ margin: '4px 0 0 0', color: '#495057', fontSize: '14px', fontStyle: 'italic' }}
          >
            "{questionSummary}"
          </p>
        </div>

        <p style={{ margin: '0 0 16px 0', color: '#666' }}>
          Are you sure you want to dismiss this question? This action will:
          <ul>
            <li>Notify the trainee that the question was dismissed.</li>
            <li>Allow the trainee to ask a new question immediately.</li>
            <li>Force the trainee to start at the end of the queue.</li>
          </ul>
        </p>

        <div style={{ marginBottom: '16px' }}>
          <label
            style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: '#495057' }}
          >
            Reason for dismissal (optional):
          </label>
          <textarea
            value={answer}
            onChange={e => setAnswer(e.target.value)}
            placeholder="Enter the reason for dismissing this question or guidance for the trainee..."
            style={{
              width: '100%',
              minHeight: '100px',
              padding: '12px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              resize: 'vertical',
              fontFamily: 'inherit',
              fontSize: '14px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button
            onClick={handleCancel}
            style={{
              padding: '10px 20px',
              backgroundColor: 'transparent',
              color: '#6c757d',
              border: '1px solid #6c757d',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '14px',
            }}
          >
            Dismiss Question
          </button>
        </div>
      </div>
    </div>
  );
};

export default DismissQuestionModal;
