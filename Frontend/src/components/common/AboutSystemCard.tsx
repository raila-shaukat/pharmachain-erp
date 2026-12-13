import React from 'react';
import { Cross } from 'lucide-react';

const POINTS = [
  { color: 'bg-emerald-500', text: 'Green means everything is fine (healthy stock, completed work).' },
  { color: 'bg-amber-500', text: 'Amber / yellow means “needs attention soon” (low stock, medicine expiring, waiting for approval).' },
  { color: 'bg-red-500', text: 'Red means “urgent” (expired medicine) or a delete action.' },
];

// A short, plain-language explanation shown on every dashboard so a new (non-technical) person understands the system.
export const AboutSystemCard: React.FC = () => (
  <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white p-5">
    <div className="flex items-start gap-4">
      <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white sm:flex">
        <Cross className="h-6 w-6" strokeWidth={3} />
      </div>
      <div>
        <h2 className="text-base font-semibold text-slate-900">About PharmaChain</h2>
        <p className="mt-1 text-sm text-slate-600">
          PharmaChain is the management system of your pharmacy chain. It keeps track of medicines, what is on the shelf,
          sales and bills, suppliers, money coming in and going out, and records every action so nothing is lost. Use the
          menu on the left to open each section; hover over a menu item to see what it does.
        </p>
        <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
          {POINTS.map((p) => (
            <li key={p.text} className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.color}`} />
              <span>{p.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  </div>
);
