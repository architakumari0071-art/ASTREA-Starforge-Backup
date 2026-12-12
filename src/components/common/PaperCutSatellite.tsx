import { type FC } from 'react';

interface PaperCutSatelliteProps {
  className?: string;
  size?: number;
  variant?: 'logo' | 'silhouette' | 'detailed';
}

export const PaperCutSatellite: FC<PaperCutSatelliteProps> = ({
  className = '',
  size = 32,
  variant = 'detailed'
}) => {
  if (variant === 'silhouette') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
      >
        {/* Paper cut silhouette for scroll trail traveller */}
        <g fill="currentColor">
          {/* Main bus */}
          <rect x="16" y="14" width="8" height="12" rx="1" />
          {/* Solar panels */}
          <rect x="3" y="17" width="10" height="6" rx="0.5" />
          <rect x="27" y="17" width="10" height="6" rx="0.5" />
          {/* Connectors */}
          <line x1="13" y1="20" x2="16" y2="20" stroke="currentColor" strokeWidth="1.5" />
          <line x1="24" y1="20" x2="27" y2="20" stroke="currentColor" strokeWidth="1.5" />
          {/* Antenna / boom */}
          <line x1="20" y1="14" x2="20" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="20" cy="7" r="1.5" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Faceted paper layers */}
      {/* Shadow */}
      <polygon points="18,14 30,14 34,34 14,34" fill="rgba(0,0,0,0.3)" />
      
      {/* Left Solar Array - Cream & Gold Facets */}
      <polygon points="2,18 14,16 14,30 2,32" fill="#EDE9E0" stroke="#D8D2C4" strokeWidth="0.8" />
      <polygon points="2,25 14,23 14,30 2,32" fill="#DCAC58" opacity="0.85" />
      <line x1="8" y1="17" x2="8" y2="31" stroke="#B8B2A6" strokeWidth="0.8" strokeDasharray="1 1" />
      
      {/* Right Solar Array - Cream & Gold Facets */}
      <polygon points="34,16 46,18 46,32 34,30" fill="#EDE9E0" stroke="#D8D2C4" strokeWidth="0.8" />
      <polygon points="34,23 46,25 46,32 34,30" fill="#DCAC58" opacity="0.85" />
      <line x1="40" y1="17" x2="40" y2="31" stroke="#B8B2A6" strokeWidth="0.8" strokeDasharray="1 1" />

      {/* Array Struts */}
      <line x1="14" y1="23" x2="18" y2="23" stroke="#8A8B90" strokeWidth="1.5" />
      <line x1="30" y1="23" x2="34" y2="23" stroke="#8A8B90" strokeWidth="1.5" />

      {/* Main Bus Facets (Paper-cut look) */}
      <polygon points="18,15 24,11 30,15 30,33 24,37 18,33" fill="#EDE9E0" stroke="#D8D2C4" strokeWidth="0.8" />
      {/* Facet Shading */}
      <polygon points="24,11 30,15 30,33 24,37" fill="#E2DBD0" />
      <polygon points="18,15 24,11 24,37 18,33" fill="#F4F1EA" />
      
      {/* Gold Sensor Panel / Dish */}
      <polygon points="21,20 27,20 28,27 20,27" fill="#DCAC58" stroke="#C49642" strokeWidth="0.6" />
      
      {/* Red Dot Indicator / Thruster */}
      <circle cx="24" cy="34" r="1.5" fill="#D95247" />
      
      {/* Boom / Instrument */}
      <line x1="24" y1="11" x2="24" y2="4" stroke="#8A8B90" strokeWidth="1.2" />
      <circle cx="24" cy="3" r="1.5" fill="#DCAC58" />
    </svg>
  );
};
