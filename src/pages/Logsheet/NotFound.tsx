// src/pages/Logsheet/NotFound.tsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

const NotFound: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="h-screen flex flex-col items-center justify-center bg-gray-900 text-white p-6">
      <AlertTriangle size={48} className="text-yellow-500 mb-4" />
      <h1 className="text-2xl font-bold mb-2">Page Not Found</h1>
      <p className="text-gray-400 text-center mb-6">
        The page you are looking for does not exist.
      </p>
      <button
        onClick={() => navigate('/logsheet')}
        className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-500 transition-colors"
      >
        Back to Dashboard
      </button>
    </div>
  );
};

export default NotFound;