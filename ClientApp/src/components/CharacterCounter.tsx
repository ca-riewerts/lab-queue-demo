import React from 'react';

interface CharacterCounterProps {
  currentLength: number;
  maxLength: number;
  style?: React.CSSProperties;
}

const CharacterCounter: React.FC<CharacterCounterProps> = ({
  currentLength,
  maxLength,
  style = {},
}) => {
  const remaining = maxLength - currentLength;
  const isNearLimit = remaining <= 20;
  const isOverLimit = remaining < 0;

  return (
    <div
      style={{
        fontSize: '12px',
        color: isOverLimit ? '#dc3545' : isNearLimit ? '#fd7e14' : '#6c757d',
        marginTop: '4px',
        textAlign: 'right',
        ...style,
      }}
    >
      {remaining} characters remaining ({currentLength}/{maxLength})
    </div>
  );
};

export default CharacterCounter;
