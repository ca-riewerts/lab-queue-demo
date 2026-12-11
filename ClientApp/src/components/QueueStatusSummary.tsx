import React from 'react';
import QueueDepthGraph from './QueueDepthGraph';
import { QueueItem } from '../shared/Queue';

interface StatusCounts {
  all: number;
  waiting: number;
  inProgress: number;
  completed: number;
  dismissed: number;
}

interface QueueStatusSummaryProps {
  statusCounts: StatusCounts;
  queueItems: QueueItem[];
  onStatusFilterChange: (status: string) => void;
}

const QueueStatusSummary: React.FC<QueueStatusSummaryProps> = React.memo(
  ({ statusCounts, queueItems, onStatusFilterChange }) => {
    return (
      <>
        <div className="card">
          <h3
            className="clickable-heading"
            onClick={() => onStatusFilterChange('all')}
            title="Click to show all items"
          >
            Today's Queue ({statusCounts.all} items)
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '15px',
              marginBottom: '20px',
            }}
          >
            <div
              className="clickable-status-box"
              style={{
                textAlign: 'center',
                padding: '15px',
                backgroundColor: '#fff3cd',
                borderRadius: '6px',
              }}
              onClick={() => onStatusFilterChange('waiting')}
              title="Click to filter by waiting items"
            >
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#856404' }}>
                {statusCounts.waiting}
              </div>
              <div style={{ color: '#856404' }}>Waiting</div>
            </div>
            <div
              className="clickable-status-box"
              style={{
                textAlign: 'center',
                padding: '15px',
                backgroundColor: '#cce5ff',
                borderRadius: '6px',
              }}
              onClick={() => onStatusFilterChange('inProgress')}
              title="Click to filter by in progress items"
            >
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#004085' }}>
                {statusCounts.inProgress}
              </div>
              <div style={{ color: '#004085' }}>In Progress</div>
            </div>
            <div
              className="clickable-status-box"
              style={{
                textAlign: 'center',
                padding: '15px',
                backgroundColor: '#d4edda',
                borderRadius: '6px',
              }}
              onClick={() => onStatusFilterChange('completed')}
              title="Click to filter by completed items"
            >
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#155724' }}>
                {statusCounts.completed}
              </div>
              <div style={{ color: '#155724' }}>Completed</div>
            </div>
            <div
              className="clickable-status-box"
              style={{
                textAlign: 'center',
                padding: '15px',
                backgroundColor: '#f1f3f4',
                borderRadius: '6px',
              }}
              onClick={() => onStatusFilterChange('dismissed')}
              title="Click to filter by dismissed items"
            >
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#5f6368' }}>
                {statusCounts.dismissed}
              </div>
              <div style={{ color: '#5f6368' }}>Dismissed</div>
            </div>
          </div>

          {/* Queue Depth Graph */}
          <QueueDepthGraph queueItems={queueItems} />
        </div>
      </>
    );
  }
);

QueueStatusSummary.displayName = 'QueueStatusSummary';

export default QueueStatusSummary;
