import React from 'react';
import { QuestionStatus, getStatusCssClass } from '../shared/Queue';

interface StatusInfo {
  name: string;
  details: string;
}

interface QueueItemStatusBadgeProps {
  status: QuestionStatus;
  statusInfo: StatusInfo;
}

const QueueItemStatusBadge: React.FC<QueueItemStatusBadgeProps> = React.memo(
  ({ status, statusInfo }) => {
    return (
      <span
        className={`status-badge ${getStatusCssClass(status)}`}
        style={{
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 'bold', fontSize: '12px' }}>
          {statusInfo.name.toUpperCase()}
        </span>
        {statusInfo.details && (
          <>
            <span style={{ fontSize: '12px', fontWeight: 'bold' }}>-</span>
            <span
              style={{
                fontSize: '11px',
                opacity: 0.9,
                fontWeight: 'normal',
              }}
            >
              {statusInfo.details.split('YOU').map((part, index) => (
                <React.Fragment key={index}>
                  {part}
                  {index < statusInfo.details.split('YOU').length - 1 && (
                    <strong style={{ fontWeight: 'bold' }}>YOU</strong>
                  )}
                </React.Fragment>
              ))}
            </span>
          </>
        )}
      </span>
    );
  }
);

QueueItemStatusBadge.displayName = 'QueueItemStatusBadge';

export default QueueItemStatusBadge;
