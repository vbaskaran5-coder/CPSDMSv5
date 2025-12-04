// src/components/ServiceSelector.tsx
import React from 'react';
import { SoldService } from '../types';
import { HardcodedSeason, BaseService, BaseServiceOption } from '../lib/hardcodedData';

interface ServiceSelectorProps {
  season: HardcodedSeason;
  selectedServices: SoldService[];
  onToggle: (service: BaseService, option?: BaseServiceOption) => void;
  onSingleSelect: (service: BaseService, option?: BaseServiceOption) => void;
}

const ServiceSelector: React.FC<ServiceSelectorProps> = ({ 
  season, 
  selectedServices, 
  onToggle, 
  onSingleSelect 
}) => {
  // Check if this season restricts to a single choice (e.g. East Sealing Team)
  const isSingleChoice = season.type === 'Team' && 
    (season.id.includes('-sealing') || season.id.includes('-cleaning'));

  const handleInteraction = (service: BaseService, option?: BaseServiceOption) => {
    if (isSingleChoice) {
      onSingleSelect(service, option);
    } else {
      onToggle(service, option);
    }
  };

  return (
    <div className={`grid grid-cols-2 md:grid-cols-${isSingleChoice ? season.doorServices.length : 3} gap-2`}>
      {season.doorServices.map((service) => {
        // Case A: Service has sub-options (e.g. Aeration -> Front/Back/Full)
        if (service.options && service.options.length > 0) {
          return service.options.map((option) => {
            const serviceIdWithOption = option.id;
            const isSelected = selectedServices.some((s) => (s.optionId || s.hardcodedId) === serviceIdWithOption);
            
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleInteraction(service, option)}
                className={`p-3 rounded-md text-sm transition-all text-center font-medium flex flex-col items-center justify-center h-20 border
                  ${isSelected 
                    ? 'bg-cps-blue text-white border-cps-blue ring-2 ring-offset-2 ring-offset-gray-900 ring-cps-blue' 
                    : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600 hover:border-gray-500'}
                `}
              >
                <span>{service.name}</span>
                <span className="text-xs opacity-75 mt-1">({option.name})</span>
              </button>
            );
          });
        } 
        // Case B: Simple Service (e.g. Fertilizer)
        else {
          const isSelected = selectedServices.some((s) => s.hardcodedId === service.id);
          return (
            <button
              key={service.id}
              type="button"
              onClick={() => handleInteraction(service)}
              className={`p-3 rounded-md text-sm transition-all text-center font-medium h-20 flex items-center justify-center border
                ${isSelected 
                  ? 'bg-cps-blue text-white border-cps-blue ring-2 ring-offset-2 ring-offset-gray-900 ring-cps-blue' 
                  : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600 hover:border-gray-500'}
              `}
            >
              {service.name}
            </button>
          );
        }
      })}
    </div>
  );
};

export default ServiceSelector;