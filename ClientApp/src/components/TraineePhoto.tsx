import React from 'react';

interface TraineePhotoProps {
  userId: string;
  traineeName?: string;
}

const TraineePhoto: React.FC<TraineePhotoProps> = React.memo(({ userId, traineeName }) => {
  return (
    <div className="photo-container">
      <span className="photo-label">Trainee</span>
      <img
        src={`https://guru/Shared/Images/StaffPhoto/id/${userId}`}
        alt={`Trainee ${traineeName || userId} photo`}
        className="photo-image"
        onError={e => {
          const target = e.target as HTMLImageElement;
          target.style.display = 'none';
          const initials = target.nextElementSibling as HTMLElement;
          if (initials) initials.style.display = 'flex';
        }}
      />
      <div className="photo-initials trainee">
        {traineeName
          ? traineeName.includes(' ')
            ? traineeName
                .split(' ')
                .map(n => n[0])
                .join('')
                .toUpperCase()
                .slice(0, 2)
            : traineeName.slice(0, 2).toUpperCase()
          : userId.slice(0, 2).toUpperCase()}
      </div>
      <span className="photo-name trainee">{traineeName || userId}</span>
    </div>
  );
});

TraineePhoto.displayName = 'TraineePhoto';

export default TraineePhoto;
