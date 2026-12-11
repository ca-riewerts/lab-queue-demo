import React from 'react';
import { User } from '../services/UserService';

interface HeaderProps {
  currentUser: User;
}

const Header: React.FC<HeaderProps> = ({ currentUser }) => {
  const imageUrl = `https://guru/Shared/Images/StaffPhoto/id/${currentUser.id}`;

  return (
    <header
      style={{
        backgroundColor: '#f8f9fa',
        borderBottom: '1px solid #dee2e6',
        padding: '12px 20px',
        marginBottom: '20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <img
          src={imageUrl}
          alt={`${currentUser.fullName} profile`}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            objectFit: 'cover',
            border: '2px solid #007bff',
            backgroundColor: '#f8f9fa',
          }}
          onError={e => {
            // Fallback to initials if image fails to load
            const target = e.target as HTMLImageElement;
            target.style.display = 'none';

            // Create initials element if it doesn't exist
            if (!target.nextElementSibling?.classList.contains('initials-fallback')) {
              const initials = currentUser.fullName
                .split(' ')
                .map((name: string) => name.charAt(0))
                .join('')
                .toUpperCase();

              const fallbackDiv = document.createElement('div');
              fallbackDiv.className = 'initials-fallback';
              fallbackDiv.style.cssText = `
                width: 40px;
                height: 40px;
                border-radius: 50%;
                background-color: #007bff;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
                font-weight: bold;
                border: 2px solid #007bff;
              `;
              fallbackDiv.textContent = initials;
              target.parentNode?.insertBefore(fallbackDiv, target.nextSibling);
            }
          }}
        />
        <div>
          <h4 style={{ margin: '0', fontSize: '16px', color: '#333' }}>{currentUser.username}</h4>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div style={{ textAlign: 'right' }}>
          <p style={{ margin: '0', fontSize: '12px', color: '#666' }}>Lab Queue System</p>
          <p style={{ margin: '0', fontSize: '10px', color: '#999' }}>
            {new Date().toLocaleDateString()}
          </p>
        </div>
      </div>
    </header>
  );
};

export default Header;
