import React from 'react';

interface RobotCalendarIconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

const RobotCalendarIcon: React.FC<RobotCalendarIconProps> = ({
  size = 120,
  className = '',
  style = {},
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
      style={style}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Robot Head */}
      <rect
        x="60"
        y="40"
        width="80"
        height="70"
        rx="10"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />

      {/* Robot Eyes */}
      <circle cx="80" cy="65" r="8" fill="#FFD700" />
      <circle cx="120" cy="65" r="8" fill="#FFD700" />
      <circle cx="80" cy="65" r="4" fill="#333" />
      <circle cx="120" cy="65" r="4" fill="#333" />

      {/* Robot Mouth */}
      <rect x="90" y="85" width="20" height="8" rx="4" fill="#333" />

      {/* Robot Antennas */}
      <line x1="75" y1="40" x2="75" y2="25" stroke="#2C5282" strokeWidth="3" />
      <line x1="125" y1="40" x2="125" y2="25" stroke="#2C5282" strokeWidth="3" />
      <circle cx="75" cy="22" r="4" fill="#E53E3E" />
      <circle cx="125" cy="22" r="4" fill="#38A169" />

      {/* Robot Body */}
      <rect
        x="70"
        y="110"
        width="60"
        height="50"
        rx="8"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />

      {/* Robot Arms */}
      <rect
        x="40"
        y="120"
        width="30"
        height="15"
        rx="7"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />
      <rect
        x="130"
        y="120"
        width="30"
        height="15"
        rx="7"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />

      {/* Robot Hand holding calendar */}
      <circle cx="32" cy="127" r="8" fill="#4A90E2" stroke="#2C5282" strokeWidth="2" />

      {/* Calendar */}
      <rect
        x="15"
        y="100"
        width="40"
        height="35"
        rx="3"
        fill="#FFFFFF"
        stroke="#2C5282"
        strokeWidth="2"
      />

      {/* Calendar Header */}
      <rect x="15" y="100" width="40" height="10" fill="#E53E3E" />

      {/* Calendar Rings */}
      <rect x="22" y="95" width="3" height="10" fill="#666" />
      <rect x="42" y="95" width="3" height="10" fill="#666" />

      {/* Calendar Grid */}
      <line x1="20" y1="115" x2="50" y2="115" stroke="#CCC" strokeWidth="1" />
      <line x1="20" y1="120" x2="50" y2="120" stroke="#CCC" strokeWidth="1" />
      <line x1="20" y1="125" x2="50" y2="125" stroke="#CCC" strokeWidth="1" />
      <line x1="20" y1="130" x2="50" y2="130" stroke="#CCC" strokeWidth="1" />

      <line x1="27" y1="110" x2="27" y2="135" stroke="#CCC" strokeWidth="1" />
      <line x1="35" y1="110" x2="35" y2="135" stroke="#CCC" strokeWidth="1" />
      <line x1="43" y1="110" x2="43" y2="135" stroke="#CCC" strokeWidth="1" />

      {/* Calendar Date Numbers */}
      <text x="23" y="118" fontSize="6" fill="#333" textAnchor="middle">
        1
      </text>
      <text x="31" y="118" fontSize="6" fill="#333" textAnchor="middle">
        2
      </text>
      <text x="39" y="118" fontSize="6" fill="#333" textAnchor="middle">
        3
      </text>
      <text x="47" y="118" fontSize="6" fill="#333" textAnchor="middle">
        4
      </text>

      <text x="23" y="123" fontSize="6" fill="#333" textAnchor="middle">
        5
      </text>
      <text x="31" y="123" fontSize="6" fill="#E53E3E" textAnchor="middle">
        6
      </text>
      <text x="39" y="123" fontSize="6" fill="#333" textAnchor="middle">
        7
      </text>
      <text x="47" y="123" fontSize="6" fill="#333" textAnchor="middle">
        8
      </text>

      <text x="23" y="128" fontSize="6" fill="#333" textAnchor="middle">
        9
      </text>
      <text x="31" y="128" fontSize="6" fill="#333" textAnchor="middle">
        10
      </text>
      <text x="39" y="128" fontSize="6" fill="#333" textAnchor="middle">
        11
      </text>
      <text x="47" y="128" fontSize="6" fill="#333" textAnchor="middle">
        12
      </text>

      <text x="23" y="133" fontSize="6" fill="#333" textAnchor="middle">
        13
      </text>
      <text x="31" y="133" fontSize="6" fill="#333" textAnchor="middle">
        14
      </text>
      <text x="39" y="133" fontSize="6" fill="#333" textAnchor="middle">
        15
      </text>
      <text x="47" y="133" fontSize="6" fill="#333" textAnchor="middle">
        16
      </text>

      {/* Robot Legs */}
      <rect
        x="80"
        y="160"
        width="15"
        height="25"
        rx="7"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />
      <rect
        x="105"
        y="160"
        width="15"
        height="25"
        rx="7"
        fill="#4A90E2"
        stroke="#2C5282"
        strokeWidth="2"
      />

      {/* Robot Feet */}
      <ellipse cx="87" cy="190" rx="12" ry="6" fill="#2C5282" />
      <ellipse cx="112" cy="190" rx="12" ry="6" fill="#2C5282" />

      {/* Body Details */}
      <circle cx="85" cy="130" r="3" fill="#FFD700" />
      <circle cx="100" cy="130" r="3" fill="#E53E3E" />
      <circle cx="115" cy="130" r="3" fill="#38A169" />

      <rect x="85" y="145" width="30" height="4" rx="2" fill="#2C5282" />
    </svg>
  );
};

export default RobotCalendarIcon;
