import React, { useState, useEffect } from 'react';
import TrainerPage from './components/TrainerPage';
import TraineePage from './components/TraineePage';
import Header from './components/Header';
import { Role, User, UserService } from './services/UserService';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentPage, setCurrentPage] = useState<'trainer' | 'trainee'>('trainee');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get current user information from Windows Authentication
    const fetchUser = async () => {
      try {
        const user = await UserService.getCurrentUser();
        setCurrentUser(user);

        // Set default page based on user role
        if (user.labRole === Role.trainer) {
          setCurrentPage('trainer');
        } else {
          setCurrentPage('trainee');
        }
      } catch (error) {
        console.error('Failed to fetch user information:', error);
        // Set a default user for development
        setCurrentUser(null);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, []);

  if (loading) {
    return (
      <div className="app">
        <div
          style={{
            padding: '20px',
            textAlign: 'center',
            fontSize: '16px',
            color: '#666',
          }}
        >
          Loading user information...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="app">
        <div
          style={{
            padding: '20px',
            textAlign: 'center',
            backgroundColor: '#f8d7da',
            color: '#721c24',
            border: '1px solid #f5c6cb',
            borderRadius: '4px',
            margin: '20px',
          }}
        >
          Unable to authenticate user. Please contact your system administrator.
        </div>
      </div>
    );
  }

  const canAccessTrainerPage = currentUser.labRole === Role.trainer;

  return (
    <div className="app">
      <Header currentUser={currentUser} />

      <nav
        className="navigation"
        style={{
          padding: '0 20px 20px 20px',
          display: 'flex',
          gap: '10px',
          borderBottom: '1px solid #dee2e6',
          marginBottom: '20px',
        }}
      >
        <button
          className={`nav-button ${currentPage === 'trainee' ? 'active' : ''}`}
          onClick={() => setCurrentPage('trainee')}
          style={{
            padding: '8px 16px',
            border: currentPage === 'trainee' ? '2px solid #007bff' : '1px solid #ccc',
            borderRadius: '4px',
            backgroundColor: currentPage === 'trainee' ? '#007bff' : '#f8f9fa',
            color: currentPage === 'trainee' ? 'white' : '#333',
            cursor: 'pointer',
          }}
        >
          Trainee View
        </button>
        {canAccessTrainerPage && (
          <button
            className={`nav-button ${currentPage === 'trainer' ? 'active' : ''}`}
            onClick={() => setCurrentPage('trainer')}
            style={{
              padding: '8px 16px',
              border: currentPage === 'trainer' ? '2px solid #007bff' : '1px solid #ccc',
              borderRadius: '4px',
              backgroundColor: currentPage === 'trainer' ? '#007bff' : '#f8f9fa',
              color: currentPage === 'trainer' ? 'white' : '#333',
              cursor: 'pointer',
            }}
          >
            Trainer View
          </button>
        )}
      </nav>

      <main className="content" style={{ padding: '0 20px' }}>
        {currentPage === 'trainer' && canAccessTrainerPage ? (
          <TrainerPage currentUser={currentUser} />
        ) : (
          <TraineePage currentUser={currentUser} />
        )}
      </main>
    </div>
  );
};

export default App;
