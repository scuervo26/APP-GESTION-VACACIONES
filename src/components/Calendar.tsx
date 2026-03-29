
import React from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { RequestType } from '../types';
import { TYPE_LABELS } from '../constants';

interface CalendarEvent {
    start: Date;
    end: Date;
    title: string;
    type: RequestType;
}

interface CalendarProps {
    date: Date;
    setDate: (date: Date) => void;
    events: CalendarEvent[];
}

const Calendar: React.FC<CalendarProps> = ({ date, setDate, events }) => {
    const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const daysOfWeek = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
    const typeStyles: Record<RequestType, { bg: string; text: string }> = {
        paid: { bg: 'bg-primary', text: 'text-primary-foreground' },
        unpaid: { bg: 'bg-secondary', text: 'text-secondary-foreground' },
        sick: { bg: 'bg-accent', text: 'text-accent-foreground' },
        personal: { bg: 'bg-primary/60', text: 'text-primary-foreground' },
    };

    const year = date.getFullYear();
    const month = date.getMonth();
    
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startDayOfWeek = firstDay.getDay(); // 0 for Sunday

    const changeMonth = (offset: number) => {
        const newDate = new Date(date);
        newDate.setMonth(date.getMonth() + offset);
        setDate(newDate);
    };

    const calendarDays = [];
    // Adjust for Monday start: 0=Mon, 1=Tue, ..., 6=Sun
    const startOffset = (startDayOfWeek === 0) ? 6 : startDayOfWeek - 1;

    // Pad start of month
    for (let i = 0; i < startOffset; i++) {
        calendarDays.push(<div key={`empty-start-${i}`} className="border-r border-b border-border"></div>);
    }

    // Fill days of month
    for (let day = 1; day <= daysInMonth; day++) {
        const currentDate = new Date(year, month, day);
        const dayOfWeek = currentDate.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        const dayEvents = events.filter(e => 
            currentDate >= new Date(e.start.toDateString()) && currentDate <= new Date(e.end.toDateString())
        );
        
        const weekendClass = isWeekend ? "bg-black/5" : "";

        calendarDays.push(
            <div key={day} className={`p-2 border-r border-b border-border min-h-[120px] relative ${weekendClass}`}>
                <div className="text-[12px] font-semibold text-ink">{day}</div>
                <div className="mt-1 space-y-1">
                     {dayEvents.map((event, index) => {
                          const style = typeStyles[event.type] || { bg: 'bg-black/10', text: 'text-ink' };
                          return (
                             <div key={index} className={`${style.bg} ${style.text} text-[10px] font-semibold p-1 rounded-sm truncate`}>
                                {event.title}
                              </div>
                          );
                     })}
                </div>
            </div>
        );
    }

    // Pad end of month to fill grid
    const totalCells = startOffset + daysInMonth;
    const remainingCells = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < remainingCells; i++) {
        calendarDays.push(<div key={`empty-end-${i}`} className="border-r border-b border-border"></div>);
    }
    
    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <button onClick={() => changeMonth(-1)} className="p-2 rounded-full hover:bg-black/5 transition-colors">
                    <ChevronLeftIcon className="w-5 h-5 text-ink" />
                </button>
                <h3 className="text-[20px] font-semibold text-ink">
                    {monthNames[month]} {year}
                </h3>
                <button onClick={() => changeMonth(1)} className="p-2 rounded-full hover:bg-black/5 transition-colors">
                    <ChevronRightIcon className="w-5 h-5 text-ink" />
                </button>
            </div>
             <div className="flex flex-wrap justify-end items-center gap-4 mb-4 text-[11px] font-sans text-ink/70">
                {Object.entries(TYPE_LABELS).map(([type, label]) => {
                    const style = typeStyles[type as RequestType];
                    return (
                        <div key={type} className="flex items-center">
                            <span className={`w-3 h-3 ${style.bg} rounded-full mr-2`}></span>
                            <span>{label}</span>
                        </div>
                    );
                })}
            </div>
            <div className="grid grid-cols-7 border-t border-l border-border">
                {daysOfWeek.map(day => (
                    <div key={day} className="text-center font-semibold text-ink/60 p-2 border-r border-b border-border bg-black/5 text-[11px] uppercase tracking-[0.2em]">{day}</div>
                ))}
                {calendarDays}
            </div>
        </div>
    );
};

export default Calendar;
