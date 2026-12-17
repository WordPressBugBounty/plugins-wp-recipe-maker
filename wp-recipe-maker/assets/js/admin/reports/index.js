import React from 'react';
import { createRoot } from 'react-dom/client';
import ChartDays from '../../admin-dashboard/blocks/Analytics/ChartDays';
import './recipe-interactions';

const week = document.getElementById( 'wprm-report-week' );
if ( week ) {
    createRoot( week ).render( <ChartDays data={ window.wprm_report_week } /> );
}
