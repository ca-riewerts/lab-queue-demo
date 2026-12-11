import React, { useMemo, useState, useEffect } from 'react';
import { QueueItem, QuestionStatus } from '../shared/Queue';

interface QueueDepthGraphProps {
  queueItems: QueueItem[];
}

interface DataPoint {
  time: Date;
  depth: number;
}

interface TooltipData {
  x: number;
  y: number;
  depth: number;
  time: Date;
}

interface CursorIndicator {
  x: number;
  y: number;
  depth: number;
}

const QueueDepthGraph: React.FC<QueueDepthGraphProps> = ({ queueItems }) => {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [cursorIndicator, setCursorIndicator] = useState<CursorIndicator | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Update current time every 10 seconds to match queue refresh cadence
  useEffect(() => {
    const timeUpdateInterval = setInterval(() => {
      setCurrentTime(new Date());
    }, 10000);

    return () => clearInterval(timeUpdateInterval);
  }, []);

  // Function to get color based on queue depth
  const getColorForDepth = (depth: number): string => {
    if (depth < 5) {
      // Green to yellow transition (0-4)
      const ratio = depth / 5;
      const red = Math.round(255 * ratio);
      const green = 255;
      return `rgb(${red}, ${green}, 0)`;
    } else if (depth <= 10) {
      // Yellow to red transition (5-10)
      const ratio = (depth - 5) / 5;
      const red = 255;
      const green = Math.round(255 * (1 - ratio));
      return `rgb(${red}, ${green}, 0)`;
    } else {
      // Red for anything above 10
      return 'rgb(255, 0, 0)';
    }
  };
  const chartData = useMemo(() => {
    if (queueItems.length === 0) {
      return [];
    }

    // Get all relevant time points (when questions were submitted, started, or completed)
    const timeEvents: Array<{
      time: Date;
      type: 'submit' | 'start' | 'complete';
      item: QueueItem;
    }> = [];

    queueItems.forEach(item => {
      // Add submission time
      timeEvents.push({
        time: new Date(item.requestedAt),
        type: 'submit',
        item,
      });

      // Add start time if available
      if (item.startedAt) {
        timeEvents.push({
          time: new Date(item.startedAt),
          type: 'start',
          item,
        });
      }

      // Add completion time if available
      if (item.completedAt) {
        timeEvents.push({
          time: new Date(item.completedAt),
          type: 'complete',
          item,
        });
      } else if (item.status === QuestionStatus.dismissed) {
        // For dismissed items without completedAt, use current time as approximation
        timeEvents.push({
          time: new Date(),
          type: 'complete',
          item,
        });
      }
    });

    // Sort events by time
    timeEvents.sort((a, b) => a.time.getTime() - b.time.getTime());

    // Calculate queue depth at each time point
    const dataPoints: DataPoint[] = [];
    let currentDepth = 0;

    // Start from the first event time
    if (timeEvents.length > 0) {
      const startTime = timeEvents[0].time;
      dataPoints.push({ time: startTime, depth: 0 });

      timeEvents.forEach(event => {
        if (event.type === 'submit') {
          // New question submitted - queue depth increases
          currentDepth += 1;
        } else if (event.type === 'start') {
          // Trainer starts working on a question - still in queue but being worked on
          // Queue depth doesn't change here since it's still occupying a slot
        } else if (event.type === 'complete') {
          // Question completed or dismissed - queue depth decreases
          currentDepth = Math.max(0, currentDepth - 1);
        }

        dataPoints.push({
          time: event.time,
          depth: currentDepth,
        });
      });

      // Add current time point
      if (
        dataPoints.length > 0 &&
        dataPoints[dataPoints.length - 1].time.getTime() < currentTime.getTime()
      ) {
        dataPoints.push({
          time: currentTime,
          depth: currentDepth,
        });
      }
    }

    return dataPoints;
  }, [queueItems, currentTime]);

  const { minTime, maxTime, maxDepth } = useMemo(() => {
    if (chartData.length === 0) {
      return {
        minTime: new Date(currentTime.getTime() - 60 * 60 * 1000), // 1 hour ago
        maxTime: currentTime,
        maxDepth: 1,
      };
    }

    const times = chartData.map(d => d.time.getTime());
    const depths = chartData.map(d => d.depth);

    return {
      minTime: new Date(Math.min(...times)),
      maxTime: new Date(Math.max(...times)),
      maxDepth: Math.max(1, Math.max(...depths)),
    };
  }, [chartData, currentTime]);

  // SVG dimensions - full width with minimal height and margins
  const height = 50; // Shorter to make room for tooltip above
  const margin = { top: 5, right: 5, bottom: 5, left: 5 }; // Minimal margins
  const chartHeight = height - margin.top - margin.bottom;

  // Scale functions
  const timeRange = maxTime.getTime() - minTime.getTime();
  const getX = (time: Date, containerWidth: number) => {
    if (timeRange === 0) return 0;
    const chartWidth = containerWidth - margin.left - margin.right;
    return ((time.getTime() - minTime.getTime()) / timeRange) * chartWidth;
  };

  const getY = (depth: number) => {
    return chartHeight - (depth / maxDepth) * chartHeight;
  };

  // Generate path for the line chart and filled area with colors
  const generatePaths = (containerWidth: number) => {
    const chartWidth = containerWidth - margin.left - margin.right;

    if (chartData.length === 0) {
      return { linePath: '', fillPath: '', gradientStops: [], currentColor: '#00ff00' };
    }

    const linePoints = chartData.map(point => ({
      x: getX(point.time, containerWidth),
      y: getY(point.depth),
      depth: point.depth,
      color: getColorForDepth(point.depth),
    }));

    // Line path - create step chart (horizontal then vertical)
    let linePath = '';
    if (linePoints.length > 0) {
      linePath = `M ${linePoints[0].x} ${linePoints[0].y}`;

      for (let i = 1; i < linePoints.length; i++) {
        const prevPoint = linePoints[i - 1];
        const currentPoint = linePoints[i];

        // Draw horizontal line to the current x position at previous y
        linePath += ` L ${currentPoint.x} ${prevPoint.y}`;
        // Draw vertical line to the current y position
        linePath += ` L ${currentPoint.x} ${currentPoint.y}`;
      }
    }

    // Fill path - create step area fill
    let fillPath = '';
    if (linePoints.length > 0) {
      fillPath = `M ${linePoints[0].x} ${chartHeight}`; // Start at bottom
      fillPath += ` L ${linePoints[0].x} ${linePoints[0].y}`; // Go up to first point

      for (let i = 1; i < linePoints.length; i++) {
        const prevPoint = linePoints[i - 1];
        const currentPoint = linePoints[i];

        // Draw horizontal line to the current x position at previous y
        fillPath += ` L ${currentPoint.x} ${prevPoint.y}`;
        // Draw vertical line to the current y position
        fillPath += ` L ${currentPoint.x} ${currentPoint.y}`;
      }

      // Close the area back to the bottom
      fillPath += ` L ${linePoints[linePoints.length - 1].x} ${chartHeight} Z`;
    }

    // Create gradient stops based on the line points
    const gradientStops = linePoints.map((point, index) => ({
      offset: `${(point.x / chartWidth) * 100}%`,
      color: point.color,
    }));

    // Current color is the color of the last data point (current queue depth)
    const currentColor =
      linePoints.length > 0 ? linePoints[linePoints.length - 1].color : '#00ff00';

    return { linePath, fillPath, gradientStops, currentColor };
  };

  if (queueItems.length === 0) {
    return (
      <div
        style={{
          backgroundColor: '#000000',
          color: '#ffffff',
          height: '50px', // Just the graph height
          marginTop: '30px', // Space above for tooltips
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '4px',
        }}
      >
        <p style={{ margin: 0, fontSize: '14px', opacity: 0.7 }}>No queue data available</p>
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: '#000000',
        color: '#ffffff',
        position: 'relative',
        borderRadius: '4px',
        height: '50px', // Just the graph height
        marginTop: '30px', // Space above for tooltips
      }}
    >
      {/* Tooltip */}
      {tooltip && (
        <div
          style={{
            position: 'absolute',
            left: `${tooltip.x}px`,
            top: `${Math.max(-25, tooltip.y - 10)}px`, // Position closer to cursor with minimal margin offset
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            color: '#ffffff',
            padding: '4px 12px', // Reduced top/bottom padding from 8px to 4px
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            border: `1px solid ${getColorForDepth(tooltip.depth)}`,
            pointerEvents: 'none',
            zIndex: 1000,
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
          }}
        >
          Queue Depth: {tooltip.depth} at{' '}
          {tooltip.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      )}

      <svg
        width="100%"
        height={height}
        style={{
          display: 'block',
          backgroundColor: '#000000',
        }}
        preserveAspectRatio="none"
        viewBox={`0 0 800 ${height}`}
        onMouseLeave={() => {
          setTooltip(null);
          setCursorIndicator(null);
        }}
      >
        {/* Background */}
        <rect x={0} y={0} width="100%" height={height} fill="#000000" />

        {/* Generate paths for the current viewBox width */}
        {(() => {
          const containerWidth = 800; // viewBox width
          const { linePath, fillPath, gradientStops, currentColor } = generatePaths(containerWidth);

          return (
            <>
              {/* Define gradient for the filled area */}
              <defs>
                <linearGradient id="queueGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  {gradientStops.map((stop, index) => (
                    <stop
                      key={index}
                      offset={stop.offset}
                      stopColor={stop.color}
                      stopOpacity="0.3"
                    />
                  ))}
                </linearGradient>
                <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  {gradientStops.map((stop, index) => (
                    <stop key={index} offset={stop.offset} stopColor={stop.color} />
                  ))}
                </linearGradient>
              </defs>

              <g transform={`translate(${margin.left}, ${margin.top})`}>
                {/* Filled area under the line */}
                {fillPath && (
                  <path
                    d={fillPath}
                    fill={gradientStops.length > 1 ? 'url(#queueGradient)' : currentColor}
                    fillOpacity={gradientStops.length > 1 ? '1' : '0.3'}
                  />
                )}

                {/* Main chart line */}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={gradientStops.length > 1 ? 'url(#lineGradient)' : currentColor}
                    strokeWidth="2"
                  />
                )}

                {/* Cursor indicator circle */}
                {cursorIndicator && tooltip && (
                  <ellipse
                    cx={cursorIndicator.x}
                    cy={cursorIndicator.y}
                    rx="2"
                    ry="3"
                    fill={getColorForDepth(cursorIndicator.depth)}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                )}

                {/* Invisible hover areas covering horizontal segments */}
                {chartData.map((point, index) => {
                  const x = getX(point.time, containerWidth);
                  const y = getY(point.depth);

                  // Create hover area for the horizontal segment from this point to the next
                  if (index < chartData.length - 1) {
                    const nextPoint = chartData[index + 1];
                    const nextX = getX(nextPoint.time, containerWidth);
                    const segmentWidth = nextX - x;

                    return (
                      <rect
                        key={`segment-${index}`}
                        x={x}
                        y={y - 10} // Extend hover area above and below the line
                        width={segmentWidth}
                        height={20}
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={e => {
                          const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                          if (rect) {
                            // Calculate mouse position within the segment
                            const mouseX = e.nativeEvent.offsetX || e.nativeEvent.layerX;
                            const mouseY = e.nativeEvent.offsetY || e.nativeEvent.layerY;
                            const scaleX = rect.width / 800; // viewBox to actual width ratio
                            const actualX = mouseX;

                            // Calculate the time at the mouse position within this segment
                            const segmentProgress =
                              (mouseX / scaleX - x - margin.left) / segmentWidth;
                            const segmentTimeRange =
                              nextPoint.time.getTime() - point.time.getTime();
                            const mouseTime = new Date(
                              point.time.getTime() + segmentProgress * segmentTimeRange
                            );

                            setTooltip({
                              x: actualX,
                              y: mouseY - 25, // Position with some space above mouse cursor
                              depth: point.depth, // Use depth of the current segment
                              time: mouseTime,
                            });

                            // Set cursor indicator on the line
                            setCursorIndicator({
                              x: mouseX / scaleX - margin.left, // SVG coordinate
                              y: getY(point.depth), // Y position on the line
                              depth: point.depth,
                            });
                          }
                        }}
                        onMouseMove={e => {
                          const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                          if (rect) {
                            // Update tooltip position and time as mouse moves along segment
                            const mouseX = e.nativeEvent.offsetX || e.nativeEvent.layerX;
                            const mouseY = e.nativeEvent.offsetY || e.nativeEvent.layerY;
                            const scaleX = rect.width / 800; // viewBox to actual width ratio
                            const actualX = mouseX;

                            // Calculate the time at the mouse position within this segment
                            const segmentProgress =
                              (mouseX / scaleX - x - margin.left) / segmentWidth;
                            const segmentTimeRange =
                              nextPoint.time.getTime() - point.time.getTime();
                            const mouseTime = new Date(
                              point.time.getTime() + segmentProgress * segmentTimeRange
                            );

                            setTooltip({
                              x: actualX,
                              y: mouseY - 25, // Position with some space above mouse cursor
                              depth: point.depth,
                              time: mouseTime,
                            });

                            // Update cursor indicator position
                            setCursorIndicator({
                              x: mouseX / scaleX - margin.left, // SVG coordinate
                              y: getY(point.depth), // Y position on the line
                              depth: point.depth,
                            });
                          }
                        }}
                        onMouseLeave={() => setTooltip(null)}
                      />
                    );
                  }

                  // Also create a small hover area at the data point itself for the last point
                  if (index === chartData.length - 1) {
                    return (
                      <circle
                        key={`point-${index}`}
                        cx={x}
                        cy={y}
                        r="10" // Hover area around the final point
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={e => {
                          const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                          if (rect) {
                            const mouseY = e.nativeEvent.offsetY || e.nativeEvent.layerY;
                            const svgX = x + margin.left;
                            const scaleX = rect.width / 800;
                            const actualX = svgX * scaleX;

                            setTooltip({
                              x: actualX,
                              y: mouseY - 25, // Position with some space above mouse cursor
                              depth: point.depth,
                              time: point.time,
                            });

                            // Set cursor indicator for final point
                            setCursorIndicator({
                              x: x, // SVG coordinate
                              y: getY(point.depth), // Y position on the line
                              depth: point.depth,
                            });
                          }
                        }}
                        onMouseLeave={() => setTooltip(null)}
                      />
                    );
                  }

                  return null;
                })}
              </g>
            </>
          );
        })()}
      </svg>
    </div>
  );
};

export default QueueDepthGraph;
