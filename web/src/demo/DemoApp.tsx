import { RotateCcw } from 'lucide-react';
import { Workspace } from '../Workspace';
import { demoClient, resetDemo } from './client';
import './demo.css';

const guest = { id: 'demo', role: 'admin', name: 'Demo organizer', email: 'demo@seatline.test' } as const;

export function App() {
  return <>
    <aside className="demo-notice">
      <div className="shell">
        <p><strong>Interactive demo</strong> · Sample bookings stay in this tab.</p>
        <button type="button" onClick={() => {
          if (window.confirm('Reset the sample events and bookings in this tab?')) resetDemo();
        }}><RotateCcw size={15} aria-hidden="true" />Reset demo</button>
      </div>
    </aside>
    <Workspace user={guest} client={demoClient} />
  </>;
}
