import { useState, useEffect, useCallback, useRef } from 'react';
import * as signalR from '@microsoft/signalr';
import { getApiUrl } from '../shared/apiUtils';
import { QueueItem, QueuePositionUpdate } from '../shared/Queue';

// Module-level singleton to prevent duplicate connections
let globalConnection: signalR.HubConnection | null = null;
let connectionPromise: Promise<signalR.HubConnection> | null = null;

export const useSignalR = () => {
  const [connection, setConnection] = useState<signalR.HubConnection | null>(null);
  const [connectionState, setConnectionState] = useState<signalR.HubConnectionState>(
    signalR.HubConnectionState.Disconnected
  );
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const createConnection = useCallback(() => {
    // Return existing connection if available
    if (globalConnection && globalConnection.state !== signalR.HubConnectionState.Disconnected) {
      return globalConnection;
    }

    // Construct the hub URL without the /api prefix
    const baseUrl = window.location.origin + window.location.pathname.replace(/\/$/, '');
    const hubUrl = `${baseUrl}/queueHub`;

    const newConnection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        withCredentials: true, // Include Windows Authentication credentials
        transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 2000, 10000, 30000]) // Custom retry intervals
      .configureLogging(signalR.LogLevel.Information) // Add logging for debugging
      .build();

    // Store as global singleton
    globalConnection = newConnection;

    // Set up connection state tracking
    newConnection.onreconnecting(() => {
      setConnectionState(signalR.HubConnectionState.Reconnecting);
    });

    newConnection.onreconnected(() => {
      setConnectionState(signalR.HubConnectionState.Connected);
    });

    newConnection.onclose(() => {
      setConnectionState(signalR.HubConnectionState.Disconnected);

      // Attempt to reconnect after 5 seconds if connection is lost
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      reconnectTimeoutRef.current = setTimeout(() => {
        if (newConnection.state === signalR.HubConnectionState.Disconnected) {
          newConnection.start().catch(console.error);
        }
      }, 5000);
    });

    return newConnection;
  }, []);

  const getOrCreateConnection = useCallback(async (): Promise<signalR.HubConnection> => {
    // Return existing connection if already connected
    if (globalConnection && globalConnection.state === signalR.HubConnectionState.Connected) {
      return globalConnection;
    }

    // Return existing connection promise if currently connecting
    if (connectionPromise) {
      return connectionPromise;
    }

    // Create new connection promise
    connectionPromise = new Promise(async (resolve, reject) => {
      try {
        const connection = createConnection();

        console.log('Starting SignalR connection...');
        await connection.start();
        console.log('SignalR connection established successfully');

        // Join the questions group
        await connection.invoke('JoinQuestionsGroup');
        console.log('Successfully joined questions group');

        // Clear the promise since we're done
        connectionPromise = null;
        resolve(connection);
      } catch (error) {
        console.error('SignalR connection failed:', error);
        connectionPromise = null;
        reject(error);
      }
    });

    return connectionPromise;
  }, [createConnection]);

  useEffect(() => {
    let mounted = true;

    const initializeConnection = async () => {
      try {
        const conn = await getOrCreateConnection();
        if (mounted) {
          setConnection(conn);
          setConnectionState(conn.state);
        }
      } catch (error) {
        if (mounted) {
          setConnectionState(signalR.HubConnectionState.Disconnected);
        }
      }
    };

    initializeConnection();

    return () => {
      mounted = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      // Note: Don't stop global connection here as other components might be using it
    };
  }, [getOrCreateConnection]);

  const subscribeToQuestionsEnabled = useCallback(
    (callback: (enabled: boolean) => void) => {
      if (connection) {
        connection.on('questionsenabledchanged', callback);

        return () => {
          connection.off('questionsenabledchanged', callback);
        };
      }
      return () => {};
    },
    [connection]
  );

  const subscribeToQuestionUpdates = useCallback(
    (callbacks: {
      onQuestionSubmitted?: (question: QueueItem) => void;
      onQuestionTaken?: (question: QueueItem) => void;
      onQuestionStarted?: (question: QueueItem) => void;
      onQuestionCompleted?: (response: {
        question: QueueItem;
        canAskNextQuestionAt?: string;
      }) => void;
      onQuestionUpdated?: (question: QueueItem) => void;
      onQuestionDismissed?: (question: QueueItem) => void;
      onQuestionDelayed?: (delayNotification: { questionId: string }) => void;
    }) => {
      if (!connection) return () => {};

      const {
        onQuestionSubmitted,
        onQuestionTaken,
        onQuestionStarted,
        onQuestionCompleted,
        onQuestionUpdated,
        onQuestionDismissed,
        onQuestionDelayed,
      } = callbacks;

      if (onQuestionSubmitted) connection.on('questionsubmitted', onQuestionSubmitted);
      if (onQuestionTaken) connection.on('questiontaken', onQuestionTaken);
      if (onQuestionStarted) connection.on('questionstarted', onQuestionStarted);
      if (onQuestionCompleted) connection.on('questioncompleted', onQuestionCompleted);
      if (onQuestionUpdated) connection.on('questionupdated', onQuestionUpdated);
      if (onQuestionDismissed) connection.on('questiondismissed', onQuestionDismissed);
      if (onQuestionDelayed) connection.on('questiondelayed', onQuestionDelayed);

      return () => {
        if (onQuestionSubmitted) connection.off('questionsubmitted', onQuestionSubmitted);
        if (onQuestionTaken) connection.off('questiontaken', onQuestionTaken);
        if (onQuestionStarted) connection.off('questionstarted', onQuestionStarted);
        if (onQuestionCompleted) connection.off('questioncompleted', onQuestionCompleted);
        if (onQuestionUpdated) connection.off('questionupdated', onQuestionUpdated);
        if (onQuestionDismissed) connection.off('questiondismissed', onQuestionDismissed);
        if (onQuestionDelayed) connection.off('questiondelayed', onQuestionDelayed);
      };
    },
    [connection]
  );

  const subscribeToPositionUpdates = useCallback(
    (callback: (update: QueuePositionUpdate) => void) => {
      if (!connection) return () => {};

      connection.on('queuepositionupdate', callback);

      return () => {
        connection.off('queuepositionupdate', callback);
      };
    },
    [connection]
  );

  const joinTrainersGroup = useCallback(async () => {
    if (connection && connection.state === signalR.HubConnectionState.Connected) {
      try {
        await connection.invoke('JoinTrainersGroup');
      } catch (error) {
        console.error('Failed to join trainers group:', error);
      }
    }
  }, [connection]);

  return {
    connection,
    connectionState,
    isConnected: connectionState === signalR.HubConnectionState.Connected,
    subscribeToQuestionsEnabled,
    subscribeToQuestionUpdates,
    subscribeToPositionUpdates,
    joinTrainersGroup,
  };
};

export default useSignalR;
