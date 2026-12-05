import React from 'react';

const Card = React.memo(function Card({ children, className = '', hover = true, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`glass-panel rounded-2xl p-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.35)] transition-all duration-200 ease-out ${
        hover ? 'hover:shadow-card-hover hover:border-sky-400/45 hover:-translate-y-0.5' : ''
      } ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''} ${className}`}
    >
      {children}
    </div>
  );
});

export default Card;
