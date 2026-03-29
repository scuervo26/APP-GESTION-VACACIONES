import React from 'react';
import { Card } from './ui/card';
import { cn } from '../lib/utils';

interface DashboardCardProps {
    title: string;
    value: string;
    icon: React.ReactNode;
    iconBgClass: string;
    iconColorClass: string;
}

const DashboardCard: React.FC<DashboardCardProps> = ({ title, value, icon, iconBgClass, iconColorClass }) => {
    return (
        <Card className="group p-5 flex items-center justify-between transition-all hover:shadow-md">
            <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
            </div>
            <div className={cn("flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full", iconBgClass)}>
                <div className={cn("w-5 h-5", iconColorClass)}>
                    {icon}
                </div>
            </div>
        </Card>
    );
};

export default DashboardCard;
