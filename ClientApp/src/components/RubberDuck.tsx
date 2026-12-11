import React from 'react';
import { getStaticAssetBaseUrl } from '../shared/apiUtils';

interface RubberDuckProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

const RubberDuck: React.FC<RubberDuckProps> = ({ size = 24, className, style }) => {
  const defaultStyle: React.CSSProperties = {
    maxWidth: `${size}px`,
    maxHeight: `${size}px`,
    width: 'auto',
    height: 'auto',
    borderRadius: '8px',
    border: '2px solid #ddd',
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
    ...style, // Allow custom styles to override defaults
  };

  const duckImageUrl = `${getStaticAssetBaseUrl()}/duck.png`;

  return <img src={duckImageUrl} alt="Rubber Duck" className={className} style={defaultStyle} />;
};

export default RubberDuck;
