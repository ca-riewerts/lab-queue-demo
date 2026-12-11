import React from 'react';
import './shared.css';

interface StatusCounts {
  all: number;
  waiting: number;
  inProgress: number;
  completed: number;
  dismissed: number;
}

interface QueueControlsProps {
  statusCounts: StatusCounts;
  selectedStatus: string;
  takingNextQuestion: boolean;
  onTakeNextQuestion: () => void;
  onStatusFilterChange: (status: string) => void;
}

const QueueControls: React.FC<QueueControlsProps> = React.memo(
  ({
    statusCounts,
    selectedStatus,
    takingNextQuestion,
    onTakeNextQuestion,
    onStatusFilterChange,
  }) => {
    return (
      <div className="queue-controls">
        <h3 className="queue-controls-title">Exercise Queue Management</h3>
        <div className="queue-controls-actions">
          {statusCounts.waiting > 0 && (
            <button
              onClick={onTakeNextQuestion}
              disabled={takingNextQuestion}
              style={{
                padding: '10px 20px',
                backgroundColor: '#007bff',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: takingNextQuestion ? 'not-allowed' : 'pointer',
                opacity: takingNextQuestion ? 0.6 : 1,
                fontWeight: 'bold',
              }}
            >
              {takingNextQuestion
                ? 'Taking...'
                : `Take Next Question (${statusCounts.waiting} waiting)`}
            </button>
          )}
          <div>
            <label htmlFor="statusFilter" style={{ marginRight: '10px' }}>
              Filter by status:
            </label>
            <select
              id="statusFilter"
              value={selectedStatus}
              onChange={e => onStatusFilterChange(e.target.value)}
              className="filter-select"
            >
              <option value="all">All ({statusCounts.all})</option>
              <option value="waiting">Waiting ({statusCounts.waiting})</option>
              <option value="inProgress">In Progress ({statusCounts.inProgress})</option>
              <option value="completed">Completed ({statusCounts.completed})</option>
              <option value="dismissed">Dismissed ({statusCounts.dismissed})</option>
            </select>
          </div>
        </div>
      </div>
    );
  }
);

QueueControls.displayName = 'QueueControls';

export default QueueControls;
